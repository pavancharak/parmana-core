# Database CA rotation runbook (draft)

**Status:** Draft for owner review. Not yet exercised in production. Written for crypto agility plan phase 6 (transport), so that the exit check "Runbook exists" can be assessed.

**Scope:** The CA certificate that production uses to verify the Postgres (Amazon RDS) server certificate. It covers refreshing the RDS CA bundle and the changes that go with it. It does not cover post-quantum TLS key exchange, which depends on the Node and OpenSSL versions shipped and is tracked separately.

**Never turn verification off to get past a failure.** Do not set `sslmode=require` on its own, do not remove `PARMANA_DATABASE_CA_FILE`, and do not set `NODE_TLS_REJECT_UNAUTHORIZED=0`. Each of these removes the check that the database certificate is real.

---

## 1. How the CA is used today

Facts read from the code and config on branch `claude/vigilant-euler-x04vcb` (commit `dfff36d`):

| Item        | Where                                                                                                     | What it does                                                                                                                                                                                         |
| ----------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bundle      | `docker/rds/ap-south-1-bundle.pem`, with the source URL, fetch date and SHA-256 in `docker/rds/README.md` | Three Amazon RDS root certificates for `ap-south-1`. Public, nothing secret.                                                                                                                         |
| Image path  | Copied to `/etc/parmana/rds-ca.pem` by the Dockerfile                                                     | Read at runtime.                                                                                                                                                                                     |
| Setting     | `PARMANA_DATABASE_CA_FILE=/etc/parmana/rds-ca.pem`, `infra/parmana-prod-api/main.tf` line 272             | Selects the CA.                                                                                                                                                                                      |
| Pool        | `packages/storage/src/postgres/PostgresPoolFactory.ts`, `databaseSslOptions`                              | With the CA set, the pool uses `rejectUnauthorized: true` and strips `sslmode`, `sslrootcert` and `uselibpqcompat` from `DATABASE_URL`. An `sslmode` in the URL therefore cannot override the check. |
| Fail closed | `databaseSslOptions`                                                                                      | A CA file that cannot be read, or holds no `-----BEGIN CERTIFICATE-----`, stops the pool from being created. The error names the path, never the contents.                                           |
| Boot check  | `packages/api/src/bootstrap/assertDatabaseTlsConfigured.ts`                                               | With `NODE_ENV=production` and Postgres storage, the process refuses to start without a CA. It runs before the port is bound.                                                                        |
| Doctor      | `packages/shared/src/config/Doctor.ts`, `checkDatabaseCaFile` and `checkDatabaseUrl`                      | Fails if the CA is unreadable, holds no certificate, or holds a private key. Fails in production with no CA. Warns if `sslmode` is set while a CA is also set.                                       |

**Gap:** The Doctor and the pool check that the CA is a PEM certificate. Neither checks its expiry date, and neither checks that it is the root the server presents. Those checks are manual (section 3).

---

## 2. When to run this runbook

- Amazon publishes a new RDS root or a new bundle for `ap-south-1`.
- The current root is close to expiry (check in section 3).
- The database is moved, or its certificate chain changes.
- A verification failure appears on `/ready` with a TLS error (see section 6).

Do not run it on a schedule without an owner decision that sets the rotation period. That period is not in the plan.

---

## 3. Check the current and the new certificates

Use `openssl`, not the application, so the check does not depend on the code being tested.

```bash
# Expiry of each certificate in the bundle that is in use
SCRATCH=$(mktemp -d)
awk -v d="$SCRATCH" 'BEGIN{c=0} /BEGIN CERT/{c++} {print > (d "/rds-" c ".pem")}' docker/rds/ap-south-1-bundle.pem
for f in "$SCRATCH"/rds-*.pem; do openssl x509 -in "$f" -noout -subject -enddate; done
rm -rf "$SCRATCH"
```

Check the recorded hash before you trust a downloaded bundle:

```bash
sha256sum ap-south-1-bundle.pem
# Must equal the value in docker/rds/README.md, or the README must be updated in the same commit
```

Confirm the server presents a certificate that this bundle verifies. Run this against the production or test database host, and set `DB_HOST` to that host:

```bash
openssl s_client -starttls postgres -connect "$DB_HOST:5432" -CAfile docker/rds/ap-south-1-bundle.pem -verify_return_error </dev/null
# Expect: "Verify return code: 0 (ok)"
```

If the result is not `0 (ok)`, stop. Do not change the bundle to match the server until you know why.

---

## 4. Refresh the bundle

1. Download the bundle from the source URL in `docker/rds/README.md`. Save it to a scratch file first.
2. Run the checks in section 3 on the new file.
3. **Keep every root that is in use.** The bundle replaces the old file as a whole. If the database still presents a chain under an older root, the new bundle must contain that root too. Remove a root only after every running instance is on a bundle that does not need it.
4. Replace `docker/rds/ap-south-1-bundle.pem`. Update the fetch date, SHA-256 and certificate list in `docker/rds/README.md` in the same commit.
5. Run the storage and Doctor tests:

```bash
npx vitest run packages/storage/tests/unit/postgres-ca-file.test.ts packages/storage/tests/unit/postgres-pool-tls.test.ts packages/shared/tests/unit/doctor.test.ts packages/api/tests/unit/bootstrap/assertDatabaseTlsConfigured.test.ts
```

6. Run the Doctor in production mode against the new file, with the production variables set from the secure store. Do not paste the values into a terminal log that is kept:

```bash
NODE_ENV=production PARMANA_DATABASE_CA_FILE=docker/rds/ap-south-1-bundle.pem npm run doctor
```

Check that `DATABASE_URL` and the CA both pass. A warning about `sslmode` while a CA is set is expected and harmless; remove `sslmode` from the URL to clear it.

---

## 5. Deploy

1. Build the image with the new bundle. The Dockerfile copies it to `/etc/parmana/rds-ca.pem`.
2. Deploy through the process in `PRODUCTION-DEPLOY-AND-ROLLBACK.md`. Keep the previous image tag so you can roll back.
3. Check `/ready`. It must pass, and the startup log must not show a `NODE_ENV=production` TLS refusal.
4. Keep the previous image available until `/ready` has passed for a full day of normal traffic.

Do not change `PARMANA_DATABASE_CA_FILE` to a path that is not in the image. The pool fails closed on an unreadable file, so the service will not start, and that is the intended result.

---

## 6. If it fails

| Symptom                                                             | Likely cause                                           | Action                                                                                                                                                 |
| ------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Service refuses to start: `PARMANA_DATABASE_CA_FILE cannot be read` | Wrong path, or file not in the image                   | Check the path in `infra/parmana-prod-api/main.tf` and the image contents. Roll back if not fixed quickly.                                             |
| Service refuses to start: `does not hold a PEM certificate`         | Empty or wrong file                                    | Restore the bundle from the source.                                                                                                                    |
| `/ready` fails on database TLS                                      | The server's chain is not under any root in the bundle | Check section 3. Add the missing root from the source, not a bypass. The infra README (`infra/parmana-prod-api/README.md`) gives the same instruction. |
| Doctor fails: `the CA value holds a private key`                    | The wrong file was set                                 | Remove the private key from the file. Treat the key as compromised and rotate it.                                                                      |

To roll back, redeploy the previous image tag. Do not edit the running service's environment by hand without a record.

---

## 7. Record

Each rotation adds a dated entry to `docs/assurance/updates/` with: the source and SHA-256 of the new bundle, the openssl results from section 3, the Doctor output, the image tag, and the `/ready` result. Do not record secret values.

---

## Open for the owner

1. Rotation period, or whether rotation is event-driven only.
2. Whether the Doctor and the pool should also fail on an expired root (currently not checked).
3. The production `DATABASE_URL` still says `sslmode=require` (`infra/parmana-prod-database/main.tf:156`). With the CA set, the pool ignores that parameter and verifies the certificate, so the effective mode is verify-full. Whether to change the secret's text to `verify-full` is an owner decision (inventory 8.9, item 5), because it changes the production secret.

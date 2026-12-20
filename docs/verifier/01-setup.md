# Parmana verifier: 01. Setup

This is step 1 of the verifier documentation. It covers how to get the verifier running from a clean checkout of `parmana-core`, how to confirm that it works, and what to configure before using it in production.

The verifier is the receiving side of a Parmana integration. It checks that an execution was authorized by Parmana, without calling Parmana's API and without re-running any policy. For what a passing check proves, see [`packages/envelope-verifier/README.md`](../../packages/envelope-verifier/README.md).

> **Scope of this page.** It covers the verifier code in this repository: the `@parmana/envelope-verifier` package, the offline command-line verifiers in `scripts/`, and the Python `parmana.crypto` offline verifier. The published verifier packages (`@parmana/verifier` on npm and `parmana-verifier` on PyPI) are released from their own repository, `pavancharak/parmana-verifier`. This page does not describe that repository.

Each step below lists the command, what it should do, and what was observed when this page was written. Steps marked **not run** were not checked on the date of this page.

---

## 1. Prerequisites

| Item                   | Requirement                                                                                                         | Source                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Node.js                | `24.x`. The pinned version is `24.22.2` in `.nvmrc`.                                                                | `.nvmrc`, `package.json` `engines`                  |
| npm                    | Ships with Node 24. Observed: `10.9.9`.                                                                             |                                                     |
| Git                    | Any recent version.                                                                                                 |                                                     |
| Python                 | `>=3.10` for the Python verifier. CI uses `3.13`.                                                                   | `python/pyproject.toml`, `.github/workflows/ci.yml` |
| Node 24 at verify time | Required only if the signer uses `ml-dsa-65`. Ed25519-only verification has no Node version requirement of its own. | `packages/envelope-verifier/README.md`              |

Check your versions before you start:

```bash
node --version   # expect v24.x
npm --version
python3 --version   # only needed for the Python verifier
```

If `node --version` is not 24.x, install the pinned version first. For example, with `nvm`:

```bash
nvm install 24.22.2
nvm use 24.22.2
```

---

## 2. Get the source

```bash
git clone https://github.com/pavancharak/parmana-core.git
cd parmana-core
git checkout <branch-or-tag-you-were-given>
```

Use the branch or tag your team has agreed to verify against. Record the commit SHA you run, because the assurance log requires it. Print it with:

```bash
git rev-parse HEAD
```

---

## 3. Install dependencies

From the repository root:

```bash
npm install
```

Do not run `npm install -g` from the repository folder. It installs the published package, which may not match this checkout. This is also stated in [`docs/guides/key-setup.md`](../guides/key-setup.md).

The root `prepare` script sets the Git hooks path to `scripts/git-hooks`. That is expected.

**Observed:** `npm install` was already complete in the test checkout (`node_modules` present). A fresh install was not re-run for this page.

---

## 4. Build the workspace packages

The verifier package imports `@parmana/crypto` and `@parmana/shared` from their built output. Build them before you run anything else:

```bash
npm run build:packages
```

This runs `tsc -b --force` and then stamps the build output.

**Expected result:** exit code `0` and a line like `write-dist-stamps: stamped 16 package(s).`

**Observed:** exit code `0`, `stamped 16 package(s)`.

**If you skip this step**, a test run fails with `Failed to resolve entry for package "@parmana/crypto"`.

---

## 5. Run the verifier's unit tests

From the repository root:

```bash
npx vitest run packages/envelope-verifier
```

**Expected result:** 5 test files and 39 tests pass.

**Observed:** `Test Files 5 passed (5)`, `Tests 39 passed (39)`.

### Running from inside the package

You can also run the package's own tests from its folder:

```bash
cd packages/envelope-verifier
PARMANA_POLICY_DIR=/absolute/path/to/parmana-core/policies npx vitest run
```

**Without `PARMANA_POLICY_DIR` this fails.** Observed with `npx vitest run --root packages/envelope-verifier` and no variable set: all five test files fail with:

```
PARMANA_POLICY_DIR is not set. Refusing to start without a configured policy directory
```

With the variable set to the repository's `policies` directory, the same run passed 39 of 39 tests. Running from the repository root (step above) passed without setting the variable in the run observed for this page.

---

## 6. Run the offline verifier on the reference evidence

The repository includes a signed Execution Trust Record and its public key, captured on 2026-12-06. Use it to confirm that the offline verifier works before you use it on real records.

The offline verifier needs no database, no network call and no `PARMANA_KEY_DIR`. It needs the record and the public key only.

### 6a. Extract the public key

The evidence stores the key in `trust.json`. Write it to a file outside the repository, so that no key material is written into the checkout:

```bash
mkdir -p "$HOME/parmana-verify-work"
node -e '
  const fs = require("fs");
  const trust = JSON.parse(fs.readFileSync("docs/assurance/evidence/2026-12-06-refund-verifier/trust.json", "utf8"));
  const key = trust.keys.find((k) => k.keyId === "default");
  fs.writeFileSync(process.env.HOME + "/parmana-verify-work/default.public.pem", key.publicKeyPem);
'
```

### 6b. Verify the genuine record

```bash
npx tsx scripts/verify-trust-record.ts \
  docs/assurance/evidence/2026-12-06-refund-verifier/record.json \
  default="$HOME/parmana-verify-work/default.public.pem"
```

**Expected result:** a JSON report with `"valid": true` and no errors. Exit code `0`.

**Observed:** `"valid": true`, `"hashValid": true`, `"hybridSignaturesValid": true`, `"algorithmsChecked": ["ed25519"]`, `"errors": []`. Exit code `0`.

### 6c. Verify a tampered record

```bash
npx tsx scripts/verify-trust-record.ts \
  docs/assurance/evidence/2026-12-06-refund-verifier/record-tampered.json \
  default="$HOME/parmana-verify-work/default.public.pem"
```

**Expected result:** `"valid": false`, with a `trustRecordHash mismatch` error and a failed signature. Exit code `1`.

**Observed:** `"valid": false`, both `hashValid` and `hybridSignaturesValid` `false`, two errors. Exit code `1`.

### 6d. Check the argument handling

Run the command with no arguments:

```bash
npx tsx scripts/verify-trust-record.ts
```

**Observed:** prints a usage line and exits `2`. Exit code `2` means the arguments were wrong. Exit code `1` means the record failed verification. Treat them differently in any automation.

### Exit codes (offline verifiers)

| Code | Meaning                                              |
| ---- | ---------------------------------------------------- |
| `0`  | Every check passed.                                  |
| `1`  | A check failed, or the record could not be verified. |
| `2`  | Wrong arguments or input.                            |

These follow the header comments of the `scripts/verify-*.ts` files. `verify-decision-replay.ts` uses the same codes.

---

## 7. Get the public key for your own records

To verify records from your own Parmana deployment, get the public key from the Parmana API. Do not generate or substitute a key on the verifier side.

```bash
curl -s https://<your-parmana-host>/keys/default > default.json
curl -s https://<your-parmana-host>/.well-known/jwks.json
```

Then save the `publicKeyPem` value to a `.pem` file and pass it to `verify-trust-record.ts` as shown in step 6b.

The key routes are rate limited by IP. The `/keys/:keyId` route and `/.well-known/jwks.json` share that limit. Fetch the key once and store it with your configuration.

**Observed:** the routes are defined in `packages/api/src/routes/keys.ts`. A live call to a Parmana host was not made for this page: **not run**.

---

## 8. Optional: the Python offline verifier

The Python verifier is `parmana.crypto`. It needs the `cryptography` package for Ed25519, which is declared as an optional extra:

```bash
pip install "parmana[verify]"
```

Use `python/requirements-dev.txt` and `python/pyproject.toml`'s `dev` extra for development. The Python test suite is in `python/tests/`, and it reads the fixture written by `scripts/generate-offline-verifier-fixture.ts`.

**Not run.** The Python package was not installed and its tests were not run for this page.

---

## 9. Before production

The steps above confirm that the verifier works on a test machine. A production verifier needs more configuration.

### 9a. Use a persistent nonce store

`MemoryNonceStore` keeps nonces in process memory. It loses them on restart, so a restarted process can accept a replayed authorization that is still inside its TTL. Production verifiers must use a persistent `NonceStore` shared across processes and instances, for example one backed by Redis or a database.

Each store only needs to keep a nonce for as long as the maximum TTL you configure (`maxTtlSeconds`, default `300`).

If you run several receiving systems, point all of them at the same shared store if you need single-use across the fleet. Otherwise each system enforces single-use on its own.

### 9b. Set the maximum TTL

`maxTtlSeconds` defaults to `300`. Set it to the longest authorization lifetime you are prepared to accept. A lower value limits how much damage a compromised signer can do with a long-lived envelope.

### 9c. Match the signature algorithm

The verifier checks using the one algorithm it is configured for. It does not detect the signer's algorithm. The signer and every verifier must use the same `SIGNATURE_PROVIDER`, and the verifier must hold the matching public key.

The `algorithm` field in an envelope is informational. A mismatch fails verification. It is not routed to another algorithm.

### 9d. Supply the key out of band

Pass the public key as a `KeyObject` to `EnvelopeVerifier`. The package does not read keys from disk, environment variables or the network. Distribute the key through your normal configuration or secret manager.

### 9e. Minimal configuration

```ts
import { EnvelopeVerifier } from "@parmana/envelope-verifier";

const verifier = new EnvelopeVerifier({
  publicKey, // from Parmana, out of band
  nonceStore, // a persistent NonceStore, see 9a
  maxTtlSeconds: 300, // see 9b
});
```

Express users: import `requireParmanaAuthorization` from `@parmana/envelope-verifier/express`. Express is an optional peer dependency (`^5.3.0`).

---

## 10. Checklist

- [ ] Node `24.x` installed and active (`node --version`).
- [ ] Repository cloned and the tested commit SHA recorded.
- [ ] `npm install` completed at the repository root.
- [ ] `npm run build:packages` exits `0`.
- [ ] `npx vitest run packages/envelope-verifier` passes 39 of 39 tests.
- [ ] Genuine evidence record verifies (exit `0`).
- [ ] Tampered evidence record fails (exit `1`).
- [ ] Public key for your deployment obtained from the Parmana API, not generated locally.
- [ ] Production nonce store is persistent and shared where needed.
- [ ] `maxTtlSeconds` set deliberately.
- [ ] Python verifier installed with `parmana[verify]`, if used. **Not yet verified here.**

---

## What was run for this page

Environment: Linux container, Node `v24.22.3`, npm `10.9.9`, Python `3.13.18`, commit `0925020` on branch `claude/trusting-meitner-lkpwaq`, 2026-12-16.

| Check                                         | Command                                                                          | Result                                           |
| --------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------ |
| Build packages                                | `npm run build:packages`                                                         | exit 0, 16 packages stamped                      |
| Verifier tests, from root                     | `npx vitest run packages/envelope-verifier`                                      | 39 of 39 passed                                  |
| Verifier tests, from package, no policy dir   | `npx vitest run --root packages/envelope-verifier`                               | 5 suites failed: `PARMANA_POLICY_DIR is not set` |
| Verifier tests, from package, with policy dir | `PARMANA_POLICY_DIR=./policies npx vitest run --root packages/envelope-verifier` | 39 of 39 passed                                  |
| Offline verify, genuine record                | `scripts/verify-trust-record.ts record.json default=…`                           | valid, exit 0                                    |
| Offline verify, tampered record               | `scripts/verify-trust-record.ts record-tampered.json default=…`                  | invalid, exit 1                                  |
| Offline verify, no arguments                  | `scripts/verify-trust-record.ts`                                                 | usage, exit 2                                    |
| Python verifier                               | `pip install "parmana[verify]"` and `pytest`                                     | **not run**                                      |
| Live key fetch from a Parmana host            | `curl …/keys/default`                                                            | **not run**                                      |
| Full `npm test`                               |                                                                                  | **not run**                                      |

## Open items

- The Python verifier setup in step 8 is not yet checked.
- The published verifier packages in `pavancharak/parmana-verifier` are out of scope here.
- The evidence `verifier-output.txt` refers to `bin/parmana-verify.mjs` and `anchor.pem`. Neither exists in this repository, so this page does not reproduce that output. It reproduces the `scripts/verify-trust-record.ts` result instead.

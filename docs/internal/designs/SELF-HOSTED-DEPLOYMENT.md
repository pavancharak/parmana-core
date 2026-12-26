# Design: self-hosted deployment and data egress

Status: **partly implemented.** This note states the deployment model, records the outbound calls found in the code, and tracks what has changed. Items still open are in section 6. Changes are on `claude/amazing-wright-yzoy50`; check the branch history for what has landed.

Related: `docs/internal/designs/VERIFIER-POLICY.md`; `docs/internal/decisions/DECISION-CRYPTO-MODE-DEFAULT.md` (CRYPTO-D1).

---

## 1. Deployment model

Parmana is software that customers run in their own environment. Parmana does not host customer data. The customer is responsible for where the software runs and where its data is held, and for the regulatory duties that follow from it (for example the RBI payment data rule and the CERT-In logging and reporting rules).

Consequences:

- MeitY empanelment does not apply to Parmana as software. It applies to a provider offering hosted cloud services.
- Data residency is the customer's choice of infrastructure. Parmana must run entirely inside it.
- Parmana must not send customer data, telemetry or logs to the vendor, unless the customer turns on a feature that does so and says so in writing.

## 2. Outbound calls found in the code

Found by a read-only search of `packages/*/src` and `python/parmana`. Test files are excluded. The status column is the state at the time of this note.

| Location                                                                | Destination                                                                               | When it happens                                                | Default before                          | Status                                                                                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/cli/src/config.ts`                                            | `parmana-api-real.vercel.app`                                                             | Every CLI call without an address                              | Vendor's hosted API                     | **Done.** The default is removed. The CLI refuses to run until an address is given with `--api-url`, `PARMANA_API_URL`, or a profile. Breaking change: needs a release note.                                                                                                                  |
| `packages/api/src/routes/handbook.ts` (`PDF_URL`) and `handbook-pdf.ts` | `parmana-api-real.vercel.app`                                                             | The handbook download, its email capture, and the handbook PDF | Vendor's hosted PDF, served to everyone | **Done.** The download needs no email and records nothing. The handbook PDF is served only when `PARMANA_HANDBOOK_DOWNLOAD=true`. The redirect is relative. Existing email rows are not yet deleted (see the decision register, HANDBOOK-D1).                                                 |
| `packages/api/src/auth/probeOidcPolicy.ts`                              | `parmana-api-real.vercel.app` (audience) and `token.actions.githubusercontent.com` (JWKS) | The OIDC probe                                                 | Vendor's hosted URL                     | **Done.** The audience and the probe workflow come from `PARMANA_PROBE_AUDIENCE` and `PARMANA_PROBE_JOB_WORKFLOW_REF`, with no default. The server refuses to start with the probe on and either setting missing. The issuer and key-set URLs are GitHub's and the same for every deployment. |
| `packages/api/src/routes/reference.ts`                                  | `cdn.redoc.ly`, script loaded in the browser                                              | Opening the API reference page                                 | Vendor CDN, unpinned `latest`           | **Done.** ReDoc 2.5.4 is vendored in `docs/site/vendor/redoc`, and served from the same origin after a SHA-256 check.                                                                                                                                                                         |
| `packages/api/src/auth/GitHubOidcAuthenticator.ts`                      | `token.actions.githubusercontent.com`                                                     | GitHub-based login only                                        | Off unless configured                   | Kept, documented as optional.                                                                                                                                                                                                                                                                 |
| `packages/api/src/bootstrap/createAlertSink.ts` (`ALERT_WEBHOOK_URL`)   | Customer-chosen                                                                           | When alerts fire                                               | Off                                     | Kept. The customer sets the destination. Doctor lists it.                                                                                                                                                                                                                                     |
| `packages/execution-gateway/src/HttpConnector.ts` and related           | Third-party services                                                                      | Customer connectors, such as payment providers                 | Customer-configured                     | Kept. Each needs a data-flow entry in the customer's record.                                                                                                                                                                                                                                  |

No telemetry or analytics SDK was found in the source.

## 3. What a customer needs

1. **Run without any call to the vendor.** Every default in section 2 is removed or bundled, and the server starts with no outbound network access. Two defaults remain open (section 6).
2. **Customer-held keys.** Signing keys live in the customer's HSM or KMS, inside India where they require it. The policy key follows VERIFIER-POLICY section 7.
3. **Offline verification.** Already available. Auditors verify records with only the public key.
4. **Logs in India.** CERT-In requires 180 days of logs held in India. The customer's storage must be configured for that. Parmana should export logs in a form the customer can hand over on request.
5. **Data map for DPDP.** A list of the personal data Parmana stores, where, and for how long, so the customer can answer access and erasure requests. Personal data should stay out of the signed record, or only hashes of it should go in (see section 4).
   Current state: the only direct personal data is in `handbook_download_leads` (email addresses captured before 2026-12-01). The download no longer asks for an email, so new rows are not created. Order and payment identifiers in trust records can identify a customer when combined with the customer's own records, so they are personal data in a hosted deployment.
6. **Installation check.** **Done, for destinations set in the environment.** Doctor lists each configured destination by host (`ALERT_WEBHOOK_URL`, `DATABASE_URL`, the KMS endpoint), never paths, query strings or passwords, and warns when a destination is the vendor's hosted service. It cannot see hard-coded hosts (section 6).

## 4. Tension to resolve: erasure and signed records

Signed, append-only records conflict with a right to erasure. The design answer is to keep personal data out of signed records: store an identifier and a hash, with the personal data kept in a separately deletable store. Deleting the personal data then does not break the signed record. This needs a decision, and counsel should confirm it is sufficient. **Open.**

## 5. Tests required

1. With no network access, the server starts, serves requests, and writes a signed record. **Done:** `packages/api/tests/unit/no-network-server.test.ts` (the health check, the API document, the reference page) and `packages/api/tests/unit/no-network-records.test.ts` (executing a transaction stores a signed record that reads back). Both run in a namespace with no outbound route, as described in operator runbook NO-NETWORK-TEST (private repository).
2. No default URL points at the vendor. **Partly done:** the CLI, the handbook routes and the reference page are covered. The OIDC probe defaults are removed.
3. The API reference page loads with no external request. **Done:** `packages/api/tests/unit/reference-api.test.ts` checks for the CDN address and for the served bundle's hash.
4. Doctor lists every configured outbound destination. **Done** for environment-set destinations, with tests in `packages/shared/tests/unit/doctor.test.ts`. Hard-coded hosts are not covered by this check.
5. The handbook routes are not served unless the flag is set. **Done:** `packages/api/tests/unit/routes/handbook.test.ts`.

Test results on the machine where these changes were made: the CLI suite passes (87 of 87), the reference and handbook route tests pass, and the shared Doctor and config tests pass (73 of 73). These were run on Node 22 with test environment variables set by hand. The full repository suite needs Node 24, and the push preflight runs it.

## 6. Open items

- Hard-coded hosts that Doctor cannot see. The known ones are in section 2.
- Erasure design (section 4), for counsel.
- Whether a customer can opt in to vendor support telemetry, and on what terms.
- Packaging and licensing for self-hosted distribution.

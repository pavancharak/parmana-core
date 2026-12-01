# Design: self-hosted deployment and data egress

Status: **proposed.** This note states the deployment model, records the outbound calls found in the code, and lists what must change before a customer can run Parmana in an air-gapped or India-only environment. No code is changed here.

Related: `docs/internal/designs/VERIFIER-POLICY.md`; `docs/internal/decisions/DECISION-CRYPTO-MODE-DEFAULT.md` (CRYPTO-D1).

---

## 1. Deployment model

Parmana is software that customers run in their own environment. Parmana does not host customer data. The customer is responsible for where the software runs and where its data is held, and for the regulatory duties that follow from it (for example the RBI payment data rule and the CERT-In logging and reporting rules).

Consequences:

- MeitY empanelment does not apply to Parmana as software. It applies to a provider offering hosted cloud services.
- Data residency is the customer's choice of infrastructure. Parmana must run entirely inside it.
- Parmana must not send customer data, telemetry or logs to the vendor, unless the customer turns on a feature that does so and says so in writing.

## 2. Outbound calls found in the code

Found by a read-only search of `packages/*/src` and `python/parmana`. Test files are excluded.

| Location                                                              | Destination                                                                               | When it happens                                | Default               | Required change                                                                       |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------- |
| `packages/cli/src/config.ts` (`DEFAULT_API_URL`)                      | `parmana-api-real.vercel.app`                                                             | Every CLI call, unless overridden              | Vendor's hosted API   | Default must be unset. The CLI requires an explicit server URL.                       |
| `packages/api/src/routes/handbook.ts` (`PDF_URL`)                     | `parmana-api-real.vercel.app`                                                             | The handbook route                             | Vendor's hosted PDF   | Serve the PDF from the customer's own deployment, or from a bundled file.             |
| `packages/api/src/auth/probeOidcPolicy.ts`                            | `parmana-api-real.vercel.app` (audience) and `token.actions.githubusercontent.com` (JWKS) | The OIDC probe                                 | Vendor's hosted URL   | Make the audience and issuer configuration, with no default.                          |
| `packages/api/src/routes/reference.ts`                                | `cdn.redoc.ly` (script loaded in the browser)                                             | Opening the API reference page                 | Vendor CDN            | Bundle the script with the deployment. An air-gapped customer cannot load it.         |
| `packages/api/src/auth/GitHubOidcAuthenticator.ts`                    | `token.actions.githubusercontent.com`                                                     | GitHub-based login only                        | Off unless configured | Keep, documented as optional.                                                         |
| `packages/api/src/bootstrap/createAlertSink.ts` (`ALERT_WEBHOOK_URL`) | Customer-chosen                                                                           | When alerts fire                               | Off                   | Keep. The customer sets the destination.                                              |
| `packages/execution-gateway/src/HttpConnector.ts` and related         | Third-party services                                                                      | Customer connectors, such as payment providers | Customer-configured   | Keep. These are by design, and each needs a data-flow entry in the customer's record. |

No telemetry or analytics SDK was found in the source.

## 3. What a customer needs

1. **Run without any call to the vendor.** Every default in section 2 is removed or bundled, and the server starts with no outbound network access.
2. **Customer-held keys.** Signing keys live in the customer's HSM or KMS, inside India where they require it. The policy key follows VERIFIER-POLICY section 7.
3. **Offline verification.** Already available. Auditors verify records with only the public key.
4. **Logs in India.** CERT-In requires 180 days of logs held in India. The customer's storage must be configured for that. Parmana should export logs in a form the customer can hand over on request.
5. **Data map for DPDP.** A list of the personal data Parmana stores, where, and for how long, so the customer can answer access and erasure requests. Personal data should stay out of the signed record, or only hashes of it should go in (see section 4).
6. **Installation check.** Doctor reports any configured outbound destination, so the customer can confirm the deployment is closed.

## 4. Tension to resolve: erasure and signed records

Signed, append-only records conflict with a right to erasure. The design answer is to keep personal data out of signed records: store an identifier and a hash, with the personal data kept in a separately deletable store. Deleting the personal data then does not break the signed record. This needs a decision, and counsel should confirm it is sufficient.

## 5. Tests required

1. With no network access, the server starts, serves requests and produces records.
2. No default URL points at the vendor. Each default in section 2 is checked by a test that fails if one reappears.
3. The API reference page loads with no external request.
4. Doctor lists every configured outbound destination.

## 6. Not decided here

- Whether a customer can opt in to vendor support telemetry, and on what terms.
- The erasure design in section 4.
- Packaging and licensing for self-hosted distribution.

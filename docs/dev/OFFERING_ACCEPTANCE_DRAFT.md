# Parmana offering: acceptance criteria (draft for owner review)

- **Status:** proposed. Nothing here is accepted yet. Every criterion's status is `not checked`.
- **Owner:** Pavan Charak. Acceptance principles change only by owner decision (see `docs/ACCEPTANCE_CRITERIA.md`, section 10).
- **Relation to existing criteria:** `docs/ACCEPTANCE_CRITERIA.md` defines the product criteria (AC-01 to AC-20, B and G items). This draft is the layered view: what must be true, in order, for the whole offering to work, from the core to the developer-facing product. Where a criterion here is already an AC item, the AC ID is given.

## How to read this

Layers are ordered. A layer is checked only when every layer below it has passed. A failure in a lower layer makes the layers above it unverified, not failed.

| Layer | Component  | Question it answers                                                 |
| ----- | ---------- | ------------------------------------------------------------------- |
| 0     | Foundation | Does the software build, deploy and run reproducibly?               |
| 1     | Core       | Does Parmana decide, enforce and record correctly?                  |
| 2     | Verifier   | Can a third party check the records without trusting Parmana?       |
| 3     | Connect    | Can a partner or agent reach Parmana correctly and safely?          |
| 4     | Connectors | Does a real business system work through Parmana?                   |
| 5     | Offering   | Can a customer adopt, run and trust it from the published material? |

Each criterion has an ID, a statement, how it is checked, and the evidence it produces.

---

## Layer 0: foundation

| ID   | Criterion                                                                                                | How it is checked                                             | Evidence                                       |
| ---- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------- |
| F-01 | A clean checkout of `main` installs and builds with no manual steps.                                     | `npm ci && npm run build:packages` on a fresh clone.          | Command output, commit SHA.                    |
| F-02 | The full test suite passes against a fresh, empty database.                                              | Run `npm test` on an empty database.                          | Pass counts, database version.                 |
| F-03 | The policy directory used by tests is the one CI uses.                                                   | The test setup pins `PARMANA_POLICY_DIR` (`vitest.setup.ts`). | Test run output.                               |
| F-04 | Production configuration is refused when a required setting is missing.                                  | Start the API with a required variable unset.                 | Startup error, non-zero exit.                  |
| F-05 | Migrations apply in order and the schema matches the code.                                               | Run migrations on an empty database, then the schema check.   | Migration log.                                 |
| F-06 | Every release artifact is traceable to a commit and a signed approval where policy changes are involved. | Check the governance log and the release tag.                 | Log verification output (`policy-log:verify`). |

## Layer 1: core

| ID   | Criterion                                                                                                        | How it is checked                                                                     | Evidence                                          |
| ---- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------- |
| C-01 | A business request gets exactly one of three outcomes: executed, refused, or unresolved. Never silently dropped. | Integration tests for each outcome (AC-14, section 2 "Three execution outcomes").     | Test output, outcome records.                     |
| C-02 | Authorization uses the policy version in effect, and the decision names that version.                            | Policy version binding tests (AC-07, AC-16).                                          | Decision record with version.                     |
| C-03 | A policy change takes effect only after a signed, separate-person approval.                                      | Maker-checker tests, approval log coverage (AC-09, AC-16, section 6 gates).           | `policy-log:verify -- --require-coverage` passes. |
| C-04 | A refusal is recorded with the reason and no action is taken.                                                    | Refusal record tests (RFC-0021, AC-19 family).                                        | Refusal record, verification result.              |
| C-05 | A duplicate or replayed request does not execute twice.                                                          | Duplicate and concurrent-execute tests (AC-13, G-54 family).                          | Test output.                                      |
| C-06 | A caller can only see and act on its own transactions.                                                           | Caller scoping tests (AC-18).                                                         | Test output.                                      |
| C-07 | The kill switch stops execution, and the stop is audited.                                                        | Kill-switch tests.                                                                    | Test output, audit record.                        |
| C-08 | Gateway enforcement cannot be bypassed on the deployed path.                                                     | Bypass test in `docs/internal/connectors/ENFORCING_THE_GATEWAY_PATH.md` (AC-08, G-2). | Bypass test result on the deployed system.        |
| C-09 | Every execution record is complete or the failure is recorded.                                                   | Incomplete-record tests (AC-11).                                                      | Test output, failure record.                      |

## Layer 2: verifier

| ID   | Criterion                                                                        | How it is checked                                          | Evidence                     |
| ---- | -------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------- |
| V-01 | A signed decision or record verifies offline with only the published public key. | Offline verifier run with no network (AC-12).              | Verification output, key ID. |
| V-02 | A tampered record fails verification, with the reason.                           | Tamper tests, one per signed field.                        | Failure output per tamper.   |
| V-03 | The verifier and the published spec agree on the same test vectors.              | Cross-language parity tests (AC-12, Python parity).        | Parity output.               |
| V-04 | The public key is published at a stable location with a stable key ID.           | `GET /.well-known/jwks.json` returns the key (live check). | JWKS output.                 |
| V-05 | The audit trail is append-only and its chain verifies.                           | Caller audit chain verifier (AC-11).                       | Chain verification output.   |

## Layer 3: connect

| ID   | Criterion                                                                                  | How it is checked                                                      | Evidence        |
| ---- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | --------------- |
| K-01 | A partner can get a decision with one request, using its own key, and gets a clear answer. | Partner decision integration test (`examples/07-inbound-refund-flow`). | Example output. |
| K-02 | A partner's key is scoped to that partner's grants and nothing more.                       | Caller scoping tests (AC-18, G-3).                                     | Test output.    |
| K-03 | The SDK and CLI report errors with the code and the identifiers needed to reconcile.       | Error-path tests, EXECUTION_OUTCOME_UNKNOWN style (G-63 family).       | Test output.    |
| K-04 | The SDK sends no credentials in responses or logs.                                         | Credential non-exposure test (AC-09).                                  | Test output.    |
| K-05 | Connector SDK versions are compatible with the core's contract version.                    | Contract version check in `packages/connector-sdk`.                    | Check output.   |

## Layer 4: connectors

| ID   | Criterion                                                                           | How it is checked                                                               | Evidence                   |
| ---- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------- |
| N-01 | Each published connector passes its own conformance tests against the current core. | Run the connector's test suite against the current core (`parmana-connectors`). | Pass counts per connector. |
| N-02 | A connector's credentials are held by Parmana, not the caller (AC-09).              | Credential isolation test.                                                      | Test output.               |
| N-03 | A connector's failure is reported as unresolved or failed, never as success.        | Connector failure tests.                                                        | Test output.               |
| N-04 | A connector runs against a real business system in at least one live workflow.      | The G-5 refund run is the first case.                                           | G-5 evidence record.       |

## Layer 5: offering

| ID   | Criterion                                                            | How it is checked                                                      | Evidence                                         |
| ---- | -------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------ |
| O-01 | The live demo runs from a clean checkout (AC-15).                    | Reproduce `docs/dev/LIVE_DEMO.md` steps.                               | Demo output.                                     |
| O-02 | Every documented command in the public docs runs as written.         | Run the commands in `parmana-docs` against the current release.        | Run log.                                         |
| O-03 | The public API reference matches the running API.                    | Compare `openapi` with the live routes.                                | Diff output.                                     |
| O-04 | The product claims on the website match the criteria that pass.      | Review each claim on `parmana-site` against this document.             | Claim list with the criterion ID for each claim. |
| O-05 | A customer can complete one end-to-end workflow from the docs alone. | A walkthrough by someone who did not build it.                         | Walkthrough record.                              |
| O-06 | The security and threat material matches the implemented controls.   | Review `THREAT-MODEL.md` and `SECURITY.md` against the criteria above. | Review record.                                   |
| O-07 | Release gates (AC-17) are signed by the owner, per gate.             | Owner sign-off record.                                                 | Signed record.                                   |

---

## Gaps in this draft

- Layer 4 lists connectors generally. The concrete list of published connectors and their conformance tests has not been checked against `parmana-connectors`.
- Layer 3 has not been checked against the published SDK and CLI packages in this draft. The criteria assume the names in `packages/connector-sdk` and `packages/cli`.
- O-02 and O-03 need the `parmana-docs` and `openapi` contents checked before they can be run.
- F-02: corrected 2026-12-26. CI already runs the suite on a fresh Postgres 16, applies all migrations, and sets `PARMANA_REQUIRE_DATABASE=1` (`ci.yml`, lines 25 to 177). This gap is closed.

## Decisions needed

1. Accept the layer order, or change it.
2. Confirm which criteria are blocking for a first customer, and which can wait.
3. Name the owner for each layer, so every criterion has someone who runs it.

---

## Connector gap check (2026-12-26)

Checked against `pavancharak/parmana-connectors` at commit `842fa07` (main), cloned and tested in a sandbox. Nothing in the connectors repo was changed.

### What was run

- `npm ci` and `npm test` in the connectors repo: **27 test files passed, 3 skipped; 361 tests passed, 13 skipped.**
- Skipped by design when no database URL is set: `tests/service/nonce-store.postgres.test.ts`, `tests/service/release-ledger.postgres.test.ts`.
- Skipped unless live mode is on: `tests/connectors/github/github-live.test.ts`.

### Results against the connector criteria

| ID   | Result                                                                                                                  | Evidence                                            |
| ---- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| N-01 | **Partly met.** The offline suite passes, but the two Postgres tests and the GitHub live test did not run here.         | Test output above.                                  |
| N-02 | Not checked in this pass.                                                                                               | Needs a credential isolation test per connector.    |
| N-03 | **Not met for two connectors.** Slack and GitHub can repeat an action if they are called twice.                         | README "Open items before any connector goes live". |
| N-04 | **Not met.** No connector has run against a live business system. Razorpay passed in test mode only.                    | README "Where things stand".                        |
| K-05 | **Not met.** The connectors pin `@parmana/sdk` and `@parmana/crypto` at **6.0.4**. Current core packages are **6.0.6**. | `package.json` in both repos.                       |

### Other gaps

- **Connector status by name** (README table): Razorpay is test mode only. Paytm is staging only. Slack and HubSpot have not run against a live system. GitHub's live tests passed on 2026-11-24 against a test repository, and its public endpoint serves merge only. Zerodha is paper only, with no live mode. Zoho Books has been built for the India data centre but not run against a live organization.
- **Zoho Books:** it does not check the target of an invoice before creating it, and it has no duplicate check beyond the go-ahead record and the reference number. Core has no rule for it yet.
- **Connector list mismatch:** the README's `PARMANA_CONNECTOR` line lists six names (github, hubspot, paytm, razorpay, slack, zoho), but the connectors table and `src/connectors` include Zerodha as well. Confirm whether Zerodha is in scope.
- **Live money is off.** Live keys are refused unless `PARMANA_ALLOW_LIVE_KEYS=true` is set.
- **Core has five connectors not yet moved out:** Razorpay, GitHub, HubSpot and Slack still need their setup in core.

### What this changes in the draft

- N-01 needs the Postgres and live tests run in CI or against a real database before it can be called met.
- K-05 needs the pin moved to the current core, or a documented reason to stay on 6.0.4.
- Razorpay (N-04) is the first live candidate, through the G-5 run.

---

## Core and docs gap check (2026-12-26)

Checked against `parmana-core` at `6e694ab` (main) and `parmana-docs` at `22dd1c0`. Nothing was changed in either repo.

| ID                  | Result                                                                                                                                                                                                                               | Evidence                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| F-02                | **Met in CI.** Fresh Postgres 16, all migrations applied, `PARMANA_REQUIRE_DATABASE=1`.                                                                                                                                              | `.github/workflows/ci.yml` lines 25 to 177.                         |
| K-01                | **Example exists.** `examples/07-inbound-refund-flow/run.ts`. Not run in this check.                                                                                                                                                 | File listing.                                                       |
| SDK and CLI names   | **Confirmed.** `@parmana/connector-sdk` and `@parmana/cli` exist.                                                                                                                                                                    | `packages/connector-sdk/package.json`, `packages/cli/package.json`. |
| O-03                | **Not met.** The inbound refund routes (`/v1/inbound/decisions`, `/v1/inbound/outcomes`, `/v1/inbound/checks`) are registered in `packages/api/src/app.ts` but are **absent from `openapi/openapi.yaml`** (0 mentions of "inbound"). | `grep -c inbound openapi/openapi.yaml` returns 0.                   |
| O-02                | **Partly met.** Public inbound pages exist (`commands/api-inbound-decision-request.mdx`, `commands/api-inbound-outcome-report.mdx`). Only one `parmana-ops` command appears in the docs repo, and it is `parmana-ops log verify`.    | Grep of `parmana-docs`.                                             |
| O-02 (command name) | **Mismatch to confirm.** The ADR (`ADR-0023`) names `parmana-ops log verify`. Core's script is `policy-log:verify`. A grep of `packages/cli/src` for a `log` command found none. Not yet confirmed by running the CLI.               | `package.json` line 60; `packages/cli/src`.                         |

### What this changes

- O-03 needs the three inbound routes added to the OpenAPI document. This is a documentation change in the API contract, so it should go through a PR and be checked against the running routes, not edited by hand here.
- O-02 needs a check of every documented command by running it. The `log verify` name must be confirmed before the docs are changed.

---

## Update: O-03 (2026-12-26)

Dated note. The entry above is not rewritten.

- **O-03 is now partly met.** PR #1095 (merged as `c59330b` on `main`) adds the three inbound refund routes, and the redeem route, to `openapi/openapi.yaml`. The inbound operations now have request fields, status codes, and response examples drawn from `packages/api/src/routes/inbound-*.ts`. The architecture tests and the route-parity test pass, and the preflight passed in full (610 files, 5,686 tests).
- **Not yet met.** The criterion asks that the reference match the running API. The match checked here is between the spec and the code, not the live deployment. The live check needs a request to `parmana-api-real.vercel.app` with a partner key, which has not been run.
- **Other OpenAPI gaps are not re-checked.** The earlier path comparison was noisy, so it does not settle whether any other route is missing from the spec.

## Update: O-03 after the live deploy (2026-12-26)

Dated note. The entries above are not rewritten.

- **Live spec now lists the inbound routes.** The production deploy of `8895e29` (PR #1095 and #1096 merged) finished successfully at 05:19:13Z. `https://parmana-api-real.vercel.app/openapi.yaml` contains 17 references to `/v1/inbound/`.
- **Live routes are mounted.** The four inbound routes answer unauthenticated calls with `401`, as before the change. No business data was sent.
- **O-03 status: partly met.** The inbound routes are documented and match the running API. The criterion as written covers the whole reference. The full comparison of every route in the live spec with the running API has not been done.
- **Next step for O-03.** Compare every path and method in the live `openapi.yaml` with the routes the live API serves, not only the inbound ones.

## Result: O-03 full comparison (2026-12-26)

Dated note. The entries above are not rewritten.

Method: the live `openapi.yaml` lists 98 operations. Each was requested once on `https://parmana-api-real.vercel.app` without a key. `POST /handbook/download-leads` was not sent, because it writes a record. `GET` on the same route was sent, and it is read-only.

| Result   | Count | Meaning                                                     |
| -------- | ----- | ----------------------------------------------------------- |
| 401      | 84    | Route is mounted and refuses an unauthenticated call.       |
| 200      | 8     | Public route answers.                                       |
| 400      | 3     | Route ran and rejected an empty body.                       |
| 404      | 0     | No documented route is missing.                             |
| 302      | 1     | `GET /handbook/download-leads` redirects.                   |
| Not sent | 1     | `POST /handbook/download-leads`, to avoid writing a record. |

`GET /keys/{keyId}` answered 404 for a placeholder ID, and 200 for `parmana-prod`.

**O-03 status: met for route presence.** Every documented operation is served.

**Not checked:**

- Response bodies and schemas. Only the route is checked, not whether the response has the documented shape.
- Routes served but missing from the spec. These cannot be listed from outside. The route-parity test covers routes in the code.

**Open finding.** The public key document names the key `alias/parmana-prod`. `GET /keys/parmana-prod` answers, and `GET /keys/alias%2Fparmana-prod` returns 400 "invalid format". Whether signed decisions carry the same ID as the JWKS entry has not been checked. Resolve this before the G-5 run.

## Update: key ID alias fix is live (2026-12-26)

Dated note. The entries above are not rewritten.

- **Fix:** PR #1097 (merged as `8143056`) lets `GET /keys/:keyId` accept the `alias/<name>` form that the JWKS lists.
- **Deploy:** the production deploy of `e686372` finished successfully at 06:35:45 UTC. That commit is the runbook merge (PR #1098) on top of `8143056`, so it includes the fix. The deploy ran about 75 minutes after the fix merged. The earlier production deploy, `8895e29`, was at 05:19 UTC.
- **Checks against the live API:**
  - `GET /keys/alias%2Fparmana-prod` returns 200 with `keyId: alias/parmana-prod`.
  - It returns the same public key as `GET /keys/parmana-prod`.
  - `GET /keys/alias%2Fdoes-not-exist` returns 404.
  - `GET /keys/alias%2Faws%2Fx` returns 400.
- **Open item:** the OpenAPI document does not yet list the alias form.

The open finding about the key ID mismatch is resolved. Signed decisions still carry no key ID, so signature checks were never affected.

## Update: alias form is in the live OpenAPI spec (2026-12-26)

Dated note. The entries above are not rewritten.

- **Change:** PR #1099 (merged as `34b5df8`) documents the alias form of `GET /keys/{keyId}` and the 400 response.
- **Deploy:** the production deploy of `34b5df8` succeeded at 06:53:49 UTC.
- **Checks against the live API:**
  - `/openapi.yaml` contains the "Alias names" paragraph and the 400 "not a valid key name" response, with the `keyId has an invalid format` example.
  - `GET /keys/alias%2Fparmana-prod` still returns 200.
- **Open item from the 2026-12-26 update:** resolved. The OpenAPI document now lists the alias form.

## Update: Vercel claude/* glob check (2026-12-26)

Dated note. The entries above are not rewritten.

- **Setting:** `vercel.json` sets `"git": {"deploymentEnabled": {"claude/*": false}}` (PR #1096, merged as `8895e29`).
- **Evidence:** commit `6ea55c4` on `claude/openapi-alias-form` changed `openapi/`, so the `ignoreCommand` would not skip it. It produced no Vercel deployment. Its only preview was a Mintlify preview on `staging - docs/site`, created by `mintlify[bot]`.
- **Not used as evidence:** commit `b42cb44` on `claude/deploy-check-runbook` changed only a `.md` file, which the `ignoreCommand` skips. Its absence of a deployment does not test the glob.
- **Not checked:** the Vercel dashboard. The Vercel host is blocked from this session, so the result rests on GitHub deployment records.
- **Not changed:** Mintlify still creates previews for `claude/*` branches. That is a separate system and is not covered by `vercel.json`.

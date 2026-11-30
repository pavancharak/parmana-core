# Readiness: parmana-verifier, 2026-11-30

Status: assessment. Read-only. No code changed in either repository.

Subject: `pavancharak/parmana-verifier` at commit `6399404` (package version 5.0.0, changelog entry dated 2026-11-21).

## Verdict

Not production-ready. The verifier's own tests pass, but the external security review has not been done, the verifier has not been tested against records from a live deployment, and partners have no defined way to obtain the key it trusts.

## Evidence for each condition

| Condition                                                 | Status     | Evidence                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Independent security review completed, findings closed | Not met    | `docs/SECURITY-REVIEW.md` is a scope document for an external reviewer. It has questions and no findings or sign-off. Its scope describes version 0.3.0, and a note at its top says the verifier has changed since. No dated review report exists under `reports/`. The verification-gaps doc (review coverage item, the "Review coverage" entry) still lists this as open. |
| 2. Agreement with parmana-core's signed records           | Partly met | The test vectors are two records signed by parmana-core's own signing code (hybrid and single mode). `cases.json` has 16 cases, read by both the Node and Python suites. The security-review doc says these vectors are not an independent specification, because the service generated them and checked them against its own code.                                         |
| 3. Partners can obtain and check the key                  | Not met    | Keys are pinned by SHA-256 fingerprint in a trust set that the operator supplies. The verifier cannot tell whether a pinned key belongs to Parmana. The gap is recorded as G-173 in the verification-gaps doc.                                                                                                                                                              |
| 4. Tested against real records from a live deployment     | Not met    | No records from a live deployment exist in the repository. Test records are labelled "TEST KEY - NOT FOR PRODUCTION" and the vectors README marks them test-only.                                                                                                                                                                                                           |

## What was run

- `npm test` in parmana-verifier, on Node 24.22.2: 103 tests, 103 passed, 0 failed, 0 skipped. Exit status 0.
- The Python suite was not run in this assessment.
- The examples (`npm run examples`) were not run.

## Other observations

- **Breaking change in 5.0.0 (decision D24).** Only schema version 3 is accepted. Any partner still producing version 2 records will have them refused before the signature is read. Partners need to be on version 3 before relying on this verifier.
- **Runtime requirement.** The hybrid ML-DSA-65 checks need Node 24 with OpenSSL 3.5 or later. On other runtimes the hybrid tests are skipped, and the verifier does not fail. A partner who believes the hybrid check ran may be wrong, so deployments should confirm the runtime.
- **Revocation.** The verifier checks only the `compromised` flag and the validity window. It does not check revocation status for keys (compare G-166 in parmana-core).
- **Scope gap in the security review.** The review excludes the service that produces records and signatures, and excludes key generation, storage and rotation. Those are where the custody risks sit (G-170), so an external review of the verifier alone would not cover them.

## What would change the verdict

1. An external security review, with its findings published and closed, against the current version (not 0.3.0).
2. Conformance tests against records produced by a live deployment, with the expected results recorded.
3. A documented way for partners to obtain the trust set and confirm each key (G-173). The design options are in DESIGN-VERIFIER-LIMITS.md, section 3.1.
4. The review scope extended, or a separate review commissioned, for the service's key custody (G-170).

## Links

- DESIGN-VERIFIER-LIMITS.md, DESIGN-VERIFIER-VISION.md
- G-166, G-170, G-173 in VERIFICATION-GAPS.md

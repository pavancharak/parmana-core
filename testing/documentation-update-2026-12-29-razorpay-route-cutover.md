# Documentation update: razorpay:refund route cutover and migration apply

- **Date:** 2026-12-29
- **Trigger:** "DOCUMENT ALL" (owner request, following the production route change and migration)
- **Commit:** see the commit that adds this file on branch `claude/document-2026-12-29`
- **Branch:** `claude/document-2026-12-29`

## Documents checked

| Document                             | Changed | Reason                                                                                                                                                                              |
| ------------------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`     | no      | No plan, phase or exit criterion changed.                                                                                                                                           |
| `docs/ASSURANCE_TESTING_STANDARD.md` | no      | No standard requirement or mapping changed.                                                                                                                                         |
| `docs/ASSURANCE_RESULTS.md`          | no      | No test or check was run that the results log covers. Migration status and approvals are operational events, recorded in the executor incident record and in OPEN_ITEMS section 10. |
| `docs/ASSURANCE_DECISIONS.md`        | no      | No owner decision on the assurance plan was taken. The cutover followed existing governance.                                                                                        |
| `docs/assurance/OPEN_ITEMS.md`       | yes     | Added section 10 for the open items from this session.                                                                                                                              |
| `CLAUDE.md`                          | no      | No rule changed.                                                                                                                                                                    |

## Checks

- [x] Migration `20261222120000_add_parameter_schema_to_external_connectors.sql` read before apply. It adds two nullable JSONB columns with `IF NOT EXISTS` and drops nothing.
- [x] Production migration status before and after: 79 applied, 1 pending, then 80 applied, 0 pending (owner's terminal output, 2026-12-29).
- [x] Revoke change `38564147-9832-4add-839a-9b2ebb02324c` approved by `mamta-checker`; database row `5d397f58…` shows `revoked` with that change id.
- [x] Register change `d3db3f45-29b8-4095-9fb3-0132ca790fa1` approved by `mamta-checker`; active row shows endpoint `https://parmana-executor.vercel.app/execute`.
- [ ] `npx prettier --check` on the changed files: not run in this session. The file is Markdown and the table was written by hand.
- [ ] Commands and workflow names: not applicable; no command or workflow named here was changed.
- [ ] Commit signing: not run. The repository's signing key is not configured in this session; the commit is signed off (`-s`) only.

## Not verified

- The 500 response from `POST /external-connectors/changes` was caused by the pending migration. This is inferred from the Vercel runtime log line (`column "parameter_schema" of relation "external_connector_changes" does not exist`) and from the migration status. The route was not re-tested beyond the successful propose and approve calls.
- Whether any refund reached the retired connectors host before the revoke: not checked.

## Open items

See `docs/assurance/OPEN_ITEMS.md`, section 10 (OPS-1 to OPS-5).

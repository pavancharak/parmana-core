# Documentation update: domain-agnostic core, governance approval, and retired-policy archive

- **Date:** 2026-12-18
- **Trigger:** "document all" (owner request)
- **Commit:** `cbb66bf` (governance code and archive). This documentation commit follows it on the same branch.
- **Branch:** `claude/retired-policy-archive` (local, not pushed)

## Documents checked

| Document                                                    | Changed | Reason                                                                                                  |
| ----------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`                            | no      | No plan, phase or exit criterion changed. Policy changes need an owner decision, and none was recorded. |
| `docs/ASSURANCE_TESTING_STANDARD.md`                        | no      | No standard requirement or mapping changed.                                                             |
| `docs/ASSURANCE_RESULTS.md`                                 | yes     | Appended one dated entry for this session's runs and checks. Earlier entries not changed.               |
| `docs/ASSURANCE_DECISIONS.md`                               | no      | The retired-policy decision is a draft awaiting the owner. It is not recorded as decided.               |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`                        | no      | No phase or rule for readers changed.                                                                   |
| `CLAUDE.md`                                                 | no      | No rule changed.                                                                                        |
| `docs/assurance/OPEN_ITEMS.md`                              | yes     | Appended section 9 with the open items from this session. Existing rows unchanged.                      |
| `governance/README.md`                                      | yes     | Added the "Retired policies" section (archive, hash rule, live-and-archived rule).                      |
| `governance/decisions/2026-12-18-retired-policy-archive.md` | yes     | New draft decision record for the owner. Status: proposed.                                              |
| `governance/retired/refund-signed/1.0.0/RETIRED.md`         | yes     | New. Records the approval, pending change, hash and retirement reason.                                  |
| `testing/README.md`                                         | no      | The process map is unchanged.                                                                           |

Outside this repository (already changed and pushed, not re-read here): `parmana-connectors` commits `1c39da4` (generic claim, source and capability names) and `ce40dd2` (connector docs).

## Checks

- [x] Package and command names in the new text were checked against `package.json`: `policy-log:verify`, `policy-log:export` and `policy-log:check-db` exist.
- [x] The stored `refund-signed` content hashes to the approval record's `content_hash_after` (read from the database, and computed with the repository serializer and with `PolicyChangeCrypto.hashPolicyContent`). The archived file is the same content.
- [x] `npx prettier --check` passes on the changed governance and script files.
- [x] Earlier results entries were not rewritten.
- [ ] Workflow names in `.github/workflows/` were not re-checked in this pass. The CI smoke-key change is in commit `ddc4dda`.
- [ ] `docs/developer-portal` pages were not re-read. The grep found `PARMANA_DATABASE_CA` in 6 files and `POLICY_CHANGE_CHECKERS` in the deployment, environment-variable and maker-checker pages. Their wording was not checked against the current code in this pass.

## Not verified

- **Current docs still use the old names in about 95 files.** The grep is in "Open items" below. Renaming them is a separate change and needs an owner decision on the dated records.
- **Python SDK reference.** It was not regenerated (`pydoc_markdown` is not installed in the container).
- **Alignment fixture.** Its documentation depends on re-capturing it from a server running this code. Not done.

## Open items

1. The owner approves or changes `governance/decisions/2026-12-18-retired-policy-archive.md` and assigns its reference.
2. Export the `refund-signed` and `release-with-approval` records to the ledger, with `CI_DATABASE_URL` set on the archive branch, then verify.
3. Decide how to rename the old names in current documents (see the inventory below). Dated records under `docs/audit/`, `docs/internal/` and the changelog stay as they are.
4. Owner: confirm the untracked `infra/parmana-prod-signing/restore.tfplan` on the owner's checkout is not committed, and review it.

### Inventory of old names in current documents (outside audit, internal and changelog)

Count of files per folder that still contain one of: `paymentRefundable`, `managerApproved`, `payments:refund`, `payments:execute`, `paytm:refund`, `billing:issue-refund`, `inbound:refund`, `customer-refund`, `payment-refund`, `paymentId`, `refundId`, `refundAmount`, `refundable`.

| Folder                                                                                             | Files  |
| -------------------------------------------------------------------------------------------------- | ------ |
| `docs/portal`                                                                                      | 47     |
| `docs/developer-portal`                                                                            | 10     |
| `governance`                                                                                       | 7      |
| `examples`                                                                                         | 7      |
| `docs/guides`                                                                                      | 7      |
| `docs/assurance`                                                                                   | 7      |
| `packages`                                                                                         | 2      |
| `docs/site`                                                                                        | 2      |
| `docs/pitch`                                                                                       | 2      |
| `docs/MASTER_DOCUMENT.md`, `docs/ASSURANCE_RESULTS.md`, `docs/ASSURANCE_DECISIONS.md`, `README.md` | 1 each |

Regenerate with:

```bash
grep -rlE 'paymentRefundable|managerApproved|payments:refund|payments:execute|paytm:refund|billing:issue-refund|inbound:refund|customer-refund|payment-refund|paymentId|refundId|refundAmount|refundable' docs README.md governance schemas examples packages | grep -v -E 'docs/audit/|docs/internal/|CHANGELOG|/dist/'
```

## Addendum: rename in the developer portal sources (`docs/developer-portal`)

- **Scope:** identifiers only. Renamed: `payment-refund` and `customer-refund` to `release-with-approval`; `payment-refund-coverage.md` to `release-with-approval-coverage.md`; `vendor-payment` to `disbursement`; `paymentAmount`, `refundAmount` to `amount`; `paymentApproved` to `approved`; `paymentRefundable` to `eligible`; `managerApproved` to `signedApproval`; `refuse-not-refundable` to `refuse-not-eligible`; `payment.refundable` to `subject.eligible`; `payments:refund` to `billing:adjust`; `payments:execute` to `workflow:execute`. Plain-English "refund" and "refundable" were left alone where they describe the real payment question.
- **Sources:** 34 Markdown, script, example and build files under `docs/developer-portal`. No `.mdx` file changed.
- **Generated:** `npm run docs:portal` rebuilt `docs/portal` (44 pages). The rebuild also refreshed pages whose sources had changed earlier but whose HTML was stale (for example `CHANGELOG.html`). That is drift from before this change, not new content.
- **Deliberately not renamed:** `docs/developer-portal/COVERAGE.md` and `FINDINGS.md` (dated records), `CHANGELOG.md`, and one dated verification line in `api/endpoints.md`, which now says the check ran before the rename and was not re-run.
- **Checks:** Prettier passes on every changed source. `npm run docs:samples` ran with no runtime on port 3000 and `PARMANA_POLICY_DIR` unset. Results: 182 blocks, 37 pass, 55 context, 70 dependency, 8 syntax, 12 fail. The failures are in `.mdx` files this change did not touch. One policy failure names `disbursement` 2.1.0, which is absent from `policies/`. Baseline not measured.
- **Not verified:** the governed-quickstart examples were not executed against a server, and the TypeScript example files were not type-checked.

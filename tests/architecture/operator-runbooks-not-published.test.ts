import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Operator runbooks describe how production keys are rotated and how deployments
 * are run. They are kept in the private parmana-docs repository, not in this
 * public one. This suite fails when a runbook is added under docs/internal/runbooks/,
 * so the exposure cannot return quietly.
 *
 * The list below is the set of runbooks still in this repository. Remove a line
 * when its runbook moves out, in the same change. The list can only shrink: a new
 * runbook is a failing test, not a new entry.
 */
const root = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const RUNBOOK_DIR = path.join(root, "docs", "internal", "runbooks");

const STILL_PUBLIC = [
  "ALERTS.md",
  "APPROVAL-ISSUERS.md",
  "APPROVAL-REFUSAL-LISTER.md",
  "AWS-ARCHITECTURE-AND-USAGE.md",
  "AWS-COST-OPTIMISATION.md",
  "AWS-SSO-ACCESS.md",
  "AWS-USAGE-MAP.md",
  "BYPASS-PROBE.md",
  "CALLER-KEY-REVOCATION.md",
  "CREDENTIAL-EXPIRY.md",
  "CRM-READ-ENABLEMENT.md",
  "CUMULATIVE-CAPS-MIGRATION.md",
  "DATABASE-CA-ROTATION.md",
  "DECISION-REGISTER-CHECK.md",
  "DEPENDABOT-ALERTS.md",
  "DOCTOR-OPEN-ITEMS.md",
  "DOCTOR-PLAN.md",
  "DOCTOR.md",
  "ENV-FILE.md",
  "ENV-VARIABLE-REFERENCE.md",
  "G-126-connector-base-url-check.md",
  "G-129-direct-callers-status.md",
  "GENERATED-FILE-CONFLICTS.md",
  "INBOUND-PILOT-GRANTS-INDEX.md",
  "INBOUND-PILOT-GRANTS.md",
  "INCIDENT-EXPORT.md",
  "INTEGRATION-TESTS.md",
  "KEY-DELIVERY.md",
  "KEY-ROTATION.md",
  "KILL-SWITCH-OPERATIONS.md",
  "KILL-SWITCH-OPERATOR-GUIDE.md",
  "LOCAL-DEVELOPMENT.md",
  "NO-NETWORK-TEST.md",
  "NODE-VERSION.md",
  "NPM-AUDIT-RECORD.md",
  "OPENSSF-AND-ADVISORY-RECORD.md",
  "POLICY-CHANGE-APPROVAL.md",
  "POLICY-V2-ENABLEMENT.md",
  "PRODUCTION-DEPLOY-AND-ROLLBACK.md",
  "PRODUCTION-ENVIRONMENT.md",
  "PRODUCTION-MIGRATIONS.md",
  "PRODUCTION-REBUILD-RESUME.md",
  "PRODUCTION-TROUBLESHOOTING.md",
  "README.md",
  "RELEASE-ALL-PACKAGES.md",
  "RELEASE-LESSONS.md",
  "SCHEMA-V3-ROLLOUT.md",
  "SECRETS-MANAGER-KEYS.md",
  "SIGNING-COMMITS.md",
  "TEST-ACCOUNT-SECRET-CHECK.md",
  "TROUBLESHOOTING-GUIDE.md",
  "VALIDATION-RECORD-2026-11.md",
  "customer-refund-1.3.0-approval.md",
];

describe("operator runbooks are not added to the public repository", () => {
  const present = existsSync(RUNBOOK_DIR)
    ? readdirSync(RUNBOOK_DIR, { recursive: true, withFileTypes: false })
        .map(String)
        .sort()
    : [];

  it("every runbook in the folder is on the still-public list", () => {
    const unexpected = present.filter((f) => !STILL_PUBLIC.includes(f));
    expect(
      unexpected,
      "new operator runbook: add it to parmana-docs, not here",
    ).toEqual([]);
  });

  it("every listed runbook still exists, so the list shrinks as runbooks move", () => {
    const missing = STILL_PUBLIC.filter((f) => !present.includes(f));
    expect(missing, "remove these from STILL_PUBLIC: they have moved").toEqual(
      [],
    );
  });
});

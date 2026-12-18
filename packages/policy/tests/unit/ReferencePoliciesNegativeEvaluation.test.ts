import { describe, expect, it } from "vitest";

import { readFileSync } from "node:fs";
import path from "node:path";

import { PolicyEngine } from "../../src/PolicyEngine.js";

import type { Policy } from "../../src/types/Policy.js";
import type { PolicySignals } from "../../src/types/PolicySignals.js";

import { PolicyOutcome } from "../../src/types/PolicyOutcome.js";

describe("Reference Policy Negative Evaluation", () => {
  const engine = new PolicyEngine();

  interface TestCase {
    name: string;
    file: string;
    signals: PolicySignals;
  }

  const cases: TestCase[] = [
    {
      name: "access-control",
      file: "../refused/access-control/1.0.0/policy.json",
      signals: {
        userAuthenticated: false,
        userAuthorized: false,
        mfaVerified: false,
        deviceTrusted: false,
        sessionRiskScore: 90,
      },
    },
    {
      name: "release-with-approval",
      file: "../refused/release-with-approval/1.0.0/policy.json",
      signals: {
        eligible: false,
        managerApproved: false,
        fraudCheckPassed: false,
        amount: 50000,
      },
    },
    {
      name: "release-with-approval 1.1.0",
      file: "../refused/release-with-approval/1.1.0/policy.json",
      signals: {
        eligible: true,
        managerApproved: false,
        fraudCheckPassed: true,
        amount: 50000,
      },
    },
    {
      name: "database-change",
      file: "../refused/database-change/3.0.0/policy.json",
      signals: {
        changeApproved: false,
        migrationValidated: false,
        backupAvailable: false,
        maintenanceWindow: false,
        riskScore: 90,
      },
    },
    {
      name: "llm-tool-call",
      file: "../refused/llm-tool-call/1.0.0/policy.json",
      signals: {
        toolAllowed: false,
        resourceAuthorized: false,
        humanApproval: false,
        executionEnvironment: "development",
        riskScore: 90,
      },
    },
    {
      name: "production-deployment",
      file: "../refused/production-deployment/1.0.0/policy.json",
      signals: {
        deploymentApproved: false,
        changeVerified: false,
        rollbackReady: false,
        maintenanceWindow: false,
        riskScore: 90,
      },
    },
    {
      name: "rag-document-access",
      file: "../refused/rag-document-access/1.0.0/policy.json",
      signals: {
        requesterAuthenticated: false,
        requesterAuthorized: false,
        documentAccessible: false,
        classificationPermitted: false,
        riskScore: 90,
      },
    },
    {
      name: "payment-limit",
      file: "payment-limit/1.0.0/policy.json",
      signals: {
        vendorVerified: false,
        invoiceVerified: false,
        approved: false,
        sufficientFunds: false,
        amount: 0,
        riskScore: 90,
      },
    },
  ];

  for (const testCase of cases) {
    it(`${testCase.name} rejects invalid signals`, () => {
      const policy = JSON.parse(
        readFileSync(
          path.resolve(
            import.meta.dirname,
            "../../../../fixtures/policies",
            testCase.file,
          ),
          "utf8",
        ),
      ) as Policy;

      const decision = engine.evaluate(policy, testCase.signals);

      expect(decision.outcome).toBe(PolicyOutcome.REJECT);

      expect(decision.reason.length).toBeGreaterThan(0);

      expect(decision.matchedRuleId).not.toBe("none");

      expect(decision.evaluatedRules).toBeGreaterThan(0);
    });
  }
});

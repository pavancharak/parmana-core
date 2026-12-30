import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PolicyGovernanceExecutionVerifier } from "../../../src/governance/PolicyGovernanceExecutionVerifier.js";
import { createPolicyExecutionVerifier } from "../../../src/bootstrap/createPolicyExecutionVerifier.js";
import { seedPolicyGovernanceApprovals } from "../../../../../test-support/policy-governance.js";

const ENFORCE_KEY = "POLICY_EXECUTION_VERIFICATION_ENFORCED";

describe("createPolicyExecutionVerifier", () => {
  const originalEnforce = process.env[ENFORCE_KEY];
  const originalNodeEnv = process.env.NODE_ENV;
  const originalKeysFile = process.env.PARMANA_POLICY_APPROVAL_KEYS_FILE;

  // These cases are production behaviour. The suite points the override at its own key;
  // production refuses that override, so clear it for each case.
  beforeEach(() => {
    delete process.env.PARMANA_POLICY_APPROVAL_KEYS_FILE;
  });

  afterEach(() => {
    if (originalKeysFile === undefined) {
      delete process.env.PARMANA_POLICY_APPROVAL_KEYS_FILE;
    } else {
      process.env.PARMANA_POLICY_APPROVAL_KEYS_FILE = originalKeysFile;
    }
    if (originalEnforce === undefined) {
      delete process.env[ENFORCE_KEY];
    } else {
      process.env[ENFORCE_KEY] = originalEnforce;
    }

    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it("is enforced by default in production", () => {
    process.env.NODE_ENV = "production";
    delete process.env[ENFORCE_KEY];

    expect(createPolicyExecutionVerifier()).toBeInstanceOf(
      PolicyGovernanceExecutionVerifier,
    );
  });

  it("cannot be switched off in production by the env var", () => {
    process.env.NODE_ENV = "production";

    for (const value of ["false", "0", "", "no", "TRUE"]) {
      process.env[ENFORCE_KEY] = value;

      expect(createPolicyExecutionVerifier()).toBeInstanceOf(
        PolicyGovernanceExecutionVerifier,
      );
    }
  });

  it("is enforced when NODE_ENV is unset or unrecognized (fail closed)", () => {
    delete process.env.NODE_ENV;
    expect(createPolicyExecutionVerifier()).toBeInstanceOf(
      PolicyGovernanceExecutionVerifier,
    );

    process.env.NODE_ENV = "staging";
    expect(createPolicyExecutionVerifier()).toBeInstanceOf(
      PolicyGovernanceExecutionVerifier,
    );
  });

  it("is enforced in test and development too (D19: no environment relaxation)", () => {
    for (const env of ["test", "development"]) {
      process.env.NODE_ENV = env;
      delete process.env[ENFORCE_KEY];
      expect(createPolicyExecutionVerifier()).toBeInstanceOf(
        PolicyGovernanceExecutionVerifier,
      );

      process.env[ENFORCE_KEY] = "false";
      expect(createPolicyExecutionVerifier()).toBeInstanceOf(
        PolicyGovernanceExecutionVerifier,
      );
    }
  });
});

beforeAll(async () => {
  await seedPolicyGovernanceApprovals();
});

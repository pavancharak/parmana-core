import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  DEFAULT_ACTION_TTL_SECONDS,
  parseApproveActionArguments,
  readPolicyValidityCap,
} from "../approve-action.js";

const dirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "parmana-approve-action-"));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function policyFile(
  approvalSignals: Record<string, Record<string, unknown>>,
): string {
  const path = join(tempDir(), "policy.json");
  writeFileSync(path, JSON.stringify({ approvalSignals }));
  return path;
}

function base(capability: string): string[] {
  return [
    "--private-key-file",
    "approver.private.pem",
    "--approver-id",
    "manager-priya",
    "--key-id",
    "manager-priya-key-1",
    "--capability",
    capability,
    "--resource-id",
    "ORD-1042",
    "--request-file",
    "request.json",
  ];
}

describe("approval command for any policy", () => {
  it("approves any capability, not only refunds", () => {
    const parsed = parseApproveActionArguments(base("erp:record-update"));

    expect(parsed.capability).toBe("erp:record-update");
    expect(parsed.ttlSeconds).toBe(DEFAULT_ACTION_TTL_SECONDS);
  });

  it("requires the amount to be typed again when one is given", () => {
    expect(() =>
      parseApproveActionArguments([
        ...base("erp:invoice-pay"),
        "--max-amount",
        "500",
      ]),
    ).toThrow(/--confirm-amount/);
  });

  it("refuses a confirmed amount that differs", () => {
    expect(() =>
      parseApproveActionArguments([
        ...base("erp:invoice-pay"),
        "--max-amount",
        "500",
        "--confirm-amount",
        "50",
      ]),
    ).toThrow(/does not match/);
  });

  it("uses the policy's cap when it is shorter than the default", () => {
    const file = policyFile({
      managerApproved: {
        resourceId: "parameters.orderId",
        maxValiditySeconds: 600,
      },
    });

    const parsed = parseApproveActionArguments([
      ...base("erp:invoice-pay"),
      "--policy-file",
      file,
      "--signal",
      "managerApproved",
    ]);

    expect(parsed.ttlSeconds).toBe(600);
  });

  it("keeps the default when the policy's cap is longer", () => {
    const file = policyFile({
      managerApproved: {
        resourceId: "parameters.orderId",
        maxValiditySeconds: 3600,
      },
    });

    const parsed = parseApproveActionArguments([
      ...base("erp:invoice-pay"),
      "--policy-file",
      file,
      "--signal",
      "managerApproved",
    ]);

    expect(parsed.ttlSeconds).toBe(DEFAULT_ACTION_TTL_SECONDS);
  });

  it("refuses a requested validity longer than the policy allows", () => {
    const file = policyFile({
      managerApproved: {
        resourceId: "parameters.orderId",
        maxValiditySeconds: 600,
      },
    });

    expect(() =>
      parseApproveActionArguments([
        ...base("erp:invoice-pay"),
        "--policy-file",
        file,
        "--signal",
        "managerApproved",
        "--ttl-seconds",
        "3600",
      ]),
    ).toThrow(/longer than this policy allows/);
  });

  it("refuses --policy-file without --signal, and an unknown signal", () => {
    const file = policyFile({
      managerApproved: { resourceId: "parameters.orderId" },
    });

    expect(() =>
      parseApproveActionArguments([
        ...base("erp:invoice-pay"),
        "--policy-file",
        file,
      ]),
    ).toThrow(/must be given together/);

    expect(() =>
      parseApproveActionArguments([
        ...base("erp:invoice-pay"),
        "--policy-file",
        file,
        "--signal",
        "vendorApproved",
      ]),
    ).toThrow(/declares no approval signal/);
  });

  it("reads no cap when the policy declares none", () => {
    const file = policyFile({
      managerApproved: { resourceId: "parameters.orderId" },
    });

    expect(readPolicyValidityCap(file, "managerApproved")).toBeUndefined();
  });
});

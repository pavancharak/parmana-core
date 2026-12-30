import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { PINNED_POLICY_APPROVAL_KEYS } from "../../src/pinnedPolicyApprovalKeys.js";
import { resolvePolicyApprovalKeys } from "../../src/policyApprovalKeysForRuntime.js";

const dir = mkdtempSync(join(tmpdir(), "policy-keys-override-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const ed25519Pem = generateKeyPairSync("ed25519")
  .publicKey.export({
    type: "spki",
    format: "pem",
  })
  .toString();

function registryFile(name: string, body: unknown): string {
  const path = join(dir, name);
  writeFileSync(path, typeof body === "string" ? body : JSON.stringify(body));
  return path;
}

describe("resolvePolicyApprovalKeys", () => {
  it("returns the reviewed registry when the override is unset", () => {
    expect(resolvePolicyApprovalKeys({ NODE_ENV: "production" })).toBe(
      PINNED_POLICY_APPROVAL_KEYS,
    );
  });

  it("refuses the override in production, even with a valid file", () => {
    const file = registryFile("valid.json", { k: [ed25519Pem] });
    expect(() =>
      resolvePolicyApprovalKeys({
        NODE_ENV: "production",
        PARMANA_POLICY_APPROVAL_KEYS_FILE: file,
      }),
    ).toThrow(/honoured only when NODE_ENV=test/);
  });

  it("refuses the override when NODE_ENV is unset", () => {
    const file = registryFile("valid-unset.json", { k: [ed25519Pem] });
    expect(() =>
      resolvePolicyApprovalKeys({ PARMANA_POLICY_APPROVAL_KEYS_FILE: file }),
    ).toThrow(/honoured only when NODE_ENV=test/);
  });

  it("names the file problem without echoing its contents when the file is unreadable", () => {
    const missing = join(dir, "does-not-exist.json");
    expect(() =>
      resolvePolicyApprovalKeys({
        NODE_ENV: "test",
        PARMANA_POLICY_APPROVAL_KEYS_FILE: missing,
      }),
    ).toThrow(/does not name a readable JSON file/);
  });

  it("rejects a file that is not a JSON object", () => {
    const file = registryFile("array.json", [ed25519Pem]);
    expect(() =>
      resolvePolicyApprovalKeys({
        NODE_ENV: "test",
        PARMANA_POLICY_APPROVAL_KEYS_FILE: file,
      }),
    ).toThrow(/must hold a JSON object/);
  });

  it("rejects a key that is not Ed25519, without echoing the key", () => {
    const rsaPem = generateKeyPairSync("rsa", { modulusLength: 2048 })
      .publicKey.export({
        type: "spki",
        format: "pem",
      })
      .toString();
    const file = registryFile("rsa.json", { k: [rsaPem] });
    expect(() =>
      resolvePolicyApprovalKeys({
        NODE_ENV: "test",
        PARMANA_POLICY_APPROVAL_KEYS_FILE: file,
      }),
    ).toThrow(/is not an Ed25519 key/);
  });

  it("rejects a key id with more than one key", () => {
    const file = registryFile("two.json", { k: [ed25519Pem, ed25519Pem] });
    expect(() =>
      resolvePolicyApprovalKeys({
        NODE_ENV: "test",
        PARMANA_POLICY_APPROVAL_KEYS_FILE: file,
      }),
    ).toThrow(/exactly one PEM public key/);
  });

  it("returns the file's keys when NODE_ENV is test", () => {
    const file = registryFile("ok.json", { "alias/test": [ed25519Pem] });
    expect(
      resolvePolicyApprovalKeys({
        NODE_ENV: "test",
        PARMANA_POLICY_APPROVAL_KEYS_FILE: file,
      }),
    ).toEqual({ "alias/test": ed25519Pem });
  });
});

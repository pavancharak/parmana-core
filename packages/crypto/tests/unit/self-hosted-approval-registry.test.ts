import { spawnSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, describe, expect, it } from "vitest";

import { PINNED_POLICY_APPROVAL_KEYS } from "../../src/pinnedPolicyApprovalKeys.js";
import { resolvePolicyApprovalKeys } from "../../src/policyApprovalKeysForRuntime.js";

const repoRoot = new URL("../../../../", import.meta.url);
const dir = mkdtempSync(join(tmpdir(), "self-hosted-registry-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const ed25519Pem = generateKeyPairSync("ed25519")
  .publicKey.export({
    type: "spki",
    format: "pem",
  })
  .toString();

function registryFile(name: string): string {
  const path = join(dir, name);
  writeFileSync(path, JSON.stringify({ default: [ed25519Pem] }));
  return path;
}

describe("self-hosted approval registry", () => {
  it("honours the registry file in self-hosted production mode", () => {
    expect(
      resolvePolicyApprovalKeys({
        NODE_ENV: "production",
        PARMANA_DEPLOYMENT_MODE: "self-hosted",
        PARMANA_POLICY_APPROVAL_KEYS_FILE: registryFile("self-hosted.json"),
      }),
    ).toEqual({ default: ed25519Pem });
  });

  it("refuses the registry file in production when the mode is not self-hosted", () => {
    for (const mode of [undefined, "", "hosted", "Self-Hosted"]) {
      expect(() =>
        resolvePolicyApprovalKeys({
          NODE_ENV: "production",
          ...(mode === undefined ? {} : { PARMANA_DEPLOYMENT_MODE: mode }),
          PARMANA_POLICY_APPROVAL_KEYS_FILE: registryFile(
            `mode-${mode ?? "none"}.json`,
          ),
        }),
      ).toThrow(
        /honoured only with NODE_ENV=test or PARMANA_DEPLOYMENT_MODE=self-hosted/,
      );
    }
  });

  it("uses the reviewed registry in self-hosted mode when no file is set", () => {
    expect(
      resolvePolicyApprovalKeys({
        NODE_ENV: "production",
        PARMANA_DEPLOYMENT_MODE: "self-hosted",
      }),
    ).toBe(PINNED_POLICY_APPROVAL_KEYS);
  });

  it("writes a registry from the approval key, and keeps it on a second start", () => {
    const root = join(dir, "parmana-local");
    const run = () =>
      spawnSync(
        process.execPath,
        [fileURLToPath(new URL("docker/local/setup.mjs", repoRoot))],
        {
          env: { ...process.env, PARMANA_LOCAL_DIR: root },
          encoding: "utf8",
        },
      );

    const first = run();
    expect(first.status, first.stderr).toBe(0);

    const registry = JSON.parse(
      readFileSync(join(root, "policy-approval-keys.json"), "utf8"),
    ) as Record<string, string[]>;
    const approvalKey = readFileSync(
      join(root, "keys", "default.public.pem"),
      "utf8",
    );
    expect(registry).toEqual({ default: [approvalKey] });

    const second = run();
    expect(second.status, second.stderr).toBe(0);
    expect(second.stdout).toContain("already matches, kept");
  });
});

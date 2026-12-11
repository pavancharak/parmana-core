import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { generateKeyPairSync } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";

import { AuthorityType } from "@parmana/shared";

import { createApplication } from "../../src/application.js";
import { createApp } from "../../src/app.js";
import { InMemoryCallerAuditSink } from "../../src/auth/InMemoryCallerAuditSink.js";
import { hashApiKey } from "../../src/auth/hashApiKey.js";
import { StaticKeyAuthenticator } from "../../src/auth/StaticKeyAuthenticator.js";
import {
  KillSwitchService,
  MemoryKillSwitchProbeLog,
  MemoryKillSwitchStore,
} from "../../src/killSwitch/KillSwitchService.js";

import { createInspectableExecutionSystem } from "../bootstrap/createInspectableExecutionSystem.js";
import { createTrustedFacts } from "../helpers/trusted-facts.js";

/**
 * The v2 decision and review routes can approve, so they are behind the kill switch (ADR-0017).
 * While the switch is tripped, a v2 decision is refused with KILL_SWITCH_ACTIVE.
 */

const OPERATOR_KEY = "v2-kill-switch-operator-raw-key-for-tests-only";
const AGENT_KEY = "v2-kill-switch-agent-raw-key-for-tests-only";

async function buildApp() {
  const trustedFacts = createTrustedFacts();
  const { executionSystem } = await createInspectableExecutionSystem();
  const application = createApplication(
    executionSystem,
    undefined,
    undefined,
    undefined,
    trustedFacts.registry,
  );
  const killSwitch = new KillSwitchService(new MemoryKillSwitchStore(), {
    resetNeedsSecondOperator: false,
    probes: new MemoryKillSwitchProbeLog(),
  });
  const authenticator = new StaticKeyAuthenticator([
    {
      callerId: "operator-a",
      keyHash: hashApiKey(OPERATOR_KEY),
      credentialHolderType: AuthorityType.USER,
      allowedCapabilities: ["kill-switch:trip", "kill-switch:reset"],
    },
    {
      callerId: "agent-1",
      keyHash: hashApiKey(AGENT_KEY),
      credentialHolderType: AuthorityType.SERVICE,
      allowedCapabilities: ["test:fixture-execute"],
    },
  ]);
  // A stand-in service: if the guard lets a request through, the router calls decide.
  const decisions = {
    decide: async () => ({ outcome: "APPROVE" }),
  };
  const app = createApp(application, {
    callerAuth: { authenticator, auditSink: new InMemoryCallerAuditSink() },
    killSwitch,
    policyV2Decisions: decisions as never,
  });
  return { app };
}

let keyDir: string;
let previousKeyDir: string | undefined;

beforeAll(() => {
  keyDir = mkdtempSync(join(tmpdir(), "parmana-v2-kill-switch-keys-"));
  const pair = generateKeyPairSync("ed25519");
  writeFileSync(
    join(keyDir, "default.private.pem"),
    pair.privateKey.export({ format: "pem", type: "pkcs8" }),
  );
  writeFileSync(
    join(keyDir, "default.public.pem"),
    pair.publicKey.export({ format: "pem", type: "spki" }),
  );
  const gateway = generateKeyPairSync("ed25519");
  writeFileSync(
    join(keyDir, "gateway.private.pem"),
    gateway.privateKey.export({ format: "pem", type: "pkcs8" }),
  );
  writeFileSync(
    join(keyDir, "gateway.public.pem"),
    gateway.publicKey.export({ format: "pem", type: "spki" }),
  );
  previousKeyDir = process.env.PARMANA_KEY_DIR;
  process.env.PARMANA_KEY_DIR = keyDir;
});

afterAll(() => {
  if (previousKeyDir === undefined) delete process.env.PARMANA_KEY_DIR;
  else process.env.PARMANA_KEY_DIR = previousKeyDir;
  rmSync(keyDir, { recursive: true, force: true });
});

describe("v2 decisions behind the kill switch (ADR-0017)", () => {
  it("refuses a v2 decision with KILL_SWITCH_ACTIVE while the switch is tripped", async () => {
    const { app } = await buildApp();
    const tripped = await request(app)
      .post("/kill-switch/trip")
      .set("Authorization", `Bearer ${OPERATOR_KEY}`)
      .send({ reason: "suspicious refunds" });
    expect(tripped.status).toBe(200);

    const refused = await request(app)
      .post("/v2/decisions")
      .set("Authorization", `Bearer ${AGENT_KEY}`)
      .send({});
    expect(refused.status).toBe(503);
    expect(refused.body.error).toBe("KILL_SWITCH_ACTIVE");
  });

  it("does not refuse a v2 decision on the kill switch when the switch is not tripped", async () => {
    const { app } = await buildApp();
    const response = await request(app)
      .post("/v2/decisions")
      .set("Authorization", `Bearer ${AGENT_KEY}`)
      .send({});
    expect(response.body?.error).not.toBe("KILL_SWITCH_ACTIVE");
  });
});

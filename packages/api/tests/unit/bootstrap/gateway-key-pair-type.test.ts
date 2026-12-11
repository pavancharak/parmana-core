import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateKeyPairSync } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createGatewayKeyPair } from "../../../src/bootstrap/createGatewayKeyPair.js";

let dir: string;
let previous: { keyDir?: string; keyId?: string };

function writePair(keyId: string, type: "ed25519" | "rsa") {
  const pair =
    type === "ed25519"
      ? generateKeyPairSync("ed25519")
      : generateKeyPairSync("rsa", { modulusLength: 2048 });
  writeFileSync(
    join(dir, `${keyId}.private.pem`),
    pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
  );
  writeFileSync(
    join(dir, `${keyId}.public.pem`),
    pair.publicKey.export({ type: "spki", format: "pem" }).toString(),
  );
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "gateway-key-"));
  previous = {
    keyDir: process.env.PARMANA_KEY_DIR,
    keyId: process.env.PARMANA_GATEWAY_KEY_ID,
  };
  process.env.PARMANA_KEY_DIR = dir;
  process.env.PARMANA_GATEWAY_KEY_ID = "gateway";
});

afterEach(() => {
  if (previous.keyDir === undefined) delete process.env.PARMANA_KEY_DIR;
  else process.env.PARMANA_KEY_DIR = previous.keyDir;
  if (previous.keyId === undefined) delete process.env.PARMANA_GATEWAY_KEY_ID;
  else process.env.PARMANA_GATEWAY_KEY_ID = previous.keyId;
  rmSync(dir, { recursive: true, force: true });
});

describe("createGatewayKeyPair key type", () => {
  it("loads an Ed25519 gateway key", () => {
    writePair("gateway", "ed25519");
    const pair = createGatewayKeyPair();
    expect(pair.privateKey.asymmetricKeyType).toBe("ed25519");
  });

  it("refuses a gateway key that is not Ed25519", () => {
    writePair("gateway", "rsa");
    expect(() => createGatewayKeyPair()).toThrow(/not Ed25519/);
  });
});

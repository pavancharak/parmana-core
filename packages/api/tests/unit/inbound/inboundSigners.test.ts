import { generateKeyPairSync, sign, verify } from "node:crypto";

import { describe, expect, it } from "vitest";

import { inboundSignersFromKeys } from "../../../src/inbound/inboundSigners.js";

const ed25519 = generateKeyPairSync("ed25519");
const mlDsa65 = generateKeyPairSync("ml-dsa-65");
const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });

const MESSAGE = Buffer.from("canonical inbound decision bytes");

describe("inboundSignersFromKeys", () => {
  it("signs with Ed25519 exactly as Node does, so existing signatures are unchanged", async () => {
    const signers = inboundSignersFromKeys(
      ed25519.privateKey,
      mlDsa65.privateKey,
    );
    const signature = await signers.sign(MESSAGE);
    expect(signature).toBe(
      sign(null, MESSAGE, ed25519.privateKey).toString("base64"),
    );
    expect(
      verify(
        null,
        MESSAGE,
        ed25519.publicKey,
        Buffer.from(signature, "base64"),
      ),
    ).toBe(true);
  });

  it("signs with ML-DSA-65 on the secondary path, and the signature verifies", async () => {
    const signers = inboundSignersFromKeys(
      ed25519.privateKey,
      mlDsa65.privateKey,
    );
    const signature = await signers.signSecondary(MESSAGE);
    expect(
      verify(
        null,
        MESSAGE,
        mlDsa65.publicKey,
        Buffer.from(signature, "base64"),
      ),
    ).toBe(true);
  });

  it("refuses a primary key that is not Ed25519", () => {
    expect(() =>
      inboundSignersFromKeys(rsa.privateKey, mlDsa65.privateKey),
    ).toThrow(/not Ed25519/);
  });

  it("refuses a secondary key that is not ML-DSA-65", () => {
    expect(() =>
      inboundSignersFromKeys(ed25519.privateKey, ed25519.privateKey),
    ).toThrow(/not ML-DSA-65/);
  });
});

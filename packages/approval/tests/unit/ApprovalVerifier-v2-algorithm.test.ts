import { generateKeyPairSync, type KeyObject } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  CanonicalSerializer,
  CryptoBootstrap,
  approvalRequestDigest,
  signatureProviderFor,
} from "@parmana/crypto";
import { MemoryNonceStore } from "@parmana/envelope-verifier";
import type { ApprovalPayload, SignedApproval } from "@parmana/shared";

import { ApprovalVerifier } from "../../src/ApprovalVerifier.js";
import { StaticApprovalIssuerRegistry } from "../../src/ApprovalIssuerRegistry.js";

/**
 * Version 2 approvals are verified under the algorithm the signature names,
 * and the key must be registered for that algorithm. The server's configured
 * provider does not decide. This is the rule version 3 already follows.
 *
 * The verifier here is configured with the default (Ed25519) provider, so an
 * ML-DSA-65 approval verifies only because the check dispatches on the
 * algorithm.
 */
const crypto = CryptoBootstrap.create();
const facts = { action: "erp:invoice-pay" };
const digest = await approvalRequestDigest(crypto, facts);

function payload(): ApprovalPayload {
  const now = new Date("2026-12-19T09:00:00.000Z");
  return {
    version: 2,
    approvalId: "approval-v2-algorithm",
    requestDigest: digest,
    issuer: { approverId: "manager-priya", keyId: "manager-priya-key-1" },
    issuedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
    capability: "erp:invoice-pay",
    resourceId: "ORD-1042",
    scope: { field: "value", comparator: "lte", value: 75000 },
    nonce: "nonce-v2-algorithm",
  } as unknown as ApprovalPayload;
}

async function signedWith(
  algorithm: "ed25519" | "ml-dsa-65",
  privateKey: KeyObject,
): Promise<SignedApproval> {
  const provider = signatureProviderFor(algorithm);
  if (provider === undefined) throw new Error(`no provider for ${algorithm}`);
  const bytes = new CanonicalSerializer().serialize(payload());
  const value = await provider.sign(bytes, privateKey);
  return {
    payload: payload(),
    signature: {
      algorithm,
      keyId: "manager-priya-key-1",
      value,
      signedAt: new Date("2026-12-19T09:00:00.000Z"),
    },
  } as unknown as SignedApproval;
}

const request = {
  action: "erp:invoice-pay",
  requestFacts: facts,
  resourceId: "ORD-1042",
  requestedValue: 50000,
} as never;

function verifierFor(
  publicKey: KeyObject,
  registeredAs: string,
): ApprovalVerifier {
  return new ApprovalVerifier({
    crypto,
    issuerRegistry: new StaticApprovalIssuerRegistry([
      {
        approverId: "manager-priya",
        keyId: "manager-priya-key-1",
        publicKey,
        revoked: false,
        capabilities: ["erp:invoice-pay"],
        algorithm: registeredAs,
      },
    ]),
    nonceStore: new MemoryNonceStore(),
  });
}

const now = new Date("2026-12-19T09:01:00.000Z");

describe("version 2 approvals: verified under the algorithm the signature names", () => {
  it("verifies an ML-DSA-65 approval on a server configured for Ed25519", async () => {
    const pair = generateKeyPairSync("ml-dsa-65");
    const approval = await signedWith("ml-dsa-65", pair.privateKey);
    const result = await verifierFor(pair.publicKey, "ml-dsa-65").verify(
      approval,
      request,
      now,
    );
    expect(result.valid).toBe(true);
  });

  it("verifies an Ed25519 approval, as before", async () => {
    const pair = generateKeyPairSync("ed25519");
    const approval = await signedWith("ed25519", pair.privateKey);
    const result = await verifierFor(pair.publicKey, "ed25519").verify(
      approval,
      request,
      now,
    );
    expect(result.valid).toBe(true);
  });

  it("refuses an ML-DSA-65 signature presented under a key registered as Ed25519", async () => {
    const pair = generateKeyPairSync("ml-dsa-65");
    const approval = await signedWith("ml-dsa-65", pair.privateKey);
    const result = await verifierFor(pair.publicKey, "ed25519").verify(
      approval,
      request,
      now,
    );
    expect(result.valid).toBe(false);
  });

  it("refuses a tampered ML-DSA-65 payload", async () => {
    const pair = generateKeyPairSync("ml-dsa-65");
    const approval = await signedWith("ml-dsa-65", pair.privateKey);
    const tampered = {
      ...approval,
      payload: { ...approval.payload, resourceId: "ORD-9999" },
    } as SignedApproval;
    const result = await verifierFor(pair.publicKey, "ml-dsa-65").verify(
      tampered,
      { ...request, resourceId: "ORD-9999" } as never,
      now,
    );
    expect(result.valid).toBe(false);
  });
});

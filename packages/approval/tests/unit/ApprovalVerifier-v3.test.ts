import { generateKeyPairSync, sign as signBytes } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  ApprovalArtifactSigner,
  CryptoBootstrap,
  KEY_VALIDITY_FILE,
  KEY_VALIDITY_SIGNATURE_SUFFIX,
  KeyValidityStore,
  Dilithium3SignatureProvider,
  Ed25519SignatureProvider,
  isMlDsa65Supported,
  ML_DSA_65_SKIP_REASON,
  approvalRequestDigest,
} from "@parmana/crypto";
import { MemoryNonceStore } from "@parmana/envelope-verifier";
import type { SignedApprovalV3 } from "@parmana/shared";

import { ApprovalVerifier } from "../../src/ApprovalVerifier.js";
import { StaticApprovalIssuerRegistry } from "../../src/ApprovalIssuerRegistry.js";

/**
 * D29 step 4: the version-3 approval envelope. Each signature entry is
 * verified under its own key, and must name the algorithm that key is
 * registered for.
 */

const crypto = CryptoBootstrap.create();
const FACTS = { action: "hubspot:deal-update" };

const input = {
  requestFacts: FACTS,
  approverId: "manager-jane",
  keyId: "manager-jane-ed",
  capability: "hubspot:deal-update",
  resourceId: "9005",
  scope: { field: "amountDeltaAbs", comparator: "lte" as const, value: 50_000 },
  ttlSeconds: 3600,
};

const request = {
  action: "hubspot:deal-update",
  requestFacts: FACTS,
  resourceId: "9005",
  requestedValue: 40_000,
};

function ed() {
  return generateKeyPairSync("ed25519");
}

function issuer(
  keyId: string,
  publicKey: ReturnType<typeof ed>["publicKey"],
  algorithm: string,
  overrides: { revoked?: boolean; capabilities?: string[] } = {},
) {
  return {
    approverId: "manager-jane",
    keyId,
    publicKey,
    revoked: overrides.revoked ?? false,
    capabilities: overrides.capabilities ?? ["hubspot:deal-update"],
    algorithm,
  };
}

async function signEd(privateKey: ReturnType<typeof ed>["privateKey"]) {
  return new ApprovalArtifactSigner({
    newId: () => `id-${Math.random()}`,
  }).sign(input, privateKey);
}

describe("ApprovalVerifier, version-3 envelopes (D29 step 4)", () => {
  it("verifies a single Ed25519 entry from a registered, unrevoked key", async () => {
    const { privateKey, publicKey } = ed();
    const approval = await signEd(privateKey);
    const verifier = new ApprovalVerifier({
      crypto,
      issuerRegistry: new StaticApprovalIssuerRegistry([
        issuer("manager-jane-ed", publicKey, "ed25519"),
      ]),
      nonceStore: new MemoryNonceStore(),
    });

    const result = await verifier.verify(approval, request);

    expect(result.valid).toBe(true);
    expect(result.checks).toMatchObject({
      versionSupported: true,
      issuerKnown: true,
      signatureVerified: true,
      notRevoked: true,
      capabilityGranted: true,
      keyWindowsValid: true,
      nonceUnseen: true,
    });
  });

  it("refuses an entry whose key is registered for a different algorithm (downgrade)", async () => {
    const { privateKey, publicKey } = ed();
    const approval = await signEd(privateKey);
    const verifier = new ApprovalVerifier({
      crypto,
      issuerRegistry: new StaticApprovalIssuerRegistry([
        // Registered as ml-dsa-65, presented as ed25519.
        issuer("manager-jane-ed", publicKey, "ml-dsa-65"),
      ]),
      nonceStore: new MemoryNonceStore(),
    });

    const result = await verifier.verify(approval, request);

    expect(result.valid).toBe(false);
    expect(result.checks.signatureVerified).toBe(false);
  });

  it("refuses a payload changed after signing", async () => {
    const { privateKey, publicKey } = ed();
    const approval = await signEd(privateKey);
    const tampered: SignedApprovalV3 = {
      ...approval,
      payload: { ...approval.payload, resourceId: "9999" },
    };
    const verifier = new ApprovalVerifier({
      crypto,
      issuerRegistry: new StaticApprovalIssuerRegistry([
        issuer("manager-jane-ed", publicKey, "ed25519"),
      ]),
      nonceStore: new MemoryNonceStore(),
    });

    const result = await verifier.verify(tampered, {
      ...request,
      resourceId: "9999",
    });

    expect(result.valid).toBe(false);
    expect(result.checks.signatureVerified).toBe(false);
  });

  it("refuses an approval whose key has been revoked", async () => {
    const { privateKey, publicKey } = ed();
    const approval = await signEd(privateKey);
    const verifier = new ApprovalVerifier({
      crypto,
      issuerRegistry: new StaticApprovalIssuerRegistry([
        issuer("manager-jane-ed", publicKey, "ed25519", { revoked: true }),
      ]),
      nonceStore: new MemoryNonceStore(),
    });

    const result = await verifier.verify(approval, request);

    expect(result.valid).toBe(false);
    expect(result.checks.notRevoked).toBe(false);
  });

  it("refuses an approval whose key does not grant the capability", async () => {
    const { privateKey, publicKey } = ed();
    const approval = await signEd(privateKey);
    const verifier = new ApprovalVerifier({
      crypto,
      issuerRegistry: new StaticApprovalIssuerRegistry([
        issuer("manager-jane-ed", publicKey, "ed25519", {
          capabilities: ["payments:refund"],
        }),
      ]),
      nonceStore: new MemoryNonceStore(),
    });

    const result = await verifier.verify(approval, request);

    expect(result.valid).toBe(false);
    expect(result.checks.capabilityGranted).toBe(false);
  });

  it("refuses an envelope whose signing key is not registered", async () => {
    const { privateKey } = ed();
    const { publicKey: other } = ed();
    const approval = await signEd(privateKey);
    const verifier = new ApprovalVerifier({
      crypto,
      issuerRegistry: new StaticApprovalIssuerRegistry([
        issuer("some-other-key", other, "ed25519"),
      ]),
      nonceStore: new MemoryNonceStore(),
    });

    const result = await verifier.verify(approval, request);

    expect(result.valid).toBe(false);
    expect(result.checks.issuerKnown).toBe(false);
  });

  it("refuses an envelope with no signature entries", async () => {
    const { privateKey, publicKey } = ed();
    const approval = await signEd(privateKey);
    const empty: SignedApprovalV3 = { ...approval, signatures: [] };
    const verifier = new ApprovalVerifier({
      crypto,
      issuerRegistry: new StaticApprovalIssuerRegistry([
        issuer("manager-jane-ed", publicKey, "ed25519"),
      ]),
      nonceStore: new MemoryNonceStore(),
    });

    const result = await verifier.verify(empty, request);

    expect(result.valid).toBe(false);
    expect(result.checks.signatureVerified).toBe(false);
  });

  it("consumes the nonce once", async () => {
    const { privateKey, publicKey } = ed();
    const approval = await signEd(privateKey);
    const verifier = new ApprovalVerifier({
      crypto,
      issuerRegistry: new StaticApprovalIssuerRegistry([
        issuer("manager-jane-ed", publicKey, "ed25519"),
      ]),
      nonceStore: new MemoryNonceStore(),
    });

    expect((await verifier.verify(approval, request)).valid).toBe(true);
    expect((await verifier.verify(approval, request)).valid).toBe(false);
  });

  it("refuses an approval missing a key the D30 windows require", async () => {
    const { privateKey, publicKey } = ed();
    const approval = await signEd(privateKey);

    // The windows require a second key, manager-jane-pq, valid at issue time.
    const anchor = generateKeyPairSync("ed25519");
    const dir = mkdtempSync(join(tmpdir(), "approval-v3-keys-"));
    const anchorFile = join(dir, "anchor.pem");
    writeFileSync(
      anchorFile,
      anchor.publicKey.export({ format: "pem", type: "spki" }),
    );
    const body = JSON.stringify({
      "manager-jane-ed": {
        algorithm: "ed25519",
        validFrom: "2026-01-01T00:00:00.000Z",
        validUntil: null,
        compromised: false,
      },
      "manager-jane-pq": {
        algorithm: "ml-dsa-65",
        validFrom: "2026-01-01T00:00:00.000Z",
        validUntil: null,
        compromised: false,
      },
    });
    const file = join(dir, KEY_VALIDITY_FILE);
    writeFileSync(file, body);
    writeFileSync(
      `${file}${KEY_VALIDITY_SIGNATURE_SUFFIX}`,
      signBytes(null, Buffer.from(body), anchor.privateKey),
    );

    const verifier = new ApprovalVerifier({
      crypto,
      issuerRegistry: new StaticApprovalIssuerRegistry([
        issuer("manager-jane-ed", publicKey, "ed25519"),
      ]),
      nonceStore: new MemoryNonceStore(),
      keyValidity: KeyValidityStore.load(dir, anchorFile),
    });

    const result = await verifier.verify(approval, request);

    expect(result.valid).toBe(false);
    expect(result.checks.keyWindowsValid).toBe(false);
  });

  describe.skipIf(!isMlDsa65Supported())(
    `hybrid approval (ed25519 + ml-dsa-65)${isMlDsa65Supported() ? "" : ` [SKIPPED: ${ML_DSA_65_SKIP_REASON}]`}`,
    () => {
      it("verifies when both entries verify under their registered algorithms", async () => {
        const classical = ed();
        const pq = generateKeyPairSync("ml-dsa-65");
        const approval = await new ApprovalArtifactSigner({
          newId: () => `id-${Math.random()}`,
        }).signVersion3(input, [
          {
            keyId: "manager-jane-ed",
            provider: new Ed25519SignatureProvider(),
            privateKey: classical.privateKey,
          },
          {
            keyId: "manager-jane-pq",
            provider: new Dilithium3SignatureProvider(),
            privateKey: pq.privateKey,
          },
        ]);
        const verifier = new ApprovalVerifier({
          crypto,
          issuerRegistry: new StaticApprovalIssuerRegistry([
            issuer("manager-jane-ed", classical.publicKey, "ed25519"),
            issuer("manager-jane-pq", pq.publicKey, "ml-dsa-65"),
          ]),
          nonceStore: new MemoryNonceStore(),
        });

        const result = await verifier.verify(approval, request);

        expect(result.valid).toBe(true);
        expect(result.checks.signatureVerified).toBe(true);
      });

      it("refuses the hybrid approval when the post-quantum entry does not verify", async () => {
        const classical = ed();
        const pq = generateKeyPairSync("ml-dsa-65");
        const approval = await new ApprovalArtifactSigner({
          newId: () => `id-${Math.random()}`,
        }).signVersion3(input, [
          {
            keyId: "manager-jane-ed",
            provider: new Ed25519SignatureProvider(),
            privateKey: classical.privateKey,
          },
          {
            keyId: "manager-jane-pq",
            provider: new Dilithium3SignatureProvider(),
            privateKey: pq.privateKey,
          },
        ]);
        const otherPq = generateKeyPairSync("ml-dsa-65");
        const verifier = new ApprovalVerifier({
          crypto,
          issuerRegistry: new StaticApprovalIssuerRegistry([
            issuer("manager-jane-ed", classical.publicKey, "ed25519"),
            issuer("manager-jane-pq", otherPq.publicKey, "ml-dsa-65"),
          ]),
          nonceStore: new MemoryNonceStore(),
        });

        const result = await verifier.verify(approval, request);

        expect(result.valid).toBe(false);
        expect(result.checks.signatureVerified).toBe(false);
      });
    },
  );
});

// Silence the unused-import check for approvalRequestDigest when the suite is skipped.
void approvalRequestDigest;

describe.skipIf(!isMlDsa65Supported())(
  `ML-DSA-65-only approver (${isMlDsa65Supported() ? "supported" : `SKIPPED: ${ML_DSA_65_SKIP_REASON}`})`,
  () => {
    it("verifies an approval the approver signed with an ML-DSA-65 key the tool made", async () => {
      const pq = generateKeyPairSync("ml-dsa-65");
      const approval = await new ApprovalArtifactSigner({
        newId: () => `id-${Math.random()}`,
      }).sign(input, pq.privateKey);
      const verifier = new ApprovalVerifier({
        crypto,
        issuerRegistry: new StaticApprovalIssuerRegistry([
          issuer("manager-jane-ed", pq.publicKey, "ml-dsa-65"),
        ]),
        nonceStore: new MemoryNonceStore(),
      });

      const result = await verifier.verify(approval, request);

      expect(approval.signatures[0]?.algorithm).toBe("ml-dsa-65");
      expect(result.valid).toBe(true);
    });
  },
);

import { generateKeyPairSync, verify } from "node:crypto";

import { describe, expect, it } from "vitest";

import type {
  ConnectorExecutionContext,
  ConnectorRequest,
} from "@parmana/connector-sdk";
import {
  CanonicalSerializer,
  CryptoBootstrap,
  type Signer,
} from "@parmana/crypto";
import { checkExternalRelease } from "@parmana/envelope-verifier";
import { ReleaseSigningKeyIds, type ResolvedAddress } from "@parmana/shared";

import {
  GatewayExternalAdapter,
  type ReleaseTransport,
  type ReleaseTransportRequest,
} from "../../src/connector-execution/GatewayExternalAdapter.js";

/**
 * parmana-core's own release producer, run end to end with the key id it uses in
 * production (PARMANA_SIGNING_KEY_ID=alias/parmana-prod). The release it sends is
 * checked the way the receiving executor checks it: the signature verifies over the
 * canonical bytes, and the key id is one in the shared list the executor accepts.
 */

const ENDPOINT = "https://erp.example.com/parmana/release";
const keys = generateKeyPairSync("ed25519");
const signatureProvider = CryptoBootstrap.create().signature;

function signerFor(): Signer {
  return {
    sign: (_keyId, data) => signatureProvider.sign(data, keys.privateKey),
    getPublicKey: async () => keys.publicKey,
    getMetadata: async (keyId) => ({ keyId, algorithm: "ed25519" as never }),
    hasKey: async () => true,
  };
}

const publicLookup = async (): Promise<readonly ResolvedAddress[]> => [
  { address: "203.0.114.10", family: 4 },
];

const request: ConnectorRequest = {
  capability: "erp:create-invoice",
  businessTransactionId: "bt-key-id-1",
  action: "erp:create-invoice",
  target: "customer-42",
  parameters: { amount: 1200, currency: "INR" },
};

const context: ConnectorExecutionContext = {
  credential: {} as never,
  timeoutMs: 30_000,
  requestedAt: new Date(),
  release: {
    authorizationId: "auth-key-id-1",
    policy: { name: "erp-invoice", version: "1.0.0", contentHash: "c0ffee" },
    approvals: [
      { approverId: "manager-x", keyId: "manager-x-key-1", approvalId: "ap-1" },
    ],
  },
};

function recordingTransport(): ReleaseTransport & {
  calls: ReleaseTransportRequest[];
} {
  const calls: ReleaseTransportRequest[] = [];
  const transport = (async (sent: ReleaseTransportRequest) => {
    calls.push(sent);
    return {
      status: 200,
      body: JSON.stringify({
        businessTransactionId: "bt-key-id-1",
        capability: "erp:create-invoice",
        success: true,
        result: { invoiceId: "INV-1" },
        executedAt: "2026-10-01T10:00:02.000Z",
      }),
    };
  }) as ReleaseTransport & { calls: ReleaseTransportRequest[] };
  transport.calls = calls;
  return transport;
}

async function releaseFrom(keyId: string) {
  const transport = recordingTransport();
  const adapter = new GatewayExternalAdapter({
    target: {
      capability: "erp:create-invoice",
      endpointUrl: ENDPOINT,
      allowedParameters: ["amount", "currency"],
      timeoutMs: 10_000,
    },
    signer: signerFor(),
    keyId,
    lookup: publicLookup,
    transport,
    now: () => new Date("2026-10-01T10:00:00.000Z"),
  });

  await adapter.execute(request, context);
  expect(transport.calls).toHaveLength(1);
  return JSON.parse(transport.calls[0]!.body) as {
    release: Record<string, unknown>;
    signature: { algorithm: string; keyId: string; value: string };
  };
}

describe("parmana-core's external release, as the executor will check it", () => {
  it("signs with alias/parmana-prod, a key id the executor accepts, and the signature verifies", async () => {
    const sent = await releaseFrom("alias/parmana-prod");

    expect(sent.signature.keyId).toBe("alias/parmana-prod");
    expect(ReleaseSigningKeyIds).toContain(sent.signature.keyId);

    const bytes = new CanonicalSerializer().serialize(sent.release as never);
    const ok = verify(
      null,
      bytes,
      keys.publicKey,
      Buffer.from(sent.signature.value, "base64"),
    );
    expect(ok).toBe(true);
  });

  it("the release carries the lifetime and audience the executor requires", async () => {
    const sent = await releaseFrom("alias/parmana-prod");
    const issued = Date.parse(sent.release.issuedAt as string);
    const expires = Date.parse(sent.release.expiresAt as string);

    expect(sent.release.audience).toBe(ENDPOINT);
    expect(expires - issued).toBeGreaterThan(0);
    expect(expires - issued).toBeLessThanOrEqual(60_000);
  });
  it("the release it sends passes the checker that the executor runs (REL-7)", async () => {
    const sent = await releaseFrom("alias/parmana-prod");
    const result = await checkExternalRelease(sent as never, {
      publicKey: keys.publicKey,
      audience: ENDPOINT,
      capabilities: ["erp:create-invoice"],
      now: new Date("2026-10-01T10:00:00.000Z"),
    });
    expect(result).toMatchObject({ valid: true });
  });
});

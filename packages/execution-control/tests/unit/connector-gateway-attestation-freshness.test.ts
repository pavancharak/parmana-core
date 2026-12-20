import { generateKeyPairSync } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  DefaultConnectorPolicy,
  GatewayAttestationSigner,
  GATEWAY_ATTESTATION_TTL_MS,
  InMemoryGatewaySessionStore,
  RandomIdGenerator,
  SignedTokenConnectorAuthenticator,
  type Clock,
  type ConnectorIdentity,
  type GatewayIdentity,
} from "../../src/index.js";

/**
 * Regression for a connector refusing every call about a minute after start.
 * The connector used to check a gateway attestation minted once at
 * registration, which expires after GATEWAY_ATTESTATION_TTL_MS. The check now
 * uses the attestation minted for each request, so the age of the
 * registration does not matter.
 */

const gateway: GatewayIdentity = {
  gatewayId: "gateway-1",
  publicIdentity: "spiffe://parmana/gateway",
  authenticationMetadata: {},
};

const connector: ConnectorIdentity = {
  connectorId: "sap",
  publicIdentity: "spiffe://parmana/connectors/sap",
  authenticationMetadata: {},
};

function clockAt(offsetMs: number): Clock {
  return { now: () => new Date(Date.now() + offsetMs) } as Clock;
}

describe("connector gateway attestation freshness", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const signer = new GatewayAttestationSigner(
    clockAt(0),
    new RandomIdGenerator(),
  );

  it("refuses an attestation that has outlived its TTL", async () => {
    const attestation = await signer.sign(
      gateway.gatewayId,
      "authorization-1",
      privateKey,
    );
    const authenticator = new SignedTokenConnectorAuthenticator(
      gateway,
      publicKey,
      [connector],
      clockAt(GATEWAY_ATTESTATION_TTL_MS + 1000),
    );
    const policy = new DefaultConnectorPolicy(
      authenticator,
      new InMemoryGatewaySessionStore({ capability: "session-issuer" }),
    );

    await expect(
      policy.assertAllowed(
        { gatewayIdentity: gateway } as never,
        { identity: connector } as never,
        attestation,
      ),
    ).rejects.toThrow("Connector rejected unauthenticated Gateway.");
  });

  it("accepts a fresh per-request attestation long after registration", async () => {
    const authenticator = new SignedTokenConnectorAuthenticator(
      gateway,
      publicKey,
      [connector],
      clockAt(0),
    );
    const policy = new DefaultConnectorPolicy(
      authenticator,
      new InMemoryGatewaySessionStore({ capability: "session-issuer" }),
    );
    const fresh = await signer.sign(
      gateway.gatewayId,
      "authorization-2",
      privateKey,
    );

    // Authentication passes; the failure that follows is about the missing
    // session, not the gateway attestation.
    const error = await policy
      .assertAllowed(
        { gatewayIdentity: gateway } as never,
        { identity: connector } as never,
        fresh,
      )
      .then(
        () => undefined,
        (caught: unknown) => caught,
      );
    expect(String((error as Error | undefined)?.message ?? "")).not.toContain(
      "unauthenticated Gateway",
    );
  });
});

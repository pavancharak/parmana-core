import { CryptoBootstrap } from "@parmana/crypto";

import {
  ExternalConnectorAwareRegistry,
  GatewayExternalAdapter,
  createGatewayConnectorRegistry,
  type ActiveExternalConnector,
  type GatewayConnectorRegistration,
  type GatewayExternalAdapterOptions,
} from "@parmana/execution-gateway";

import { StaticCredentialProvider } from "@parmana/connector-sdk";

import type {
  ConnectorRegistry,
  ExecutionAuditSink,
  RequestBoundConnectorAuthenticator,
} from "@parmana/execution-control";

import {
  DefaultConnectorPolicy,
  InMemoryGatewaySessionStore,
  externalConnectorIdentity,
} from "@parmana/execution-control";
import type { ExternalConnectorRepository } from "@parmana/shared";

import { externalConnectorRepository } from "../repositories.js";

import { createTestFixtureConnector } from "./createTestFixtureConnector.js";
import { assertConnectorCapabilitiesBound } from "./assertConnectorCapabilitiesBound.js";

/**
 * Creates the production connector registry.
 *
 * Each connector's defense-in-depth check reads the per-execution
 * attestation carried on the request (GatewayExecutionRequest
 * .gatewayAuthentication), minted for that execution. No startup
 * attestation is held here, so a connector never checks a value that
 * expires after its TTL.
 *
 * Every registration built here is checked by
 * assertConnectorCapabilitiesBound before the registry is returned —
 * see that file's doc comment for why an unbound capability is a
 * fail-closed startup error, not a runtime surprise.
 */
export function createConnectorRegistry(
  authenticator: RequestBoundConnectorAuthenticator,
  sessions: InMemoryGatewaySessionStore,
  audit: ExecutionAuditSink,
  externalConnectors: ExternalConnectorRepository = externalConnectorRepository,
  /**
   * Tests only: how the external connector adapter resolves hosts, sends
   * and signs. Production uses the defaults: the system resolver, the
   * pinned HTTPS transport and the configured signer.
   */
  externalAdapter: Pick<
    GatewayExternalAdapterOptions,
    "lookup" | "transport" | "signer" | "keyId"
  > = {},
): ConnectorRegistry {
  const registrations: GatewayConnectorRegistration[] = [];

  const crypto = CryptoBootstrap.create();

  const testFixtureConnector = createTestFixtureConnector();

  if (testFixtureConnector !== undefined) {
    registrations.push({
      connector: testFixtureConnector,

      metadata: {
        connectorId: "test-fixture",
        displayName: "Test Fixture",
        version: {
          major: 1,
          minor: 0,
          patch: 0,
        },
        health: {
          status: "healthy",
          checkedAt: new Date().toISOString(),
        },
      },

      connectorIdentity: {
        connectorId: "test-fixture",
        publicIdentity: "spiffe://parmana/connectors/test-fixture",
        authenticationMetadata: {},
      },

      credentialProvider: new StaticCredentialProvider({
        "test-fixture": { token: "test-fixture-token" },
      }),

      policy: new DefaultConnectorPolicy(authenticator, sessions),

      crypto,

      audit,
    });
  }

  assertConnectorCapabilitiesBound(registrations);

  // ADR-0013: a capability no built in connector serves may be registered
  // as an external connector. Its registration is read at every request
  // and its connector built once per registration, through the same
  // policy, session credential and audit path as the connectors above.
  // It holds no credential: the release is authenticated by its
  // signature, so the credential handle is empty.
  return new ExternalConnectorAwareRegistry(
    createGatewayConnectorRegistry(registrations),
    {
      findActive: async (
        capability: string,
      ): Promise<ActiveExternalConnector | null> => {
        const active = await externalConnectors.findActive(capability);

        return active === null
          ? null
          : {
              registrationId: active.registrationId,
              capability: active.capability,
              endpointUrl: active.endpointUrl,
              allowedParameters: active.allowedParameters,
              timeoutMs: active.timeoutMs,
            };
      },

      build: (registration) => {
        const identity = externalConnectorIdentity(registration.capability);

        return {
          connector: new GatewayExternalAdapter({
            ...externalAdapter,
            target: registration,
          }),

          metadata: {
            connectorId: identity.connectorId,
            displayName: `External connector for ${registration.capability}`,
            version: { major: 1, minor: 0, patch: 0 },
            health: {
              status: "healthy",
              checkedAt: new Date().toISOString(),
            },
          },

          connectorIdentity: identity,

          credentialProvider: new StaticCredentialProvider({
            [identity.connectorId]: {},
          }),

          // Trusts exactly this registration's identity. The identity is built
          // only for an active registration (findActive above), so a
          // revoked registration cannot pass this policy.
          policy: new DefaultConnectorPolicy(
            authenticator.scopedTo([identity]),
            sessions,
          ),

          crypto,

          audit,

          timeoutMs: registration.timeoutMs,
        };
      },
    },
  );
}

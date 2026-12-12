import type { NonceStore } from "@parmana/envelope-verifier";
import type { KeyProvider } from "@parmana/crypto";
import {
  ExecutionControlService,
  SessionCredentialExecutionControl,
  type ExecutionControl,
} from "@parmana/execution-control";
import {
  createSessionStore,
  gatewaySessionIssuanceAuthentication,
} from "./createSessionStore.js";
import { createGatewayIdentity } from "./createGatewayIdentity.js";
import { createConnectorAuthenticator } from "./createConnectorAuthenticator.js";
import { createConnectorRegistry } from "./createConnectorRegistry.js";
import { createReleaseVerifier } from "./createReleaseVerifier.js";

import { createExecutionAuditSink } from "./createExecutionAuditSink.js";

/**
 * Constructs the production ExecutionControlService, wrapped in
 * SessionCredentialExecutionControl so no GatewaySession can be created
 * without first passing a request-bound Gateway attestation check.
 */
export async function createExecutionControl(
  /**
   * Tests only: the external connector registrations to read and how
   * the adapter reaches an endpoint (createConnectorRegistry).
   */
  external: {
    readonly connectors?: Parameters<typeof createConnectorRegistry>[3];
    readonly adapter?: Parameters<typeof createConnectorRegistry>[4];
  } = {},
  /**
   * The key provider the Execution Gateway verifies with, so the release
   * verifier resolves the same keys. Omitted, the production signer is used.
   */
  releaseKeyProvider: KeyProvider | undefined,
  releaseNonceStore: NonceStore,
): Promise<ExecutionControl> {
  const gatewayIdentity = createGatewayIdentity();

  const authenticator = createConnectorAuthenticator();

  const sessions = createSessionStore();

  const audit = createExecutionAuditSink();

  // Each connector checks the per-execution attestation carried on its
  // request (see createConnectorRegistry.ts). No startup attestation is
  // minted here.
  const registry = createConnectorRegistry(
    authenticator,
    sessions,
    audit,
    external.connectors,
    external.adapter,
  );

  const inner = new ExecutionControlService({
    verifyRelease: createReleaseVerifier(releaseNonceStore, releaseKeyProvider),
    gatewayIdentity,
    authenticator,
    registry,
    sessions,

    //
    // Governs GatewaySession issuance calls within this same process
    // (ExecutionControlService <-> InMemoryGatewaySessionStore), a
    // separate, narrower trust boundary from gatewayAuthentication
    // above. Tracked in the notes list as a same-process-only check.
    //
    sessionIssuanceAuthentication: gatewaySessionIssuanceAuthentication,

    audit,
  });

  return new SessionCredentialExecutionControl({
    gatewayIdentity,
    authenticator,
    inner,
  });
}

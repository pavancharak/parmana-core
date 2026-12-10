import { ApprovalVerifier } from "@parmana/approval";
import {
  APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
  KeyValidityStore,
} from "@parmana/crypto";
import { loadConfig } from "@parmana/shared";

import { createApprovalIssuerRegistry } from "./createApprovalIssuerRegistry.js";
import { createApprovalNonceStore } from "./createApprovalNonceStore.js";

/**
 * The ApprovalVerifier every capability scoped SignalStateVerifier
 * shares (a record update that changes an amount, a refund manager
 * approvals). One trusted issuer list and one nonce store, so an
 * approval is single use across all of them.
 *
 * Verifies with APPROVAL_ARTIFACT_CRYPTO_PROVIDER, not CryptoBootstrap.create(),
 * whatever this server's own PRIMARY_SIGNATURE_PROVIDER is. A version-2
 * approval is Ed25519. A version-3 approval verifies each entry with the
 * algorithm its key is registered for (D29 step 4).
 *
 * The D30 key validity file (key-validity.json) applies to version-3
 * approvals, as it does to version-2 authorizations.
 */
export function createApprovalVerifier(): ApprovalVerifier {
  return new ApprovalVerifier({
    crypto: APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
    issuerRegistry: createApprovalIssuerRegistry(),
    nonceStore: createApprovalNonceStore(),
    keyValidity: KeyValidityStore.load(
      loadConfig().keys.keyDirectory ?? "./keys",
    ),
  });
}

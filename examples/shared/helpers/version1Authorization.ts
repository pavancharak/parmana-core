import {
  isVersion1Authorization,
  type AnySignedExecutionAuthorization,
  type SignedExecutionAuthorization,
} from "@parmana/shared";

/**
 * Narrows an authorization to version 1 for a tutorial that reads its
 * single-signature fields (keyId, algorithm, signature). The tutorials run
 * with EXECUTION_AUTHORIZATION_PAYLOAD_VERSION at its default of 1, so a
 * version-2 authorization here means the example was run with the flag on.
 */
export function version1Authorization(
  authorization: AnySignedExecutionAuthorization,
): SignedExecutionAuthorization {
  if (!isVersion1Authorization(authorization)) {
    throw new Error(
      "This tutorial reads version-1 fields. Unset EXECUTION_AUTHORIZATION_PAYLOAD_VERSION or set it to 1.",
    );
  }

  return authorization;
}

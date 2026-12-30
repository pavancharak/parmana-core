/**
 * The key ids parmana-core signs external releases with, and the key ids a receiving
 * executor must accept.
 *
 * Production core signs with PARMANA_SIGNING_KEY_ID=alias/parmana-prod. "default" is kept
 * for releases signed before that alias existed. A receiving service checks the signature
 * against the one public key it is configured with, so a key id names which signing key
 * core used; it does not choose a trust root.
 *
 * parmana-executor imports this list from @parmana/shared. Add a key id here, release
 * @parmana/shared, and then the executor can accept it.
 */
export const ReleaseSigningKeyIds = ["default", "alias/parmana-prod"] as const;

export type ReleaseSigningKeyId = (typeof ReleaseSigningKeyIds)[number];

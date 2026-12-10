import {
  AuthorizationEnvelopeVerifier,
  AuthorizationVerifier,
  CryptoBootstrap,
  Dilithium3SignatureProvider,
  Ed25519SignatureProvider,
  ExecutableContentHasher,
  KeyValidityStore,
  SignerBootstrap,
  SignerKeyProviderAdapter,
  type KeyProvider,
  type ResolvedVerificationKey,
  type SignatureProvider,
} from "@parmana/crypto";
import type { NonceStore } from "@parmana/envelope-verifier";
import type {
  ExecutionRelease,
  ReleaseVerifier,
} from "@parmana/execution-control";
import {
  NonceAlreadyConsumedError,
  isVersion2Authorization,
  loadConfig,
  type SignatureEntry,
  type SignedExecutionAuthorization,
  type SignedExecutionAuthorizationV2,
} from "@parmana/shared";

/**
 * The signature provider for each algorithm a version-2 entry may name. An
 * algorithm not listed here cannot verify, so its entry fails.
 */
function signatureProviderFor(
  algorithm: string,
): SignatureProvider | undefined {
  if (algorithm === "ed25519") return new Ed25519SignatureProvider();
  if (algorithm === "ml-dsa-65") return new Dilithium3SignatureProvider();
  return undefined;
}

/**
 * Independent release check for ExecutionControlService (defence in depth
 * against a caller holding the in-process gateway attestation).
 *
 * Re-verifies, side-effect free, everything the gateway verified before it
 * released: the signature and expiry under the signed keyId, that the
 * decision was APPROVED, and that the executable content still hashes to
 * the signed businessTransactionHash. It does not consume the nonce; the
 * gateway does that on the normal path.
 *
 * Version 1 is verified exactly as before. Version 2 (D29) checks every
 * signature entry against its key, and checks each entry's key window and
 * the downgrade guard in the D30 trust file.
 */
export function createReleaseVerifier(
  nonceStore: NonceStore,
  keyProvider?: KeyProvider,
  keyValidity: KeyValidityStore = KeyValidityStore.load(
    loadConfig().keys.keyDirectory ?? "./keys",
  ),
): ReleaseVerifier {
  const crypto = CryptoBootstrap.create();
  const authorizationVerifier = new AuthorizationVerifier(crypto);
  const envelopeVerifier = new AuthorizationEnvelopeVerifier();
  const contentHasher = new ExecutableContentHasher(crypto);

  // The same key provider the gateway verifies with. Without one, resolve the
  // production signer lazily (SignerBootstrap is async; the control is sync).
  const keyProviderPromise: Promise<KeyProvider> =
    keyProvider !== undefined
      ? Promise.resolve(keyProvider)
      : SignerBootstrap.create().then(
          (signer) => new SignerKeyProviderAdapter(signer),
        );

  /** Verifies a version-2 envelope. Returns true when it may be released. */
  async function verifyVersion2(
    authorization: SignedExecutionAuthorizationV2,
  ): Promise<boolean> {
    const { payload, signatures } = authorization;

    // Trust-file windows and the downgrade guard, applied to the entries as
    // the signature was made (the authorization's own issue time).
    const issuedAt = Date.parse(payload.authorizedAt);
    if (keyValidity.refusalForSignatures(signatures, issuedAt) !== null) {
      return false;
    }

    // Resolve each entry's key before the synchronous envelope check runs.
    // An entry whose key is unknown, or whose algorithm has no provider here,
    // resolves to nothing and fails.
    const provider = await keyProviderPromise;
    const resolved = new Map<string, ResolvedVerificationKey>();

    for (const entry of signatures) {
      const signature = signatureProviderFor(entry.algorithm);
      if (signature === undefined) continue;

      try {
        const publicKey = await provider.getPublicKey(entry.keyId);
        resolved.set(entry.keyId, { signature, publicKey });
      } catch {
        // Unknown key: left out of the map, so the entry fails.
      }
    }

    const result = await envelopeVerifier.verify(
      payload,
      signatures as readonly SignatureEntry[],
      (keyId) => resolved.get(keyId),
    );

    return result.valid;
  }

  return async (release: ExecutionRelease): Promise<void> => {
    const { authorization, executableContent } = release;

    if (isVersion2Authorization(authorization)) {
      if (!(await verifyVersion2(authorization))) {
        throw new Error(
          "Execution Control refused release: authorization did not verify.",
        );
      }
    } else {
      await verifyVersion1(authorization);
    }

    if (authorization.payload.decisionOutcome !== "APPROVED") {
      throw new Error(
        "Execution Control refused release: decision is not APPROVED.",
      );
    }

    const actualHash = await contentHasher.hash(executableContent);

    if (actualHash !== authorization.payload.businessTransactionHash) {
      throw new Error(
        "Execution Control refused release: executable content does not match the signed hash.",
      );
    }

    //
    // The single nonce consumption on the release path. It runs last, after
    // every side-effect-free check, and on the same store the gateway uses.
    //
    const unseen = await nonceStore.checkAndRecord(
      authorization.payload.nonce,
      authorization.payload.expiresAt,
    );

    if (!unseen) {
      throw new NonceAlreadyConsumedError(
        executableContent.businessTransactionId,
      );
    }
  };

  /** The unchanged version-1 check: one signature, one key, one algorithm. */
  async function verifyVersion1(
    authorization: SignedExecutionAuthorization,
  ): Promise<void> {
    const keyProvider = await keyProviderPromise;
    const publicKey = await keyProvider.getPublicKey(authorization.keyId);

    const { valid, checks } = await authorizationVerifier.verify(
      authorization,
      publicKey,
    );

    if (
      !valid ||
      !checks.signatureVerified ||
      !checks.notExpired ||
      !checks.versionSupported
    ) {
      throw new Error(
        "Execution Control refused release: authorization did not verify.",
      );
    }
  }
}

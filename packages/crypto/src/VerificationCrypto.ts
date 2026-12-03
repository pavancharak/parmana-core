import type { KeyObject } from "node:crypto";
import { KeyProviders, loadConfig } from "@parmana/shared";
import type {
  ExecutionTrustRecord,
  HashAlgorithm,
  SignatureEntry,
} from "@parmana/shared";

import { CryptoBootstrap } from "./CryptoBootstrap.js";
import {
  canonicalExecutionTrustRecord,
  hybridSignedCanonicalView,
  WHOLE_RECORD_SCHEMA_VERSION,
} from "./ExecutionTrustRecordCanonicalView.js";
import { HybridSignatureProvider } from "./HybridSignatureProvider.js";
import { TrustRecordHasher } from "./TrustRecordHasher.js";
import { CanonicalSerializer } from "./CanonicalSerializer.js";
import { KeyValidityStore } from "./KeyValidityStore.js";
import type { SignatureProvider } from "./providers/SignatureProvider.js";
import { ArtifactSigner } from "./ArtifactSigner.js";
import { SignatureVerifier } from "./SignatureVerifier.js";
import type { Signer } from "./Signer.js";
import { SignerBootstrap } from "./SignerBootstrap.js";
import type { KeyProvider } from "./KeyProvider.js";
import { FileKeyProvider } from "./providers/key/FileKeyProvider.js";
import {
  readSecretFromAws,
  SecretSecondaryKeyProvider,
} from "./providers/key/SecretSecondaryKeyProvider.js";
import {
  currentVerificationKeyId,
  currentVerificationSecondaryKeyId,
} from "./KeyProvider.js";

/**
 * Verification cryptographic operations.
 *
 * Provides hashing, signing and verification
 * services for Execution Trust Records.
 */
export class VerificationCrypto {
  private readonly crypto = CryptoBootstrap.create();

  private readonly config = loadConfig();

  // Key validity windows (decision D30, phase 1). Loaded when this instance is built, so a
  // redeploy or a new instance picks up a changed key-validity.json.
  private readonly keyValidity = KeyValidityStore.load(
    this.config.keys.keyDirectory ?? "./keys",
  );

  /**
   * Signer (ADR-0009) -- LocalFileSigner or KmsSigner depending on
   * KEY_PROVIDER. Used for both signing (sign()) and verification
   * (verifySignature()/verify()), since Signer's read operations
   * (getPublicKey/getMetadata/hasKey) are identical to KeyProvider's.
   */
  private readonly signerPromise = SignerBootstrap.create();

  /**
   * Hybrid mode is out of scope for the Signer migration (ADR-0009):
   * it needs a second, independent key/algorithm pair, and KmsSigner
   * today only supports Ed25519. HybridSignatureProvider keeps using
   * FileKeyProvider directly for BOTH entries of the `signatures`
   * array, the Ed25519 one included, so CRYPTO_MODE=hybrid is
   * local-file-only. assertSigningKeyMaterialConfigured (packages/api)
   * refuses CRYPTO_MODE=hybrid with KEY_PROVIDER=aws-kms at startup.
   * CRYPTO_MODE defaults to "single", so this does not affect a
   * deployment that hasn't opted into hybrid.
   */
  private hybridKeysInstance?: KeyProvider;

  /**
   * The key provider for hybrid signing. With PARMANA_SECONDARY_KEY_SECRET_ID set, the secondary
   * key comes from that secret and everything else from the key directory. Built once, so the
   * secret's cache is kept between requests.
   */
  private get hybridKeys(): KeyProvider {
    if (this.hybridKeysInstance === undefined) {
      const files = new FileKeyProvider();
      const secretId = this.config.keys.secondaryKeySecretId;
      this.hybridKeysInstance =
        secretId === undefined
          ? files
          : new SecretSecondaryKeyProvider(
              currentVerificationSecondaryKeyId(),
              secretId,
              readSecretFromAws,
              files,
            );
    }
    return this.hybridKeysInstance;
  }

  private readonly hasher = new TrustRecordHasher(this.crypto);

  private readonly signer = new ArtifactSigner(this.crypto);

  private readonly verifier = new SignatureVerifier(this.crypto);

  /**
   * Creates the canonical immutable view of an Execution Trust Record
   * used for hashing and signing.
   *
   * Delegates to canonicalExecutionTrustRecord() (own file, PQC audit
   * RED-1) -- the same mapping OfflineVerifier.ts uses -- rather than
   * duplicating the field list here, so there is exactly one place
   * that defines "which fields participate in the signature."
   * Unchanged behavior; see that function's own doc comment for the
   * full field-by-field reasoning (authorization inclusion,
   * CanonicalSerializer's undefined-key-dropping compatibility, etc.).
   */
  private canonicalRecord(trustRecord: ExecutionTrustRecord) {
    return canonicalExecutionTrustRecord(trustRecord);
  }

  /**
   * Canonical view signed/verified by the hybrid `signatures` array.
   * Delegates to hybridSignedCanonicalView() for the same
   * single-source-of-truth reason as canonicalRecord() above.
   */
  private hybridCanonicalRecord(
    trustRecord: ExecutionTrustRecord,
    schemaVersion: number,
  ) {
    return hybridSignedCanonicalView(trustRecord, schemaVersion);
  }

  private hybridSignatureProvider(
    primarySigner?: Signer,
  ): HybridSignatureProvider {
    // Single mode (decision D24) has no secondary algorithm. It uses only the primary, through
    // signSingle and verifySingle, so the secondary slot is filled with the primary and never read.
    const crypto =
      this.config.crypto.mode === "hybrid"
        ? CryptoBootstrap.createHybrid()
        : (() => {
            const primary = CryptoBootstrap.create();
            return { primary, secondary: primary };
          })();

    return new HybridSignatureProvider(
      crypto,
      this.hybridKeys,
      undefined,
      primarySigner,
    );
  }

  /**
   * The hash algorithm this process computes trustRecordHash with, and writes
   * into every new record (decision D28).
   */
  get hashAlgorithm(): HashAlgorithm {
    return this.crypto.hash.algorithm;
  }

  /**
   * Computes the canonical Trust Record hash.
   */
  async hash(trustRecord: ExecutionTrustRecord): Promise<string> {
    return this.hasher.hash(this.canonicalRecord(trustRecord));
  }

  /**
   * Signing readiness probe (docs/internal/VERIFICATION-GAPS.md G-52).
   *
   * Proves, before an action is released, that the evidence signing path
   * can currently produce a signature that verifies. It signs a synthetic
   * artifact through the SAME Signer and key id sign() uses for Execution
   * Trust Records, then verifies it against the public key the same
   * Signer publishes, so it catches a missing, disabled or access denied
   * key, a KMS or network outage, a signing and verification key
   * mismatch, and the KMS raw message size limit. The artifact is padded
   * past 4096 bytes on purpose, so the large message path (ADR-0010) is
   * exercised, not only the small one. Throws on any failure and returns
   * nothing on success. It signs nothing that is stored or trusted.
   */
  async probeSigning(): Promise<void> {
    const keyId = currentVerificationKeyId();

    const signer = await this.signerPromise;

    const probe = {
      purpose: "parmana-signing-readiness-probe",
      padding: "x".repeat(6000),
    };

    const value = await this.signer.signWithSigner(probe, keyId, signer);

    const publicKey = await signer.getPublicKey(keyId);

    const verified = await this.verifier.verify(probe, value, publicKey);

    if (!verified) {
      throw new Error(
        `Signing readiness probe signature did not verify against the ` +
          `published public key for key "${keyId}".`,
      );
    }
  }

  /**
   * Signs the Trust Record with both configured algorithms
   * (Hybrid Signature Support milestone, Phase A). Additive:
   * callers combine this with the unchanged sign() above -- the
   * legacy `signature` field is untouched, `signatures` is new.
   *
   * Fails closed: throws if CRYPTO_MODE is not "hybrid", or if
   * SECONDARY_SIGNATURE_PROVIDER isn't configured (via
   * CryptoBootstrap.createHybrid()'s own guard), or if either key
   * file is missing (via FileKeyProvider's own guard) -- never a
   * silent partial signature.
   */
  async signHybrid(
    trustRecord: ExecutionTrustRecord,
  ): Promise<readonly SignatureEntry[]> {
    if (this.config.crypto.mode !== "hybrid") {
      throw new Error(
        "VerificationCrypto.signHybrid() requires CRYPTO_MODE=hybrid.",
      );
    }

    // With KEY_PROVIDER=aws-kms and PARMANA_HYBRID_KMS=true, the primary signature is made by the KMS
    // key through the Signer, so the primary private key is never read here.
    const primarySigner =
      this.config.keys.provider === KeyProviders.AWS_KMS &&
      this.config.keys.hybridKmsPrimary
        ? await SignerBootstrap.create()
        : undefined;

    return this.hybridSignatureProvider(primarySigner).sign(
      this.hybridCanonicalRecord(trustRecord, WHOLE_RECORD_SCHEMA_VERSION),
      currentVerificationKeyId(),
      currentVerificationSecondaryKeyId(),
    );
  }

  /**
   * Signs a schema version 3 record (decision D24). Single mode: one entry, for the
   * configured primary algorithm. Hybrid mode: two entries, one per configured
   * algorithm. Schema version 2 is not produced.
   */
  async signWholeRecord(
    trustRecord: ExecutionTrustRecord,
  ): Promise<readonly SignatureEntry[]> {
    if (this.config.crypto.mode === "hybrid") {
      return this.signHybrid(trustRecord);
    }

    const primarySigner =
      this.config.keys.provider === KeyProviders.AWS_KMS &&
      this.config.keys.hybridKmsPrimary
        ? await SignerBootstrap.create()
        : undefined;

    return this.hybridSignatureProvider(primarySigner).signSingle(
      this.hybridCanonicalRecord(trustRecord, WHOLE_RECORD_SCHEMA_VERSION),
      currentVerificationKeyId(),
    );
  }

  /**
   * Verifies only the cryptographic signature(s) of the Trust
   * Record, independent of hash comparison.
   *
   * The legacy `signature` field is always checked (unchanged
   * behavior). If `signatures` is also present and non-empty, it is
   * independently and fully verified too -- both must pass. A
   * `signatures`-bearing record with a missing or malformed entry
   * fails here even if the legacy `signature` alone is valid: never a
   * silent downgrade to single-signature verification.
   *
   * PQC audit RED-4 (docs/internal/VERIFICATION-GAPS.md): by itself, the
   * paragraph above only protects a record that still *carries* its
   * `signatures` array -- nothing stopped `signatures` from being
   * stripped entirely, at which point this method fell back to
   * `legacyVerified` alone and reported a fully hybrid-signed record
   * as valid via its now-lone classical signature. That silently
   * defeats hybrid mode's entire purpose (a future break of the
   * classical algorithm no longer has a surviving PQ signature to
   * fall back on), and required no key material to pull off -- only
   * write/storage access to a copy of the record. `requireHybridSignature`
   * closes this for any deployment that opts in: when set, a missing
   * or empty `signatures` array is a rejection, not a silent
   * single-signature pass. Off by default, so enabling CRYPTO_MODE=
   * hybrid never retroactively invalidates a record issued before a
   * deployment decided every future record must be hybrid-signed.
   *
   * Reuses the same canonical view and verifier as verify(), so
   * callers that need to report integrity and signature failures
   * independently don't have to reimplement canonicalization.
   */
  async verifySignature(trustRecord: ExecutionTrustRecord): Promise<boolean> {
    // Schema version 2 is discarded (decision D24): only version 3 is accepted.
    if (trustRecord.schemaVersion !== WHOLE_RECORD_SCHEMA_VERSION) {
      return false;
    }

    // With a validity file (decision D30), each entry is verified under its own algorithm and key,
    // and every key that was valid when the record was created must have signed it.
    if (this.keyValidity.enforced) {
      return this.verifyEntriesByWindow(trustRecord);
    }

    const entries = trustRecord.signatures;

    if (entries === undefined || entries.length === 0) {
      return false;
    }

    const canonical = this.hybridCanonicalRecord(
      trustRecord,
      WHOLE_RECORD_SCHEMA_VERSION,
    );

    // Single mode accepts one entry for the configured primary algorithm; hybrid mode requires both.
    const envelopeVerified =
      this.config.crypto.mode === "hybrid"
        ? await this.hybridSignatureProvider().verify(canonical, entries)
        : await this.hybridSignatureProvider().verifySingle(canonical, entries);

    return envelopeVerified;
  }

  /**
   * Phase 1b of decision D30: verifies each signature entry under the algorithm it names, against
   * the key it names, and then checks the record's signers against the validity windows. It does not
   * require the configured algorithms, so a record signed under a retired algorithm still verifies
   * while its key's window covers the record's creation time.
   */
  private async verifyEntriesByWindow(
    trustRecord: ExecutionTrustRecord,
  ): Promise<boolean> {
    const entries = trustRecord.signatures ?? [];
    const algorithms = entries.map((entry) => entry.algorithm);

    if (
      entries.length < 1 ||
      entries.length > 2 ||
      new Set(algorithms).size !== entries.length
    ) {
      return false;
    }

    if (this.keyValidity.refusalFor(trustRecord) !== null) {
      return false;
    }

    const bytes = new CanonicalSerializer().serialize(
      this.hybridCanonicalRecord(trustRecord, WHOLE_RECORD_SCHEMA_VERSION),
    );

    for (const entry of entries) {
      let provider: SignatureProvider;
      let publicKey: KeyObject;

      try {
        provider = CryptoBootstrap.signatureProviderFor(entry.algorithm);
      } catch {
        return false;
      }

      try {
        publicKey = await this.hybridKeys.getPublicKey(entry.keyId);
      } catch {
        // A listed key that cannot be read is refused, not treated as a pass.
        return false;
      }

      if (!(await provider.verify(bytes, entry.signature, publicKey))) {
        return false;
      }
    }

    return true;
  }

  /**
   * Verifies integrity and authenticity of the
   * Trust Record.
   */
  async verify(trustRecord: ExecutionTrustRecord): Promise<boolean> {
    //
    // The record must name the hash it was made with, and that must be the hash this process
    // computes (decision D28). A missing or different name is a rejection, never a guess.
    //
    if (trustRecord.hashAlgorithm !== this.hashAlgorithm) {
      return false;
    }

    //
    // Verify hash integrity.
    //
    const expectedHash = await this.hash(trustRecord);

    if (expectedHash !== trustRecord.trustRecordHash) {
      return false;
    }

    //
    // Each signature entry must be within its key's validity window, and the key must not be
    // compromised (decision D30, phase 1). Checked before the signatures are read.
    //
    if (this.keyValidity.refusalFor(trustRecord) !== null) {
      return false;
    }

    //
    // Verify the signatures array, which covers the whole record (decision D24).
    //
    return this.verifySignature(trustRecord);
  }
}

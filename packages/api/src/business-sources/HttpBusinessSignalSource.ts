import crypto from "node:crypto";

import {
  CanonicalSerializer,
  currentSigningKeyId,
  Dilithium3SignatureProvider,
  Ed25519SignatureProvider,
  KeyValidityStore,
  SignerBootstrap,
  type Signer,
  type SignatureProvider,
} from "@parmana/crypto";
import {
  createPinnedHttpsTransport,
  type ReleaseTransport,
} from "@parmana/execution-gateway";
import type {
  BusinessSignalQuery,
  BusinessSignalSource,
  BusinessSignalSourceAnswer,
  BusinessSignalSourceRegistry,
} from "@parmana/runtime";
import {
  checkEndpointUrl,
  resolvePublicEndpointAddresses,
  systemEndpointAddressLookup,
  type BusinessSignalSourceRegistration,
  type BusinessSignalSourceRepository,
  type EndpointAddressLookup,
  type JsonValue,
  type SignatureEntry,
} from "@parmana/shared";

/**
 * The wire protocol between Parmana and a business signal source
 * (RFC-0023 phase 2). Parmana POSTs a SignedBusinessSignalQuery; the
 * source answers HTTP 200 with a BusinessSignalAnswerEnvelope.
 */

/** How long a signed query is valid. */
export const BUSINESS_SIGNAL_QUERY_TTL_MS = 60_000;

/** The largest answer accepted from a source. */
export const BUSINESS_SIGNAL_ANSWER_MAX_BYTES = 16 * 1024;

/**
 * What Parmana asks. Signed with Parmana's default key (the key at
 * GET /keys/default) over the canonical JSON of this object, so a source
 * can check the question came from Parmana and was meant for it
 * (audience).
 */
export interface BusinessSignalQueryMessage {
  readonly version: 1;
  readonly source: string;
  readonly audience: string;
  readonly signalKey: string;
  readonly claim: string;
  readonly subject: string;
  readonly action: string;
  readonly businessTransactionId: string;
  /** Unique per query; the answer must echo it. */
  readonly nonce: string;
  /** The Intent parameters the policy declared for this source, and no others. Absent when none. */
  readonly parameters?: Readonly<Record<string, unknown>>;
  readonly issuedAt: string;
  readonly expiresAt: string;
}

export interface SignedBusinessSignalQuery {
  readonly query: BusinessSignalQueryMessage;
  readonly signature: {
    readonly algorithm: string;
    readonly keyId: string;
    readonly value: string;
  };
}

/**
 * What the source answers. A source registered with a public key signs
 * the canonical JSON of this object with Ed25519 and puts the base64
 * signature in the envelope.
 */
export interface BusinessSignalAnswerMessage {
  /** 1: one ed25519 signature object. 2: a signatures array, verified per entry (D29 step 6). */
  readonly version: 1 | 2;
  readonly source: string;
  readonly nonce: string;
  readonly signalKey: string;
  readonly claim: string;
  readonly subject: string;
  readonly status: "observed" | "not_found" | "conflicting";
  /** With "observed": the fact's value. */
  readonly value?: JsonValue;
  /** With "observed": when the source established it, ISO 8601. */
  readonly observedAt?: string;
  /** Optional: until when the source says it holds, ISO 8601. */
  readonly validUntil?: string;
  /** With "not_found" or "conflicting": why. */
  readonly reason?: string;
}

export interface BusinessSignalAnswerEnvelope {
  readonly answer: BusinessSignalAnswerMessage;
  /** Version 1 answers. */
  readonly signature?: {
    readonly algorithm: "ed25519";
    readonly keyId?: string;
    readonly value: string;
  };
  /** Version 2 answers: each entry verified under the registered key's algorithm. */
  readonly signatures?: readonly SignatureEntry[];
}

/** The algorithm a registered source key is for. Undefined for anything Parmana does not verify. */
function algorithmOfKey(
  key: crypto.KeyObject,
): "ed25519" | "ml-dsa-65" | undefined {
  if (key.asymmetricKeyType === "ed25519") return "ed25519";
  if (key.asymmetricKeyType === "ml-dsa-65") return "ml-dsa-65";
  return undefined;
}

function providerForAlgorithm(
  algorithm: string,
): SignatureProvider | undefined {
  if (algorithm === "ed25519") return new Ed25519SignatureProvider();
  if (algorithm === "ml-dsa-65") return new Dilithium3SignatureProvider();
  return undefined;
}

export interface HttpBusinessSignalSourceOptions {
  /** Defaults to the configured signer and DEFAULT_KEY_ID. */
  readonly signer?: Signer;
  readonly keyId?: string;
  /** Defaults to the system resolver. */
  readonly lookup?: EndpointAddressLookup;
  /** Defaults to createPinnedHttpsTransport(). */
  readonly transport?: ReleaseTransport;
  readonly now?: () => Date;
  /**
   * The windows of business signal source keys (D29 step 10), from source-key-validity.json. When a
   * file was loaded, a source's key must be listed, not compromised, and in its window when the
   * answer is received. Absent: no windows, as before.
   */
  readonly keyValidity?: KeyValidityStore;
}

/**
 * Asks one registered business system over HTTPS. Like an external
 * connector release: the endpoint's address is checked on every query
 * and the connection is pinned to it, redirects are not followed, and
 * the answer is size limited. Throws, which the resolver records as
 * SOURCE_UNAVAILABLE, for any answer it cannot trust: not HTTP 200, not
 * JSON, not echoing the query, or, for a source registered with a key,
 * missing or failing its signature.
 */
export class HttpBusinessSignalSource implements BusinessSignalSource {
  readonly name: string;
  private readonly url: URL;
  private readonly publicKey?: crypto.KeyObject;
  private readonly serializer = new CanonicalSerializer();

  constructor(
    private readonly registration: BusinessSignalSourceRegistration,
    private readonly options: HttpBusinessSignalSourceOptions = {},
  ) {
    const checked = checkEndpointUrl(registration.endpointUrl);

    if (!checked.ok) {
      throw new Error(
        `Business signal source "${registration.name}" has an endpoint Parmana will not query: ${checked.reason}`,
      );
    }

    this.name = registration.name;
    this.url = checked.url;

    if (registration.publicKeyPem !== undefined) {
      this.publicKey = crypto.createPublicKey(registration.publicKeyPem);
    }
  }

  async resolve(
    query: BusinessSignalQuery,
  ): Promise<BusinessSignalSourceAnswer> {
    const now = (this.options.now ?? (() => new Date()))();
    const addresses = await resolvePublicEndpointAddresses(
      this.url,
      this.options.lookup ?? systemEndpointAddressLookup,
    );

    const message: BusinessSignalQueryMessage = {
      version: 1,
      source: this.name,
      audience: this.url.href,
      signalKey: query.signalKey,
      claim: query.claim,
      subject: query.subject,
      action: query.action,
      businessTransactionId: query.businessTransactionId,
      nonce: crypto.randomUUID(),
      ...(query.parameters !== undefined && { parameters: query.parameters }),
      issuedAt: now.toISOString(),
      expiresAt: new Date(
        now.getTime() + BUSINESS_SIGNAL_QUERY_TTL_MS,
      ).toISOString(),
    };

    const keyId = this.options.keyId ?? currentSigningKeyId();
    const signer = this.options.signer ?? (await SignerBootstrap.create());
    const signed: SignedBusinessSignalQuery = {
      query: message,
      signature: {
        algorithm: (await signer.getMetadata(keyId)).algorithm,
        keyId,
        value: await signer.sign(keyId, this.serializer.serialize(message)),
      },
    };

    const transport =
      this.options.transport ??
      createPinnedHttpsTransport({
        maxResponseBytes: BUSINESS_SIGNAL_ANSWER_MAX_BYTES,
      });

    const response = await transport({
      url: this.url,
      addresses,
      body: JSON.stringify(signed),
      timeoutMs: this.registration.timeoutMs,
    });

    if (response.status !== 200) {
      throw new Error(`the source answered HTTP ${response.status}`);
    }

    return await this.accept(message, response.body);
  }

  private async accept(
    query: BusinessSignalQueryMessage,
    body: string,
  ): Promise<BusinessSignalSourceAnswer> {
    let envelope: BusinessSignalAnswerEnvelope;

    try {
      envelope = JSON.parse(body) as BusinessSignalAnswerEnvelope;
    } catch {
      throw new Error("the source's answer is not JSON");
    }

    const answer = envelope?.answer;

    if (typeof answer !== "object" || answer === null) {
      throw new Error("the source's answer has no answer object");
    }

    for (const field of [
      "source",
      "nonce",
      "signalKey",
      "claim",
      "subject",
    ] as const) {
      if (answer[field] !== query[field]) {
        throw new Error(
          `the source's answer does not echo the query's ${field}`,
        );
      }
    }

    if (answer.version !== 1 && answer.version !== 2) {
      throw new Error("the source's answer is not version 1 or 2");
    }

    const verified = await this.verifySignature(answer, envelope);

    if (answer.status === "not_found" || answer.status === "conflicting") {
      return {
        kind: answer.status,
        reason:
          typeof answer.reason === "string" ? answer.reason : "no reason given",
      };
    }

    if (answer.status !== "observed") {
      throw new Error("the source's answer has an unknown status");
    }

    const observedAt = new Date(String(answer.observedAt));
    const validUntil =
      answer.validUntil !== undefined
        ? new Date(String(answer.validUntil))
        : undefined;

    if (Number.isNaN(observedAt.getTime())) {
      throw new Error("the source's answer has no valid observedAt");
    }

    if (validUntil !== undefined && Number.isNaN(validUntil.getTime())) {
      throw new Error("the source's answer has an invalid validUntil");
    }

    if (answer.value === undefined) {
      throw new Error("the source's observed answer has no value");
    }

    return {
      kind: "observed",
      value: answer.value,
      sourceIdentity: this.url.href,
      observedAt,
      ...(validUntil !== undefined && { validUntil }),
      ...(verified !== undefined && {
        sourceProof: verified.value,
        ...(this.registration.keyId !== undefined && {
          sourceKeyId: this.registration.keyId,
        }),
        sourceProofVerified: true,
      }),
    };
  }

  /**
   * Anything not signed is untrusted. A source with no registered key cannot sign its answers, so its
   * answers are refused, not accepted as observed facts. A source with a key must sign every answer,
   * and the signature must verify, or the answer is refused by a throw.
   */
  private async verifySignature(
    answer: BusinessSignalAnswerMessage,
    envelope: BusinessSignalAnswerEnvelope,
  ): Promise<{ value: string }> {
    if (this.publicKey === undefined) {
      throw new Error(
        "the source has no registered key, so its answer is unsigned and cannot be trusted",
      );
    }

    if (answer.version === 2) {
      return this.verifySignatureEntries(answer, envelope.signatures);
    }

    const signature = envelope.signature;

    if (
      typeof signature !== "object" ||
      signature === null ||
      signature.algorithm !== "ed25519" ||
      typeof signature.value !== "string"
    ) {
      throw new Error(
        "the source is registered with a key, but its answer is not signed with ed25519",
      );
    }

    if (
      this.registration.keyId !== undefined &&
      signature.keyId !== undefined &&
      signature.keyId !== this.registration.keyId
    ) {
      throw new Error(
        `the source's answer is signed with key "${signature.keyId}", not the registered "${this.registration.keyId}"`,
      );
    }

    const valid = crypto.verify(
      null,
      Buffer.from(this.serializer.serialize(answer)),
      this.publicKey,
      Buffer.from(signature.value, "base64"),
    );

    if (!valid) {
      throw new Error(
        "the source's answer signature does not verify against its registered key",
      );
    }

    return { value: signature.value };
  }

  /**
   * Version 2: every entry must name the algorithm of the registered key, the
   * registered key id (when one is set), and verify over the canonical answer.
   * A single bad entry refuses the whole answer.
   */
  private async verifySignatureEntries(
    answer: BusinessSignalAnswerMessage,
    signatures: BusinessSignalAnswerEnvelope["signatures"],
  ): Promise<{ value: string }> {
    const publicKey = this.publicKey;
    if (publicKey === undefined) {
      throw new Error("the source has no registered key");
    }

    const algorithm = algorithmOfKey(publicKey);
    if (algorithm === undefined) {
      throw new Error(
        "the source's registered key is not a supported algorithm",
      );
    }

    if (!Array.isArray(signatures) || signatures.length === 0) {
      throw new Error(
        "the source is registered with a key, but its version 2 answer carries no signatures",
      );
    }

    const bytes = Buffer.from(this.serializer.serialize(answer));
    const receivedAt = (this.options.now ?? (() => new Date()))().getTime();
    let firstValue: string | undefined;

    for (const entry of signatures) {
      if (typeof entry !== "object" || entry === null) {
        throw new Error("the source's answer has a malformed signature entry");
      }

      if (entry.algorithm !== algorithm) {
        throw new Error(
          `the source's answer is signed with ${String(entry.algorithm)}, but its registered key is ${algorithm}`,
        );
      }

      if (
        this.registration.keyId !== undefined &&
        entry.keyId !== this.registration.keyId
      ) {
        throw new Error(
          `the source's answer is signed with key "${String(entry.keyId)}", not the registered "${this.registration.keyId}"`,
        );
      }

      const provider = providerForAlgorithm(algorithm);
      if (
        provider === undefined ||
        typeof entry.signature !== "string" ||
        !(await provider.verify(bytes, entry.signature, publicKey))
      ) {
        throw new Error(
          "the source's answer signature does not verify against its registered key",
        );
      }

      const windowRefusal = this.options.keyValidity?.refusalForKey(
        entry.keyId,
        entry.algorithm,
        receivedAt,
      );

      if (windowRefusal !== undefined && windowRefusal !== null) {
        throw new Error(
          `the source's signing key is outside its validity window: ${windowRefusal}`,
        );
      }

      firstValue ??= entry.signature;
    }

    return { value: firstValue as string };
  }
}

/**
 * The sources registered through maker checker, read on every lookup so
 * a revoke takes effect immediately.
 */
export class RepositoryBusinessSignalSourceRegistry implements BusinessSignalSourceRegistry {
  constructor(
    private readonly repository: BusinessSignalSourceRepository,
    private readonly options: HttpBusinessSignalSourceOptions = {},
  ) {}

  async get(name: string): Promise<BusinessSignalSource | undefined> {
    const registration = await this.repository.findActive(name);

    return registration === null
      ? undefined
      : new HttpBusinessSignalSource(registration, this.options);
  }
}

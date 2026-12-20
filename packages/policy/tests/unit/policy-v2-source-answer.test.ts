import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  MemoryNonceStore,
  signSourceAnswer,
  verifySourceAnswer,
  type IssuedSourceQuery,
  type KeyLookup,
  type SignedSourceAnswer,
  type SourceAnswerMessage,
  type SourceKeyWindows,
} from "../../src/v2/sourceAnswer.js";
import { PolicyRegister, type Person } from "../../src/v2/register.js";

/**
 * The source answer contract (RFC-0023 wire protocol, version 2; D29 step 11).
 * One format: the answer, one signature entry per key. The verifier checks the
 * answer against the query Parmana issued.
 */

const NOW = new Date("2026-11-18T09:00:00.000Z");
const ISO = (ms: number) => new Date(ms).toISOString();

const ledger = generateKeyPairSync("ed25519");
const otherKey = generateKeyPairSync("ed25519");
const mlKeys = generateKeyPairSync("ml-dsa-65");

const issued: IssuedSourceQuery = {
  source: "ledger",
  signalKey: "funds",
  claim: "funds.available",
  subject: "ACC-1",
  action: "erp:pay-invoice",
  transactionId: "tx-1",
  nonce: "n-1",
  expiresAt: ISO(NOW.getTime() + 60_000),
};

function message(
  overrides: Partial<SourceAnswerMessage> = {},
): SourceAnswerMessage {
  return {
    version: 2,
    source: "ledger",
    nonce: "n-1",
    signalKey: "funds",
    claim: "funds.available",
    subject: "ACC-1",
    status: "observed",
    value: true,
    observedAt: ISO(NOW.getTime() - 1_000),
    ...overrides,
  };
}

const keyFor: KeyLookup = (source, keyId) =>
  source === "ledger" && keyId === "ledger-key-1"
    ? ledger.publicKey
    : undefined;

async function verify(
  envelope: unknown,
  opts: {
    query?: IssuedSourceQuery;
    nonces?: MemoryNonceStore;
    now?: Date;
    keyWindows?: SourceKeyWindows;
    lookup?: KeyLookup;
  } = {},
) {
  return verifySourceAnswer(envelope, opts.query ?? issued, {
    keyFor: opts.lookup ?? keyFor,
    nonces: opts.nonces ?? new MemoryNonceStore(() => NOW),
    now: opts.now ?? NOW,
    ...(opts.keyWindows !== undefined && { keyWindows: opts.keyWindows }),
  });
}

function signed(
  answer: SourceAnswerMessage = message(),
  key = ledger.privateKey,
): SignedSourceAnswer {
  return signSourceAnswer(answer, key, "ledger-key-1");
}

describe("verifySourceAnswer, version 2", () => {
  it("accepts an observed answer signed with the registered key", async () => {
    expect(await verify(signed())).toEqual({
      ok: true,
      status: "observed",
      value: true,
      observedAt: ISO(NOW.getTime() - 1_000),
    });
  });

  it("refuses an unsigned answer", async () => {
    expect(await verify({ answer: message(), signatures: [] })).toMatchObject({
      ok: false,
      code: "UNSIGNED",
    });
  });

  it("refuses an answer signed with another key", async () => {
    expect(await verify(signed(message(), otherKey.privateKey))).toMatchObject({
      ok: false,
      code: "BAD_SIGNATURE",
    });
  });

  it("refuses an answer whose value was changed after signing", async () => {
    const honest = signed();
    const altered = { ...honest, answer: { ...honest.answer, value: false } };
    expect(await verify(altered)).toMatchObject({
      ok: false,
      code: "BAD_SIGNATURE",
    });
  });

  it("refuses a signature naming a key id not registered for the source", async () => {
    const honest = signed();
    const relabelled = {
      ...honest,
      signatures: honest.signatures.map((e) => ({ ...e, keyId: "other-key" })),
    };
    expect(await verify(relabelled)).toMatchObject({
      ok: false,
      code: "UNKNOWN_KEY",
    });
  });

  it("refuses an answer from a revoked source", async () => {
    expect(await verify(signed(), { lookup: () => "revoked" })).toMatchObject({
      ok: false,
      code: "KEY_REVOKED",
    });
  });

  it("refuses an expired answer", async () => {
    expect(
      await verify(signed(message({ validUntil: ISO(NOW.getTime() - 1) }))),
    ).toMatchObject({ ok: false, code: "EXPIRED" });
  });

  it("refuses an answer observed in the future beyond the clock skew", async () => {
    expect(
      await verify(
        signed(message({ observedAt: ISO(NOW.getTime() + 300_000) })),
      ),
    ).toMatchObject({ ok: false, code: "NOT_YET_VALID" });
  });

  it("refuses an answer for a different subject, claim, signal or query", async () => {
    expect(await verify(signed(message({ subject: "ACC-2" })))).toMatchObject({
      ok: false,
      code: "QUERY_MISMATCH",
    });
    expect(await verify(signed(message({ nonce: "n-other" })))).toMatchObject({
      ok: false,
      code: "QUERY_MISMATCH",
    });
  });

  it("refuses an answer whose query has expired", async () => {
    expect(
      await verify(signed(), {
        query: { ...issued, expiresAt: ISO(NOW.getTime() - 1) },
      }),
    ).toMatchObject({ ok: false, code: "EXPIRED" });
  });

  it("refuses a replayed answer, but accepts it the first time", async () => {
    const nonces = new MemoryNonceStore(() => NOW);
    expect((await verify(signed(), { nonces })).ok).toBe(true);
    expect(await verify(signed(), { nonces })).toMatchObject({
      ok: false,
      code: "REPLAYED",
    });
  });

  it("does not use up a nonce on an answer refused for another reason", async () => {
    const nonces = new MemoryNonceStore(() => NOW);
    const bad = signed(message({ value: false }), otherKey.privateKey);
    expect((await verify(bad, { nonces })).ok).toBe(false);
    expect((await verify(signed(), { nonces })).ok).toBe(true);
  });

  it("reports a not_found answer as a verified status, without a value", async () => {
    const result = await verify(
      signed(
        message({
          status: "not_found",
          value: undefined,
          observedAt: undefined,
          reason: "no such account",
        }),
      ),
    );
    expect(result).toMatchObject({
      ok: true,
      status: "not_found",
      reason: "no such account",
    });
  });

  it("refuses an incomplete answer", async () => {
    expect(
      await verify({
        answer: { version: 2 },
        signatures: [
          { algorithm: "ed25519", keyId: "ledger-key-1", signature: "x" },
        ],
      }),
    ).toMatchObject({ code: "MALFORMED" });
    expect(await verify("not an answer")).toMatchObject({ code: "MALFORMED" });
  });

  it("refuses a version other than 2", async () => {
    expect(
      await verify({
        answer: { ...message(), version: 1 },
        signatures: signed().signatures,
      }),
    ).toMatchObject({ code: "MALFORMED" });
  });

  it("refuses a key outside its window, when windows are given", async () => {
    const windows: SourceKeyWindows = {
      refusalForKey: () => "keyId is outside its validity window.",
    };
    expect(await verify(signed(), { keyWindows: windows })).toMatchObject({
      ok: false,
      code: "KEY_OUT_OF_WINDOW",
    });
  });
});

describe("verifySourceAnswer, algorithms (D29 step 11)", () => {
  const mlLookup: KeyLookup = (source, keyId) =>
    source === "ledger" && keyId === "ledger-key-1"
      ? mlKeys.publicKey
      : undefined;

  it("accepts an answer signed with an ML-DSA-65 source key, under that algorithm", async () => {
    const answer = signSourceAnswer(
      message(),
      mlKeys.privateKey,
      "ledger-key-1",
    );
    expect(answer.signatures[0]?.algorithm).toBe("ml-dsa-65");
    expect(await verify(answer, { lookup: mlLookup })).toMatchObject({
      ok: true,
      value: true,
    });
  });

  it("refuses an entry naming another algorithm than the registered key (downgrade)", async () => {
    const honest = signed();
    const downgraded = {
      ...honest,
      signatures: honest.signatures.map((e) => ({
        ...e,
        algorithm: "ml-dsa-65" as const,
      })),
    };
    expect(await verify(downgraded)).toMatchObject({
      ok: false,
      code: "WRONG_ALGORITHM",
    });
  });
});

describe("the register and the signing contract together", () => {
  const sourceOwner: Person = { id: "owner-1", roles: ["source-owner"] };
  const second: Person = { id: "second-1", roles: ["second-approver"] };

  it("verifies an answer against the key the register holds, and refuses it once the source is revoked", async () => {
    const register = new PolicyRegister(() => NOW);
    register.proposeSource(
      {
        name: "ledger",
        dataOwner: "finance",
        signer: { kind: "system" },
        keyId: "ledger-key-1",
        publicKeyPem: ledger.publicKey
          .export({ type: "spki", format: "pem" })
          .toString(),
        claims: { "funds.available": "" },
        canApprove: false,
      },
      sourceOwner,
    );
    register.approveSource("ledger", second);
    const nonces = new MemoryNonceStore(() => NOW);

    const beforeRevoke = await verify(signed(), {
      nonces,
      lookup: (s, k) => register.keyFor(s, k),
    });
    expect(beforeRevoke.ok).toBe(true);

    register.revokeSource(
      "ledger",
      { id: "parmana-1", roles: ["parmana-owner"] },
      "key exposed",
    );
    const afterRevoke = await verify(signed(), {
      nonces,
      lookup: (s, k) => register.keyFor(s, k),
    });
    expect(afterRevoke).toMatchObject({ ok: false, code: "KEY_REVOKED" });
  });
});

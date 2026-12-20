# Parmana verifier: 02. Integrate the verifier into a receiving service

This is step 2 of the verifier documentation. Step 1 ([01-setup.md](01-setup.md)) set up the verifier on a test machine. This step wires it into the service that receives execution requests, and then proves that the wiring rejects what it should.

By the end of this step, your service will:

1. Accept a request only when it carries a valid Parmana authorization.
2. Reject a replayed authorization.
3. Reject an authorization whose lifetime is longer than your policy allows.
4. Check that the action it is about to run is the action Parmana authorized.

Point 4 is not done by the verifier. It is your responsibility, and the step is easy to miss. Read section 4 before you ship.

Each command below was run on 2026-12-16 at commit `f12f432` unless it is marked **not run**.

---

## 1. Install the package

In the receiving service:

```bash
npm install @parmana/envelope-verifier
```

For Express, also install Express 5 (it is an optional peer dependency):

```bash
npm install express@^5.3.0
```

Inside this repository, the package is a workspace. Build it first with `npm run build:packages` (see step 1).

**Not run:** installing the published package from npm. The examples below use the workspace build.

---

## 2. Load Parmana's public key

The verifier needs Parmana's public key as a Node `KeyObject`. Load it from your configuration or secret manager. Do not generate a key on the receiving side, and do not fetch it on every request.

```ts
import { createPublicKey } from "node:crypto";

const publicKey = createPublicKey(process.env.PARMANA_PUBLIC_KEY_PEM!);
```

The PEM is the `publicKeyPem` value from the key endpoint described in step 1, section 7. Store it as configuration, and rotate it as you would any other trust anchor.

Fail fast if the key is missing. A verifier with no key cannot verify anything, so the service should refuse to start:

```ts
if (!process.env.PARMANA_PUBLIC_KEY_PEM) {
  throw new Error("PARMANA_PUBLIC_KEY_PEM is required");
}
```

---

## 3. Create the verifier with a persistent nonce store

Use the configuration from step 1, section 9. The nonce store must survive restarts and be shared by every instance that accepts the same authorizations. `MemoryNonceStore` is for tests only.

```ts
import { EnvelopeVerifier } from "@parmana/envelope-verifier";

const verifier = new EnvelopeVerifier({
  publicKey,
  nonceStore: myPersistentNonceStore, // e.g. Redis or a database table, see step 1 §9a
  maxTtlSeconds: 300,
});
```

`myPersistentNonceStore` is any implementation of the `NonceStore` interface exported by the package. The package itself ships only `MemoryNonceStore`. This repository has a Postgres implementation, `PostgresNonceStore` in `packages/storage/src/postgres/PostgresNonceStore.ts`. It records each nonce with a single `INSERT`, so a duplicate fails atomically across instances. Use it if your receiving service can reach the same Postgres database, or write your own for another store.

### 3a. Verify in your own code

```ts
const result = await verifier.verify(incomingAuthorization);

if (!result.valid) {
  // Reject. Log result.checks for diagnosis. Do not echo the checks to the caller.
  throw new Error("authorization rejected");
}

// Go to section 4 before you act.
```

`result.checks` contains one boolean per check: `versionSupported`, `signatureVerified`, `notExpired`, `ttlWithinPolicy` and `nonceUnseen`. `keyValid` is present only when you supply a `keyProvider`. The nonce is consumed only after the other four checks pass, so a request rejected for another reason does not use up its nonce.

### 3b. Or use the Express middleware

```ts
import express from "express";
import { requireParmanaAuthorization } from "@parmana/envelope-verifier/express";

const app = express();
app.use(express.json());

app.post("/execute", requireParmanaAuthorization(verifier), (req, res) => {
  // req.parmanaAuthorization holds the verification result.
  // Section 4 still applies here.
  res.status(200).json({ ok: true });
});
```

The middleware reads the envelope from `req.body.authorization`:

| Request                           | Response                                                    |
| --------------------------------- | ----------------------------------------------------------- |
| No `authorization` in the body    | `401` with `{"error":"authorization required"}`             |
| Invalid or replayed authorization | `403` with `{"error":"authorization invalid","checks":{…}}` |
| Valid authorization               | Calls `next()`. The handler runs.                           |

**Observed** with the workspace build, a live Express app on an ephemeral port:

```
no authorization -> 401 {"error":"authorization required"}
valid (new envelope) -> 200 {"ok":true,...}
replayed envelope    -> 403 {"error":"authorization invalid","checks":{"nonceUnseen":false,...}}
```

---

## 4. Check the action you are about to run

**This is the step that matters most, and the verifier does not do it for you.**

A valid authorization proves that Parmana's key signed a payload. That payload contains `businessTransactionHash`, which is a hash of the action's content. It does not contain the content itself. The signature covers that hash field, so the verifier confirms the hash was not altered after signing. It does not compare the hash with any action content.

So after `verify()` succeeds, you must hash the action you are about to perform and compare it with the signed value:

```ts
import { ExecutableContentHasher, CryptoBootstrap } from "@parmana/crypto";

const hasher = new ExecutableContentHasher(CryptoBootstrap.create());

const actual = await hasher.hash(actionToPerform); // the content you will execute
if (actual !== incomingAuthorization.payload.businessTransactionHash) {
  throw new Error("action does not match the authorized content");
}
```

`incomingAuthorization` is the envelope your service received. Use the same content object that the caller authorized. Do not rebuild it from the request in a different shape.

**Observed:** with a signed authorization for `{ action: "TransferFunds", parameters: { amount: 100 } }`:

- Hashing the same content gives a value equal to `payload.businessTransactionHash`.
- Hashing the same content with `amount: 999999` gives a different value.

**Why this matters.** In a scratch test, I first changed a field of the envelope's `executableContent` (a field that is not part of the envelope). The verifier still reported `valid: true`, because it does not read that field. Changing a signed field (`payload.policyVersion`) produced `valid: false`. The envelope does not carry the action content, so only a comparison against the content you execute can catch a changed action.

Note: `CryptoBootstrap.create()` requires `PARMANA_POLICY_DIR` to be set. The scratch test set it to the repository's `policies` directory. Set the same variable on the receiving service, or it will refuse to start.

---

## 5. Test the wiring before you deploy it

Your service should have tests that show each of these outcomes. Each one is a single request.

| Case                                                | Expected result                  |
| --------------------------------------------------- | -------------------------------- |
| Valid, unused authorization                         | Accepted (`valid: true`)         |
| Same authorization sent again                       | Rejected by `nonceUnseen`        |
| Authorization with a changed signed field           | Rejected by `signatureVerified`  |
| Authorization with a lifetime above `maxTtlSeconds` | Rejected by `ttlWithinPolicy`    |
| Expired authorization                               | Rejected by `notExpired`         |
| Valid authorization, changed action content         | Rejected by your section 4 check |
| No authorization in the request                     | `401`                            |

The last row is the one most often left out. Test it with the action your service actually runs.

Run the checks against your persistent nonce store, not the in-memory one. A replay test that passes on `MemoryNonceStore` does not prove anything after a restart.

---

## 6. Checklist

- [ ] Package installed, and Express `^5.3.0` installed if you use the middleware.
- [ ] Parmana's public key loaded from configuration. The service refuses to start without it.
- [ ] Persistent `NonceStore` in place, shared by every instance that accepts these authorizations.
- [ ] `maxTtlSeconds` set deliberately (default `300`).
- [ ] `verify()` result checked before any action runs.
- [ ] Action content hashed with `ExecutableContentHasher` and compared to `businessTransactionHash` (section 4).
- [ ] `PARMANA_POLICY_DIR` set on the receiving service.
- [ ] Tests cover the seven cases in section 5, against the persistent store.

---

## What was run for this page

| Check                                                    | Result                                                                                      |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Verifier accepts a fresh authorization                   | `valid: true`                                                                               |
| Same authorization again                                 | `valid: false`, `nonceUnseen: false`                                                        |
| Changed signed field (`policyVersion`)                   | `valid: false`                                                                              |
| Changed field outside the envelope (`executableContent`) | `valid: true`. Expected: the verifier does not read it. Section 4 covers this.              |
| Lifetime 3600 s with `maxTtlSeconds: 300`                | `valid: false`, `ttlWithinPolicy` not satisfied                                             |
| Express: no body                                         | `401`                                                                                       |
| Express: fresh authorization                             | `200`                                                                                       |
| Express: replayed authorization                          | `403`, `nonceUnseen: false`                                                                 |
| `ExecutableContentHasher`: same content                  | matches `businessTransactionHash`                                                           |
| `ExecutableContentHasher`: changed content               | does not match                                                                              |
| `PostgresNonceStore` against the local test database     | **not run** (reviewed by reading the source; it implements the same `NonceStore` interface) |
| Published `@parmana/envelope-verifier` from npm          | **not run**                                                                                 |

## Open items

- `PostgresNonceStore` has not been exercised from a receiving service in this step. Its own tests and a replay test against it belong in step 3.
- The section 4 content check sits outside the verifier. Consider whether it belongs in the verifier API, and raise that with the owner before changing the package.

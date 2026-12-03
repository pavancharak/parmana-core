# Changelog

This file records user-visible changes by version. Entries before this file
existed are in the git history.

## [Unreleased]

- **Key validity windows (decision D30, phase 1).** An optional `key-validity.json` in the key directory gives each verification key a `validFrom`, an exclusive `validUntil`, its algorithm and a `compromised` flag. When the file is present, every signature entry on a trust record must name a listed key, match its algorithm, and fall in its window, or the record is refused. A malformed file stops the process at startup. Without the file, verification is unchanged.
- **Offline verification applies the same windows (decision D30, phase 2).** `verifyExecutionTrustRecordOffline` takes an optional `keyValidity` input. When given, each signature must name a listed, non-compromised key whose algorithm matches and whose window covers the record's creation, and every key valid at creation must have signed. Without the input, behaviour is unchanged.
- **The windows file must be signed.** When `key-validity.json` is present, the process also needs `key-validity.json.sig`, a detached Ed25519 signature over the file's exact bytes, made by the key named in `PARMANA_KEY_VALIDITY_PUBLIC_KEY_FILE`. The process refuses to start if that variable is unset, the signature is missing, or it does not verify. The pinned key must live outside the key directory.
- **Records signed under a retired algorithm can be verified (decision D30, phase 1b).** When `key-validity.json` is present, each signature entry is verified under its own algorithm, so an entry for a retired ML-DSA-65 key is checked while that key's window covers the record. Every key valid at the record's creation must have signed it; removing such an entry refuses the record. A record with no entries, or with two entries for one algorithm, is refused.
- **The approval-needed event carries the full request.** `approval.needed` now includes a `request` object with the
  action, the target and every parameter. An approval is bound to all of them, so an approver needs them to sign.
  Parameters are sent to the configured endpoint, so use an endpoint you control over HTTPS.
- **Approvals are bound to the full request.** An approval now carries a SHA-256 digest of the action, the target
  and every parameter the approver reviewed. Changing any of them after signing makes the approval invalid. Approvals
  issued before this change (version 1) are refused: sign them again. The approver tools take the reviewed request:
  `sign_approval(request_facts=...)` in Python, `requestFacts` in TypeScript, and `--request-file` in
  `scripts/sign-approval.ts`. `approval_request_digest` and `approvalRequestDigest` return the digest.
- **Plain HTTP can be refused.** `PARMANA_REQUIRE_HTTPS=true` makes the API return `403` for requests that did not arrive
  over HTTPS, except `/health` and `/ready`. The local Docker setup keeps it `false`.
- **Security headers** are sent on every response. See [Secure deployment](docs/site/self-hosted/secure-deployment.mdx).
- Refusal Records are no longer lost when their write fails. The refusal's
  inputs are saved to a durable outbox (`refusal_record_outbox`), and a timer
  writes the record later (`PARMANA_REFUSAL_OUTBOX_SECONDS`, default 30). A
  refusal still takes effect whether or not its record is written at the time.
  The one remaining gap: if the database itself is unreachable when a refusal
  happens, neither the record nor the outbox entry can be written. That case is
  logged as `refusal_record_outbox_enqueue_failed`.

- Local mode is now explicit. Replay-nonce storage, execution intents, signing
  readiness and caller-auth disabling relax only when `PARMANA_LOCAL_MODE=true`
  and `NODE_ENV` is exactly `test` or `development`. `NODE_ENV` alone no longer
  relaxes any check, and the flag under any other `NODE_ENV` stops startup.
- The built-in `test-fixture` connector identity is trusted only in local mode.
- External connector identities are trusted only by the authenticator scoped to
  the identity of their own active registration. The identity form alone is no
  longer trusted, and `ExternalConnectorAwareRegistry.get()` returns built-in
  connectors only, so a revoked external connector is reachable only through the
  active-registration check.
- Gateway attestations carry `expiresAt` (60 seconds from issue). The verifier
  refuses an attestation at or after that instant.

## [4.1.1]

- Added the Production Readiness Gate: a strict, fail-closed release gate
  (`production-readiness/`, `.github/workflows/production-readiness.yml`).
- Documented `PARMANA_DATABASE_CA_FILE` in `.env.example`.

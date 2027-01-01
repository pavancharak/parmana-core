# Changelog

This file records user-visible changes by version. Entries before this file
existed are in the git history.

## [Unreleased]

## [6.0.10]

- **Release conditions are typed in the shared checker.** `@parmana/envelope-verifier` exports `ReleaseCondition` and checks each condition's shape (`signalKey`, `source`, `claim`, `subject`, `value`, `validUntil`) when a release is verified. The executor no longer casts conditions. The signature covers them already, so the signing format is unchanged.

## [6.0.8]

- **Released external-release key ids are shared.** `@parmana/shared` exports `ReleaseSigningKeyIds` (`default`, `alias/parmana-prod`), the key ids external releases are signed with. The executor can import this list instead of keeping its own copy, which had drifted and refused every production release. No change to the signing or verification format.

## [6.0.7]

- **SDK: refund parameter schema (for the next `@parmana/sdk` release).** Exports `PAYMENTS_REFUND_CAPABILITY`, `PAYMENTS_REFUND_PARAMETER_SCHEMA` (`amount`: positive whole paise, max 100000000) and the `ParameterSchema` and `ParameterSpec` types, for the Razorpay connector's bootstrap map (ACC-D3). Additive; no existing export changed. The version is set by the release, which moves the whole release train together.
- **Connector gateway checks use the request's attestation (fix).** A connector checked a gateway attestation that was minted once, at registration. Attestations expire after 60 seconds, so connector calls were refused about a minute after startup. The check now uses the attestation minted for each request. `GatewayConnectorRegistration` no longer takes `gatewayAuthentication`, and `SecureConnector.execute` takes the request's attestation as a second argument. Migrate connector registrations by removing the field.
- **Connector calls send an Idempotency-Key, and startup checks outcome settlement.** The HTTP connector paths send the authorization nonce as `Idempotency-Key`, so a receiver that honours the header does not apply the effect twice. Startup fails if a statically registered connector has no outcome resolver and is not listed in `NO_EXTERNAL_EFFECT_CONNECTORS`. No connector has a resolver yet, so in-flight outcomes are still settled by a person.
- **Cumulative grant caps (gap 3).** An authority grant may set `cumulativeMax`, a running total per grant or per UTC day (`cumulativeWindow: "day"`). A request's share is reserved only when it is released. In PostgreSQL the totals are shared across processes, and a missing or failing ledger fails closed (`AUTHORITY_UNCLEAR`). The inbound routes refuse grants that set a cumulative cap. Caps are enforced only after the migrations `20261207120000` and `20261208120000` are applied.
- **Approval screen separation (gap 1).** The approval view shows the values Parmana established apart from missing or untrusted fields. The requester's reason sits in its own block marked untrusted, and the digest covers it.
- **Context digest (gap 2).** `intent.contextDigest` (SHA-256 hex) is validated, signed into the authorization, and copied into each execution's correspondence record. The offline correspondence check fails a record that omits, changes, or invents the digest, and its report shows the digest. The check confirms agreement with what was signed. It does not confirm the context was accurate or complete.

## [6.0.4]

- **The Python packages are published by the release workflow.** The `publish-pypi` job uploads `parmana` and `parmana-connector-sdk` from the same build as npm, using PyPI trusted publishing. No PyPI token is stored. 6.0.3 was uploaded by hand; 6.0.4 is the first release published to PyPI this way.

## [6.0.3]

- **The npm packages declare their repository.** The publish step of 6.0.2 failed on its first package: npm's provenance check needs `repository` in each `package.json` to match this repository, and none had it. Each package now declares `repository`, with its folder. 6.0.2 is not on npm or PyPI. 6.0.3 is the first 6.x version on npm and PyPI, and the first published through the workflow.

## [6.0.2]

- **The release workflow publishes the npm packages again.** The publish step in 6.0.1 read `release-dist/` as a GitHub shorthand, so the first package failed before anything was published. The path is now `./release-dist/`. 6.0.1 is not on npm or PyPI. 6.0.2 did not publish either: see 6.0.3.

## [6.0.1]

- **The envelope verifier no longer ships its TypeScript build cache.** `@parmana/envelope-verifier` wrote `dist/.tsbuildinfo` into its package, so its tarball depended on the machine that built it. The cache now sits outside `dist/` and is not packed. The release workflow refuses to build a package that contains one. The code is unchanged.
- **The npm packages are published by the release workflow.** Each package is published from the same files the build checked, with npm provenance. PyPI publishing is unchanged.

## [6.0.0]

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

- **Tier 1 automatic approval (off by default).** An action can be approved automatically only when maker-checker enables it for that action. A kill switch covers v2 approvals (#877).
- **Hash algorithm in trust records.** Execution trust records carry `hashAlgorithm`, and schema v3 is complete (D28, #880, #881).
- **Production Readiness Gate.** A strict, fail-closed release gate with eight checks (#768, #831, #829, #828, #834).
- **Production migration workflow.** Plan and apply are separate jobs, and a backup is taken before apply. A read-only database role and a daily credential-expiry check are included (#836, #827, #852, #853, #854).
- **Policy `payment-refund` 1.0.0** for maker-checker approval. It is not yet bound (#791).
- **Conformance vectors** generated from the signing code (RFC-0033 phase 1, #812).
- **Policy verdicts** name their method and report evidence completeness (R3, #779).
- **Signal freshness fails closed** (G-149, #777).
- **Approval records** record the approving key (#859).
- **Signing hardening, outbound controls and no-network tests** (#874).
- **CLI image** installs from a locked package set (#886).
- **Readiness engine** is pinned to a release tag (PRG-D7, #834).
- **Security:** replaced native `re2` with pure-JS `re2js` (#878); overrode `tar` to 8.1.2 (#884); cleared code-scanning findings (#885); a nonce named twice in one inbound decision is refused (#808); GitHub OIDC for the kill-switch probe, off by default (#809).

## [4.1.1]

- Added the Production Readiness Gate: a strict, fail-closed release gate
  (`production-readiness/`, `.github/workflows/production-readiness.yml`).
- Documented `PARMANA_DATABASE_CA_FILE` in `.env.example`.

# Offline verifier: `@parmana/verifier` and `parmana-verifier`

[SDKs](README.md) · [Evidence verification](../security/evidence-verification.md) · [TypeScript SDK](typescript.md) · [Python SDK](python.md)

Use this when you need to check an Execution Trust Record **without trusting the Parmana server and without the Parmana SDK**: an auditor, a regulator, a second team, or a CI job. It needs a record file, a trust file that lists the public keys you accept, and a detached signature on that trust file. It makes no network calls and has no dependencies.

|          |                                                                                                                                                |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Packages | `@parmana/verifier` (npm, 6.0.0) · `parmana-verifier` (PyPI, 6.0.0)                                                                            |
| Command  | `parmana-verify` (npm). The Python package runs as `python -m parmana_verifier`, with the same arguments and output.                           |
| Runtime  | Node.js 24 or later (npm). Python with `cryptography` 48 or later for ML-DSA-65 (PyPI)                                                         |
| Status   | **Implemented.** Checked against the published 6.0.0 packages with the test records described under [Verified behaviour](#verified-behaviour). |

## Install

```bash
npm install -g @parmana/verifier@6.0.0     # or run without installing: npx @parmana/verifier@6.0.0 ...
pip install "parmana-verifier==6.0.0"
```

Running the command with `--help` prints its usage and exits with code 2, which is its usage code.

## Usage

```bash
parmana-verify <proof.json> <trust.json> --trust-anchor <public-key.pem>   # verify a record
parmana-verify key-fingerprint <public-key.pem>                           # print the sha256 fingerprint to pin
```

`proof.json` is the Execution Trust Record. `trust.json` is the trust set. `--trust-anchor` is the Ed25519 public key that signed the trust file. The trust file is trusted only when `trust.json.sig`, next to it, verifies against that key.

`--unsigned-trust` skips the trust-file signature check. It is for local tests only, and the output reports `trustSigned: false`.

Exit codes: `0` valid, `1` invalid (the reasons are in the output), `2` usage error, a missing or unreadable file, invalid JSON, a trust file that is unsigned or whose signature does not verify, or a trust file that sets a removed legacy flag.

The output is one line of JSON:

```json
{
  "valid": true,
  "errors": [],
  "checks": { "trustRecordHash": true, "signatures": true },
  "trustSigned": true,
  "correspondence": { "status": "not_checked", "executions": [] }
}
```

- `valid`: `true` only if every check that ran passed.
- `errors`: a list of plain-text reasons, empty when valid.
- `checks.trustRecordHash`: whether the hash matched the six canonical fields.
- `checks.signatures`: whether the record's signatures passed, including the hybrid rules and the downgrade guard. A hybrid record has two entries; a single-signature record has one.
- `trustSigned`: whether the trust file's signature verified against the trust anchor.
- `correspondence`: whether what was dispatched matches what was authorized. It does not change `valid` or the exit code. Read it with `valid`.

## The trust file

```json
{
  "keys": [
    {
      "keyId": "default",
      "algorithm": "ed25519",
      "publicKeyPem": "-----BEGIN PUBLIC KEY-----\n…\n-----END PUBLIC KEY-----\n",
      "fingerprint": "sha256:<64 hex digits>",
      "validFrom": "2026-01-01T00:00:00.000Z",
      "validUntil": null,
      "compromised": false
    }
  ],
  "hybridRequiredFrom": "2026-11-01T00:00:00Z"
}
```

| Field                            | Meaning                                                                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `keys[].keyId`                   | The key id the record names in its signature.                                                                                               |
| `keys[].algorithm`               | `ed25519` or `ml-dsa-65` (ML-DSA-65). Must match the record's signature algorithm.                                                          |
| `keys[].publicKeyPem`            | The public key.                                                                                                                             |
| `keys[].fingerprint`             | The SHA-256 of the key's SPKI DER encoding, `sha256:` plus 64 hex digits. The verifier refuses a key whose PEM does not hash to this value. |
| `keys[].validFrom`, `validUntil` | The key is used only for records created in this window. `validUntil` may be `null`.                                                        |
| `keys[].compromised`             | `true` rejects every signature this key made, whatever the timestamp.                                                                       |
| `hybridRequiredFrom`             | A UTC instant. Records created at or after it must carry a valid hybrid envelope.                                                           |

The trust file must be signed. Sign its exact bytes with the Ed25519 key that matches the trust anchor, and save the raw signature as `trust.json.sig`. The steps are in [Evidence verification](../security/evidence-verification.md#step-2-pin-the-keys-you-trust).

The full format is in the verifier repository's `docs/FORMAT.md`.

### Pin the key

A signature proves only that the holder of a key made it. Before you trust a key, get its PEM and its fingerprint from the operator through a second channel, then compare:

```bash
parmana-verify key-fingerprint operator-public-key.pem
# sha256:…  ← compare character by character with the value the operator gave you
```

Only add the key to your trust file once the two match.

### Why a record can be refused

The verifier accepts only schema version 3 records (decision D24). A schema 2 or unversioned record is refused before any signature is read. The legacy trust-file settings `allowLegacyV2` and `allowLegacyOnly` were removed, so a trust file that still sets either one is a read error (exit 2).

A trust file that is not signed, or whose signature does not verify, is refused with exit 2 and a message that names the anchor. Use `--unsigned-trust` only for local tests.

## Verified behaviour

These results come from running the published `@parmana/verifier@6.0.0` and `parmana-verifier==6.0.0` packages on schema 3 test records from the verifier repository. The trust files were signed with a test anchor for the run.

| Input                                                                | Result                                                                         |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Hybrid record (ed25519 + ml-dsa-65), signed trust file, anchor given | `valid: true`, exit 0                                                          |
| The same hybrid record with one covered field changed                | `valid: false`, `trustRecordHash mismatch`, both signature checks fail, exit 1 |
| Single-signature schema 3 record, signed trust file, anchor given    | `valid: true`, exit 0                                                          |
| Hybrid record, with the anchor given but no `trust.json.sig`         | exit 2, `trust.json.sig is missing or unreadable`                              |
| `key-fingerprint` on a PEM public key                                | prints `sha256:…`, exit 0                                                      |

The Node and Python packages gave the same JSON and exit codes on the same inputs.

## Use it from code

The SDKs have the same check built in. Use the SDK function when your code already depends on the SDK. Use the standalone verifier when it must not depend on Parmana code.

- TypeScript: `verifyExecutionTrustRecordOffline(record, publicKeys)` from `@parmana/sdk`.
- Python: `verify_execution_trust_record_offline(record, public_keys)` from `parmana.crypto`.

The SDK functions report `valid` and `coverage`, but they do not apply the standalone verifier's refuse-by-default rule and do not require a signed trust file. Check `coverage` in your code. See [Evidence verification](../security/evidence-verification.md).

## Limits

- The verifier checks what the record says and what the keys you trust signed. It does not check that the business action happened, or that the connector did what the record says. Use the correspondence report and the connector's own records for that.
- The check of an embedded execution authorization's signature (decision D29, and the downgrade guard of D30 for version 2) is in the verifier's unreleased changes, not in the published version. Approvals, step-up authorizations and source answers are not checked offline.
- The verifier cannot tell you that a key is authentic. The fingerprint check does that, and only if you compare against a value from a source you trust.
- Post-quantum (`ml-dsa-65`) verification needs Node.js 24 with OpenSSL 3.5 or later. On an older runtime the record is reported invalid, with the reason, and the command exits 1. It does not crash.

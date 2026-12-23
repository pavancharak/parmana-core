"""
Standalone, offline verification of an Execution Trust Record.

Python counterpart to packages/crypto/src/OfflineVerifier.ts (PQC
audit RED-1, docs/internal/VERIFICATION-GAPS.md) -- proves the canonical
serialization algorithm and Ed25519 verification are independently
reproducible in a second language, not just documented as "should be
portable." Zero network calls, zero disk reads (beyond files the
caller explicitly passes in), zero environment variables.

Large records (over 4096 bytes of canonical content) may have been
signed by AWS KMS as a fixed size commitment, because KMS caps a raw
Ed25519 message at 4096 bytes. This module accepts a raw signature for
any record, and additionally accepts the commitment form for a record
over that limit (see docs/internal/adr/ADR-0010). A commitment signature over a
record at or below the limit is rejected.

A hybrid-signed record's `signatures` array (one Ed25519 entry and one
ML-DSA-65 entry, `ml-dsa-65`) is verified over the message for its schema
version. Version 3 (whole-record) covers every top-level field except the
signatures, the schema version, `verifications` and `receipts`. Verifying
ML-DSA-65 needs `cryptography` 48.0.0 or later. Version 47.0.0 has the
`mldsa` class but cannot load an ML-DSA-65 public key from PEM, so a hybrid
record fails under it.
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass, field, is_dataclass
from typing import Any, cast

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from cryptography.hazmat.primitives.asymmetric.mldsa import MLDSA65PublicKey
from cryptography.hazmat.primitives.hashes import SHA256, Hash
from cryptography.hazmat.primitives.serialization import load_pem_public_key

from .canonical import canonical_serialize


def _as_json(value: Any) -> dict[str, Any]:
    """
    Accept either the plain dict of a JSON response or file, or the SDK's
    own decoded model (ExecutionTrustRecord, ExecutionIntent). A decoded
    model is turned back into the exact JSON the server sent, which it
    keeps from decoding, including any explicit `null` (G-85). A model built
    by hand is encoded from its fields: camelCase keys, unset optional
    fields left out, and timestamps in JavaScript's toISOString() form.
    """

    if is_dataclass(value) and not isinstance(value, type):
        from parmana.serialization import encode

        return cast("dict[str, Any]", encode(value))
    return cast("dict[str, Any]", value)


# Algorithms the signature checks and the intent verifier accept. Each
# is checked against the key's own type, so a label cannot downgrade a key.
_SUPPORTED_ALGORITHMS = {"ed25519", "ml-dsa-65"}

# Schema versions, mirroring packages/crypto/src/ExecutionTrustRecordCanonicalView.ts.
_WHOLE_RECORD_SCHEMA_VERSION = 3

# Top-level fields a schema version 3 message does not cover (attached after
# signing, or the signatures themselves).
_WHOLE_RECORD_EXCLUDED_FIELDS = (
    "signature",
    "signatures",
    "schemaVersion",
    "verifications",
    "receipts",
)

# Large message commitment (v1), mirroring packages/crypto/src/
# SignatureCommitment.ts. AWS KMS caps a raw Ed25519 message at 4096
# bytes, so the KMS signer signs a longer message as a fixed size
# commitment: the prefix below followed by the SHA-512 digest of the
# message. The scheme depends only on message length, so no marker is
# stored on the record. A message at or below the limit must verify
# raw. A longer message verifies either raw (a local key signed it
# directly) or as a commitment. A commitment signature over a message at
# or below the limit is not accepted.
_KMS_RAW_MESSAGE_LIMIT_BYTES = 4096
_COMMITMENT_PREFIX = b"PARMANA-ED25519-LARGE-MESSAGE-V1\x00"


def _commitment_message(message: bytes) -> bytes:
    return _COMMITMENT_PREFIX + hashlib.sha512(message).digest()


def _verify_ed25519_with_commitment(
    public_key: Ed25519PublicKey, signature: bytes, message: bytes
) -> None:
    """Raises InvalidSignature unless the signature is valid for `message`."""

    try:
        public_key.verify(signature, message)
        return
    except InvalidSignature:
        if len(message) <= _KMS_RAW_MESSAGE_LIMIT_BYTES:
            raise

    public_key.verify(signature, _commitment_message(message))


def _hybrid_message(record: dict[str, Any], schema_version: int) -> bytes:
    """
    The message a hybrid `signatures` entry signs, mirroring
    hybridSignedCanonicalView() in ExecutionTrustRecordCanonicalView.ts:
    version 3 covers every top-level field except the excluded ones, and
    any other version covers the fixed canonical fields. The schema version
    is always part of the message.
    """

    if schema_version == _WHOLE_RECORD_SCHEMA_VERSION:
        covered = {
            k: v for k, v in record.items() if k not in _WHOLE_RECORD_EXCLUDED_FIELDS
        }
        return canonical_serialize({**covered, "schemaVersion": schema_version})

    return canonical_serialize(
        {**_canonical_execution_trust_record(record), "schemaVersion": schema_version}
    )


def _canonical_execution_trust_record(record: dict[str, Any]) -> dict[str, Any]:
    """
    Mirrors ExecutionTrustRecordCanonicalView.ts's
    canonicalExecutionTrustRecord() field-for-field. A field absent
    from `record` (e.g. no `authorization`) is simply omitted here,
    the same as CanonicalSerializer.ts dropping an undefined key via
    JSON.stringify.
    """

    fields_in_order = (
        "trustRecordId",
        "businessTransactionId",
        "transaction",
        "authorization",
        "executions",
        "createdAt",
    )

    return {key: record[key] for key in fields_in_order if key in record}


@dataclass(frozen=True)
class OfflineVerificationResult:
    valid: bool
    hash_valid: bool
    algorithms_checked: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    # Whether the trust record's signatures array verifies. Set for trust records only.
    hybrid_signatures_valid: bool | None = None


def verify_execution_trust_record_offline(
    trust_record: Any,
    public_keys: dict[str, str],
    *,
    hybrid_required_from: str | None = None,
    key_validity: dict[str, dict[str, Any]] | None = None,
) -> OfflineVerificationResult:
    """
    `trust_record` is a plain dict, exactly as `json.load()` would
    produce from a Trust Record JSON file or API response body, or the
    ExecutionTrustRecord that `client.trust_record()` returns.
    `public_keys` maps keyId -> PEM-encoded public key text.

    Schema version 3 only (decision D24): the signatures array covers the
    whole record. A record with one valid entry is accepted, unless it was
    created at or after `hybrid_required_from` (ADR-0016), where both hybrid
    entries are required. The record must also name its hash as `hashAlgorithm`
    set to `sha256` (decision D28), or it is refused.
    """

    trust_record = _as_json(trust_record)

    errors: list[str] = []
    algorithms_checked: list[str] = []

    canonical = _canonical_execution_trust_record(trust_record)
    digest = Hash(SHA256())
    digest.update(canonical_serialize(canonical))
    expected_hash = digest.finalize().hex()

    hash_valid = expected_hash == trust_record.get("trustRecordHash")

    if not hash_valid:
        errors.append(
            f"trustRecordHash mismatch: expected {expected_hash}, "
            f"got {trust_record.get('trustRecordHash')}."
        )

    schema_version = trust_record.get("schemaVersion")
    entries = trust_record.get("signatures")
    hybrid_valid = False

    if schema_version != _WHOLE_RECORD_SCHEMA_VERSION:
        errors.append(
            f"unsupported schemaVersion {schema_version}: only schemaVersion 3 "
            "is accepted (decision D24)."
        )
    elif entries is None:
        errors.append(
            "schemaVersion 3 record has no signatures array: a whole-record "
            "signature is required."
        )
    else:
        hybrid_valid = _verify_envelope(
            entries,
            _hybrid_message(trust_record, _WHOLE_RECORD_SCHEMA_VERSION),
            public_keys,
            algorithms_checked,
            errors,
        )

    # From the cutover on, both hybrid signatures are required.
    if hybrid_required_from is not None and _is_at_or_after_cutover(
        trust_record.get("createdAt"), hybrid_required_from
    ):
        count = len(entries) if isinstance(entries, list) else 0
        if hybrid_valid and count != 2:
            errors.append(
                f"record created at or after hybridRequiredFrom "
                f"({hybrid_required_from}) must carry both hybrid signatures."
            )
            hybrid_valid = False

    # Decision D30, as in OfflineVerifier.ts: with key windows supplied, each entry
    # must name a valid, non-compromised key, and every key valid at createdAt must
    # have signed (downgrade guard).
    if key_validity is not None and hybrid_valid and isinstance(entries, list):
        hybrid_valid = _check_key_validity(
            entries, trust_record.get("createdAt"), key_validity, errors
        )

    return OfflineVerificationResult(
        valid=hash_valid and hybrid_valid,
        hash_valid=hash_valid,
        algorithms_checked=algorithms_checked,
        errors=errors,
        hybrid_signatures_valid=hybrid_valid,
    )


def _parse_instant(value: Any) -> float | None:
    """Milliseconds since the epoch for an ISO 8601 string, or None (Date.parse)."""
    from datetime import datetime, timezone

    if not isinstance(value, str):
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.timestamp() * 1000.0


def _in_key_window(window: dict[str, Any], created_ms: float) -> bool:
    """validFrom inclusive, validUntil exclusive; a null validUntil is open-ended."""
    valid_from = _parse_instant(window.get("validFrom"))
    if valid_from is None or created_ms < valid_from:
        return False
    if window.get("validUntil") is None:
        return True
    valid_until = _parse_instant(window.get("validUntil"))
    return valid_until is not None and created_ms < valid_until


def _check_key_validity(
    entries: list[Any],
    created_at: Any,
    windows: dict[str, dict[str, Any]],
    errors: list[str],
) -> bool:
    created_ms = _parse_instant(created_at)
    if created_ms is None:
        errors.append(
            "createdAt does not parse; key validity cannot be checked (decision D30)."
        )
        return False

    all_valid = True
    signed_by: set[str] = set()
    for entry in entries:
        key_id = entry.get("keyId")
        window = windows.get(key_id) if isinstance(key_id, str) else None
        if window is None:
            errors.append(f'keyId "{key_id}" has no key validity window.')
            all_valid = False
        elif window.get("compromised") is True:
            errors.append(f'keyId "{key_id}" is marked compromised.')
            all_valid = False
        elif window.get("algorithm") != entry.get("algorithm"):
            errors.append(
                f'keyId "{key_id}" is windowed for {window.get("algorithm")}, '
                f'not {entry.get("algorithm")}.'
            )
            all_valid = False
        elif not _in_key_window(window, created_ms):
            errors.append(
                f'keyId "{key_id}" was not valid when the record was created.'
            )
            all_valid = False
        else:
            signed_by.add(key_id)

    for key_id, window in windows.items():
        if (
            window.get("compromised") is not True
            and _in_key_window(window, created_ms)
            and key_id not in signed_by
        ):
            errors.append(
                f'keyId "{key_id}" was valid when the record was created '
                "but did not sign it."
            )
            all_valid = False
    return all_valid


def _is_at_or_after_cutover(created_at: Any, cutover: str) -> bool:
    """True when createdAt is at or after the cutover.

    The cutover instant itself is included.
    """
    from datetime import datetime

    if not isinstance(created_at, str):
        return False
    try:
        created = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
        threshold = datetime.fromisoformat(cutover.replace("Z", "+00:00"))
    except ValueError:
        return False
    return created >= threshold


def _verify_envelope(
    entries: Any,
    message: bytes,
    public_keys: dict[str, str],
    algorithms_checked: list[str],
    errors: list[str],
) -> bool:
    """
    Verifies a schema version 3 `signatures` array (decision D24): one or two
    entries, each for an algorithm this verifier supports (ed25519 or ml-dsa-65),
    no algorithm repeated, and every entry verifying over `message` with the key
    its keyId names. Any other shape is a failure.
    """

    if not isinstance(entries, list) or not all(isinstance(e, dict) for e in entries):
        errors.append("malformed signatures: expected a list of entries.")
        return False

    if not 1 <= len(entries) <= 2:
        errors.append(f"signatures must have one or two entries, got {len(entries)}.")
        return False

    names = [entry.get("algorithm") for entry in entries]
    if any(name not in ("ed25519", "ml-dsa-65") for name in names) or len(
        set(names)
    ) != len(names):
        errors.append(
            "signatures must name each algorithm at most once, from ed25519 and "
            f"ml-dsa-65, got {names}."
        )
        return False

    all_valid = True
    for entry in entries:
        algorithm = entry.get("algorithm")
        key_id = entry.get("keyId")
        value = entry.get("signature", entry.get("value"))
        algorithms_checked.append(str(algorithm))

        if key_id not in public_keys:
            errors.append(f'no public key supplied for keyId "{key_id}".')
            all_valid = False
            continue

        try:
            import base64

            public_key = load_pem_public_key(public_keys[key_id].encode("utf-8"))
            signature_bytes = base64.b64decode(value)

            if algorithm == "ed25519":
                if not isinstance(public_key, Ed25519PublicKey):
                    raise ValueError("supplied public key is not an Ed25519 key")
                _verify_ed25519_with_commitment(public_key, signature_bytes, message)
            else:
                if not isinstance(public_key, MLDSA65PublicKey):
                    raise ValueError("supplied public key is not an ML-DSA-65 key")
                public_key.verify(signature_bytes, message)
        except InvalidSignature:
            errors.append(
                f'signature verification failed for keyId "{key_id}" ({algorithm}).'
            )
            all_valid = False
        except Exception as error:  # noqa: BLE001 -- reported, not swallowed
            errors.append(f'error verifying keyId "{key_id}" ({algorithm}): {error}')
            all_valid = False

    return all_valid


def _canonical_execution_intent(intent: dict[str, Any]) -> dict[str, Any]:
    """
    Mirrors packages/crypto/src/ExecutionIntentCanonicalView.ts's
    canonicalExecutionIntent() field for field (ADR-0012). The signature covers
    exactly these fields, never `intentHash` or `signature`. A field absent
    from `intent` (an optional one that was never set) is omitted, the same as
    CanonicalSerializer.ts dropping an undefined key.
    """

    fields_in_order = (
        "intentId",
        "businessTransactionId",
        "decisionId",
        "authorizationId",
        "policyName",
        "policyVersion",
        "policyContentHash",
        "signalsHash",
        "businessTransactionHash",
        "action",
        "target",
        "submittedBy",
        "grantedCapability",
        "createdAt",
    )

    return {key: intent[key] for key in fields_in_order if key in intent}


def verify_execution_intent_offline(
    intent: Any,
    public_keys: dict[str, str],
) -> OfflineVerificationResult:
    """
    Python counterpart to verifyExecutionIntentOffline() in
    packages/crypto/src/OfflineVerifier.ts (ADR-0012). No network call, no
    database, no environment variable: only the intent and the public key(s).

    `intent` is a plain dict, exactly as `json.load()` would produce from the
    `intent` field of GET /execution-intents/:id, or the ExecutionIntent at
    `client.execution_intent(id).intent`. `public_keys` maps keyId to
    PEM-encoded public key text.

    A valid result proves the intent was signed by the holder of that key and
    has not been altered. It does NOT prove the action was released, or what its
    result was: an intent is written BEFORE release.
    """

    intent = _as_json(intent)

    errors: list[str] = []
    algorithms_checked: list[str] = []

    canonical = _canonical_execution_intent(intent)
    digest = Hash(SHA256())
    digest.update(canonical_serialize(canonical))
    expected_hash = digest.finalize().hex()

    hash_valid = expected_hash == intent.get("intentHash")

    if not hash_valid:
        errors.append(
            f"intentHash mismatch: expected {expected_hash}, "
            f"got {intent.get('intentHash')}."
        )

    signature_field = intent.get("signature") or {}
    algorithm = signature_field.get("algorithm")
    key_id = signature_field.get("keyId")
    signature_value = signature_field.get("value")

    signature_valid = False

    if algorithm not in _SUPPORTED_ALGORITHMS:
        errors.append(f"unsupported algorithm: {algorithm}.")
    elif key_id not in public_keys:
        errors.append(f'no public key supplied for keyId "{key_id}".')
    else:
        algorithms_checked.append(algorithm)

        try:
            public_key = load_pem_public_key(public_keys[key_id].encode("utf-8"))

            if not isinstance(signature_value, str):
                raise ValueError("signature.value is missing or not a string")

            import base64

            signature_bytes = base64.b64decode(signature_value)
            message = canonical_serialize(canonical)

            if algorithm == "ed25519":
                if not isinstance(public_key, Ed25519PublicKey):
                    raise ValueError("supplied public key is not an Ed25519 key")
                _verify_ed25519_with_commitment(public_key, signature_bytes, message)
            else:
                if not isinstance(public_key, MLDSA65PublicKey):
                    raise ValueError("supplied public key is not an ML-DSA-65 key")
                public_key.verify(signature_bytes, message)
            signature_valid = True
        except InvalidSignature:
            errors.append(
                f'signature verification failed for keyId "{key_id}" ({algorithm}).'
            )
        except Exception as error:  # noqa: BLE001 -- reported, not swallowed
            errors.append(f'error verifying keyId "{key_id}" ({algorithm}): {error}')

    return OfflineVerificationResult(
        valid=hash_valid and signature_valid,
        hash_valid=hash_valid,
        algorithms_checked=algorithms_checked,
        errors=errors,
    )

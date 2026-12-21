"""
What an offline verification established (gap P4).

- VALID: every check the caller asked for passed.
- VALID_PARTIAL: the checks passed, but a check that could have run did not
  (listed in `partial`).
- INVALID: a check failed.

This is a reporting layer over offline_verifier.py. It does not change what is
verified, and the TypeScript twin is packages/crypto/src/OfflineVerdict.ts.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from .offline_verifier import (
    verify_execution_intent_offline,
    verify_execution_trust_record_offline,
)

KEY_VALIDITY_NOT_CHECKED = (
    "KEY_VALIDITY_NOT_CHECKED: no key validity windows were supplied (D30)"
)
INTENT_KEY_VALIDITY_NOT_CHECKED = (
    "KEY_VALIDITY_NOT_CHECKED: intents have no key validity windows (D30)"
)


@dataclass(frozen=True)
class VerdictResult:
    valid: bool
    verdict: str
    partial: list[str] = field(default_factory=list)
    hash_valid: bool = False
    algorithms_checked: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    hybrid_signatures_valid: bool | None = None


def verdict_of(valid: bool, partial: list[str]) -> tuple[str, list[str]]:
    """VALID only if nothing was skipped; otherwise a valid result is VALID_PARTIAL."""
    if not valid:
        return "INVALID", []
    if partial:
        return "VALID_PARTIAL", partial
    return "VALID", []


def verify_trust_record_with_verdict(
    trust_record: Any,
    public_keys: dict[str, str],
    *,
    hybrid_required_from: str | None = None,
    key_validity: dict[str, dict[str, Any]] | None = None,
) -> VerdictResult:
    result = verify_execution_trust_record_offline(
        trust_record,
        public_keys,
        hybrid_required_from=hybrid_required_from,
        key_validity=key_validity,
    )
    partial = [] if key_validity is not None else [KEY_VALIDITY_NOT_CHECKED]
    verdict, partial = verdict_of(result.valid, partial)
    return VerdictResult(
        valid=result.valid,
        verdict=verdict,
        partial=partial,
        hash_valid=result.hash_valid,
        algorithms_checked=list(result.algorithms_checked),
        errors=list(result.errors),
        hybrid_signatures_valid=result.hybrid_signatures_valid,
    )


def verify_intent_with_verdict(
    intent: Any, public_keys: dict[str, str]
) -> VerdictResult:
    result = verify_execution_intent_offline(intent, public_keys)
    verdict, partial = verdict_of(result.valid, [INTENT_KEY_VALIDITY_NOT_CHECKED])
    return VerdictResult(
        valid=result.valid,
        verdict=verdict,
        partial=partial,
        hash_valid=result.hash_valid,
        algorithms_checked=list(result.algorithms_checked),
        errors=list(result.errors),
    )

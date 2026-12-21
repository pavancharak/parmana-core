"""
Decision D30 in Python (parity with packages/crypto/src/OfflineVerifier.ts, gap P1).

Uses the real TypeScript signer (scripts/generate-offline-verifier-fixture.ts) so the
signature is genuine, then varies only the key validity windows.
"""

from __future__ import annotations

import json
import tempfile
from copy import deepcopy
from pathlib import Path

import pytest
from test_offline_verifier import _npx_available, _run_fixture_generator  # type: ignore[import-not-found]

from parmana.crypto import (
    verify_execution_trust_record_offline,
    verify_trust_record_with_verdict,
)

KEY = "cross-language-fixture"


@pytest.fixture(scope="module")
def signed() -> tuple[dict, str, str]:
    if not _npx_available():
        pytest.skip("npx not available on PATH")
    with tempfile.TemporaryDirectory() as tmp:
        result = _run_fixture_generator(tmp)
        assert result.returncode == 0, result.stderr
        record = json.loads((Path(tmp) / "record.json").read_text(encoding="utf-8"))
        pem = (Path(tmp) / "public-key.pem").read_text(encoding="utf-8")
        algorithm = record["signatures"][0]["algorithm"]
        return record, pem, algorithm


def _window(algorithm: str, **overrides: object) -> dict:
    window: dict = {
        "algorithm": algorithm,
        "validFrom": "2000-01-01T00:00:00.000Z",
        "validUntil": None,
        "compromised": False,
    }
    window.update(overrides)
    return window


def test_default_without_windows_is_unchanged(signed: tuple) -> None:
    record, pem, _ = signed
    result = verify_execution_trust_record_offline(record, {KEY: pem})
    assert result.valid is True


def test_window_covering_createdat_accepts(signed: tuple) -> None:
    record, pem, alg = signed
    result = verify_execution_trust_record_offline(
        record, {KEY: pem}, key_validity={KEY: _window(alg)}
    )
    assert result.valid is True, result.errors


def test_compromised_key_is_refused(signed: tuple) -> None:
    record, pem, alg = signed
    result = verify_execution_trust_record_offline(
        record, {KEY: pem}, key_validity={KEY: _window(alg, compromised=True)}
    )
    assert result.valid is False
    assert any("compromised" in e for e in result.errors)


def test_key_not_yet_valid_at_createdat_is_refused(signed: tuple) -> None:
    record, pem, alg = signed
    result = verify_execution_trust_record_offline(
        record,
        {KEY: pem},
        key_validity={KEY: _window(alg, validFrom="2999-01-01T00:00:00.000Z")},
    )
    assert result.valid is False
    assert any("was not valid when the record was created" in e for e in result.errors)


def test_key_expired_before_createdat_is_refused(signed: tuple) -> None:
    record, pem, alg = signed
    result = verify_execution_trust_record_offline(
        record,
        {KEY: pem},
        key_validity={KEY: _window(alg, validUntil="2000-01-02T00:00:00.000Z")},
    )
    assert result.valid is False


def test_algorithm_mismatch_is_refused(signed: tuple) -> None:
    record, pem, alg = signed
    other = "ml-dsa-65" if alg == "ed25519" else "ed25519"
    result = verify_execution_trust_record_offline(
        record, {KEY: pem}, key_validity={KEY: _window(other)}
    )
    assert result.valid is False
    assert any("windowed for" in e for e in result.errors)


def test_missing_window_is_refused(signed: tuple) -> None:
    record, pem, _ = signed
    result = verify_execution_trust_record_offline(record, {KEY: pem}, key_validity={})
    assert result.valid is False
    assert any("has no key validity window" in e for e in result.errors)


def test_downgrade_guard_refuses_unsigned_valid_key(signed: tuple) -> None:
    """A second key valid at createdAt that did not sign must fail (D30 guard)."""
    record, pem, alg = signed
    windows = {KEY: _window(alg), "other-key": _window(alg)}
    result = verify_execution_trust_record_offline(
        record, {KEY: pem}, key_validity=windows
    )
    assert result.valid is False
    assert any(
        '"other-key" was valid when the record was created but did not sign it' in e
        for e in result.errors
    )


def test_tampered_record_still_fails_with_windows(signed: tuple) -> None:
    record, pem, alg = signed
    bad = deepcopy(record)
    bad["businessTransactionId"] = "tampered"
    result = verify_execution_trust_record_offline(
        bad, {KEY: pem}, key_validity={KEY: _window(alg)}
    )
    assert result.valid is False


# ── P4: the verdict layer (parmana.crypto.offline_verdict) ──────────────────────


def test_verdict_partial_when_key_validity_not_checked(signed: tuple) -> None:
    record, pem, _ = signed
    result = verify_trust_record_with_verdict(record, {KEY: pem})
    assert result.valid is True
    assert result.verdict == "VALID_PARTIAL"
    assert any(p.startswith("KEY_VALIDITY_NOT_CHECKED") for p in result.partial)


def test_verdict_valid_when_key_validity_checked(signed: tuple) -> None:
    record, pem, alg = signed
    result = verify_trust_record_with_verdict(
        record, {KEY: pem}, key_validity={KEY: _window(alg)}
    )
    assert result.verdict == "VALID"
    assert result.partial == []


def test_verdict_invalid_for_tampered_record(signed: tuple) -> None:
    record, pem, alg = signed
    bad = deepcopy(record)
    bad["businessTransactionId"] = "tampered"
    result = verify_trust_record_with_verdict(
        bad, {KEY: pem}, key_validity={KEY: _window(alg)}
    )
    assert result.verdict == "INVALID"
    assert result.partial == []


def test_verdict_keeps_valid_flag_of_the_plain_verifier(signed: tuple) -> None:
    record, pem, _ = signed
    plain = verify_execution_trust_record_offline(record, {KEY: pem})
    verdict = verify_trust_record_with_verdict(record, {KEY: pem})
    assert verdict.valid == plain.valid
    assert verdict.errors == plain.errors

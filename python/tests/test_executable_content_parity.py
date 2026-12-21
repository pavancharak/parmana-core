"""Cross-language parity for ExecutableContent hashing.

The gateway hashes the canonical JSON of a proposal's executable content (sorted keys,
compact separators, UTF-8) and checks it against the hash signed into the authorization.
The expected values come from the TypeScript ExecutableContentHasher. They are recorded
in fixtures/executable-content-vectors.json by
scripts/generate-executable-content-vectors.ts.

This test reproduces each hash in Python. If it passes, a Python client that sends the
same proposal produces the same bytes, so the gateway's hash check accepts it.
"""

from __future__ import annotations

import hashlib
import json
import unicodedata
from pathlib import Path

import pytest

from parmana.crypto.canonical import canonical_serialize

VECTORS_PATH = Path(__file__).parent / "fixtures" / "executable-content-vectors.json"
VECTORS = json.loads(VECTORS_PATH.read_text(encoding="utf-8"))["vectors"]


def sha256_hex(content: object) -> str:
    return hashlib.sha256(canonical_serialize(content)).hexdigest()


@pytest.mark.parametrize("vector", VECTORS, ids=[v["name"] for v in VECTORS])
def test_python_reproduces_the_typescript_hash(vector):
    assert sha256_hex(vector["content"]) == vector["sha256"]


def _reverse_keys(value):
    if isinstance(value, dict):
        return {k: _reverse_keys(value[k]) for k in reversed(list(value.keys()))}
    if isinstance(value, list):
        return [_reverse_keys(item) for item in value]
    return value


def test_key_order_in_the_source_does_not_change_the_hash():
    content = VECTORS[2]["content"]  # has keys out of order on purpose
    reordered = _reverse_keys(content)
    assert list(reordered["parameters"].keys()) != list(content["parameters"].keys())
    assert sha256_hex(reordered) == VECTORS[2]["sha256"]


def test_amount_sent_as_a_string_is_a_different_proposal():
    content = json.loads(json.dumps(VECTORS[1]["content"]))
    content["parameters"]["amount"] = "25000"
    assert sha256_hex(content) != VECTORS[1]["sha256"]


def test_unicode_is_hashed_as_code_points_not_normalised():
    content = json.loads(json.dumps(VECTORS[0]["content"]))
    decomposed = unicodedata.normalize("NFD", content["parameters"]["customer"]["name"])
    assert decomposed != content["parameters"]["customer"]["name"]
    content["parameters"]["customer"]["name"] = decomposed
    assert sha256_hex(content) != VECTORS[0]["sha256"]

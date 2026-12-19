"""An Execution Intent verifies under the algorithm its signature names, for
Ed25519 and ML-DSA-65. Each check uses the key's own type, so a signature cannot
be presented under a weaker label."""

import base64
import hashlib

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.asymmetric.mldsa import MLDSA65PrivateKey

from parmana.crypto import canonical_serialize, verify_execution_intent_offline
from parmana.crypto.offline_verifier import _canonical_execution_intent

INTENT_FIELDS = [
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
]


def _pem_public(key):
    return (
        key.public_key()
        .public_bytes(
            serialization.Encoding.PEM,
            serialization.PublicFormat.SubjectPublicKeyInfo,
        )
        .decode("ascii")
    )


def _intent_signed_with(algorithm, private_key):
    body = {field: f"{field}-value" for field in INTENT_FIELDS}
    canonical = canonical_serialize(_canonical_execution_intent(body))
    body["intentHash"] = hashlib.sha256(canonical).hexdigest()
    body["signature"] = {
        "algorithm": algorithm,
        "keyId": "default",
        "value": base64.b64encode(private_key.sign(canonical)).decode("ascii"),
    }
    return body


def test_verifies_an_ml_dsa_65_intent_with_only_the_public_key():
    key = MLDSA65PrivateKey.generate()
    intent = _intent_signed_with("ml-dsa-65", key)

    result = verify_execution_intent_offline(intent, {"default": _pem_public(key)})

    assert result.valid is True
    assert result.algorithms_checked == ["ml-dsa-65"]
    assert result.errors == []


def test_still_verifies_an_ed25519_intent():
    key = Ed25519PrivateKey.generate()
    intent = _intent_signed_with("ed25519", key)

    result = verify_execution_intent_offline(intent, {"default": _pem_public(key)})

    assert result.valid is True


def test_refuses_an_ml_dsa_65_intent_with_one_field_changed():
    key = MLDSA65PrivateKey.generate()
    intent = _intent_signed_with("ml-dsa-65", key)
    intent["target"] = "somewhere-else"

    result = verify_execution_intent_offline(intent, {"default": _pem_public(key)})

    assert result.valid is False
    assert result.hash_valid is False


def test_refuses_an_ml_dsa_65_signature_presented_under_an_ed25519_label():
    key = MLDSA65PrivateKey.generate()
    intent = _intent_signed_with("ml-dsa-65", key)
    intent["signature"]["algorithm"] = "ed25519"

    result = verify_execution_intent_offline(intent, {"default": _pem_public(key)})

    assert result.valid is False
    assert "not an Ed25519 key" in result.errors[0]

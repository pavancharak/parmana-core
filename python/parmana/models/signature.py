"""
GENERATED FILE -- DO NOT EDIT BY HAND.

Generated from packages/shared/src/config/CryptoAlgorithms.ts, domain/signature.ts, domain/signature-entry.ts by
python/scripts/generate_models.ts. Run "npm run
generate:python-models" to regenerate.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from enum import Enum


class SignatureAlgorithm(str, Enum):
    ED25519 = "ed25519"
    ML_DSA_65 = "ml-dsa-65"


class HashAlgorithm(str, Enum):
    SHA256 = "sha256"


@dataclass(frozen=True)
class Signature:
    algorithm: SignatureAlgorithm

    key_id: str

    value: str

    signed_at: datetime


@dataclass(frozen=True)
class SignatureEntry:
    algorithm: SignatureAlgorithm

    key_id: str

    signature: str

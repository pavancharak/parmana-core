"""
GENERATED FILE -- DO NOT EDIT BY HAND.

Generated from packages/shared/src/domain/approval-artifact.ts by
python/scripts/generate_models.ts. Run "npm run
generate:python-models" to regenerate.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from typing import Any, Literal

from .signature import Signature, SignatureEntry


class ApprovalScopeComparator(str, Enum):
    eq = "eq"
    lte = "lte"
    gte = "gte"
    lt = "lt"
    gt = "gt"
    between = "between"


@dataclass(frozen=True)
class ApprovalScope:
    field: str

    comparator: ApprovalScopeComparator

    value: Any


@dataclass(frozen=True)
class ApprovalArtifactIssuer:
    approver_id: str

    key_id: str


@dataclass(frozen=True)
class ApprovalPayload:
    version: Literal[2]

    approval_id: str

    issuer: ApprovalArtifactIssuer

    issued_at: str

    expires_at: str

    capability: str

    resource_id: str

    request_digest: str

    scope: ApprovalScope

    nonce: str

    constraints: dict[str, Any] | None = None


@dataclass(frozen=True)
class SignedApproval:
    payload: ApprovalPayload

    signature: Signature


@dataclass(frozen=True)
class ApprovalPayloadV3:
    approval_id: str

    issuer: ApprovalArtifactIssuer

    issued_at: str

    expires_at: str

    capability: str

    resource_id: str

    request_digest: str

    scope: ApprovalScope

    nonce: str

    version: Literal[3]

    constraints: dict[str, Any] | None = None


@dataclass(frozen=True)
class SignedApprovalV3:
    payload: ApprovalPayloadV3

    signatures: list[SignatureEntry]

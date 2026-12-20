import type { NextFunction, Request, Response } from "express";

import type { BusinessTransaction } from "@parmana/shared";

import type { CallerAuditSink } from "./CallerAuditSink.js";
import { isCapabilityAllowed } from "./isCapabilityAllowed.js";
import { isPrincipalAllowed } from "./isPrincipalAllowed.js";
import { recordCallerAuditEvent } from "./recordCallerAuditEvent.js";

/**
 * The one gate that checks an authenticated caller against a Business
 * Transaction, and records the outcome.
 *
 * Every route that accepts or releases a transaction goes through it:
 * POST /execute, POST /transactions (declare) and
 * POST /transactions/:id/execute. Before this module each route carried its
 * own copy of these checks, and they had already drifted: the declare route
 * audited capability denials and the transactions execute route did not, and
 * the copies were kept identical by comments rather than by code.
 *
 * Order, the same for every route: principal, then capability, then tenant.
 * The first failing check decides the response.
 *
 * Audit, the same for every route:
 * - caller.principal_denied, when the principal is not allowed;
 * - caller.capability_denied, when the capability is not allowed;
 * - caller.capability_granted, when the transaction is allowed, if
 *   recordGrant is true (the default).
 * A tenant refusal is not audited, as before. Adding a tenant audit type
 * would change the audit vocabulary, which is a separate decision.
 *
 * A grant is recorded once, when the transaction is declared or submitted in
 * one step. A release of an already-declared transaction passes
 * recordGrant: false, because the grant was recorded at declare and carried
 * to the release (see caller-auth.integration.test.ts, NF-004).
 *
 * With caller authentication disabled (no req.callerId), every check is
 * skipped, as before.
 *
 * Returns true when the route may continue. Returns false when the route must
 * stop: either a refusal was sent, or an audit write failed and next() has
 * already been called with the error. The caller must then return without
 * doing anything else.
 */
export async function enforceTransactionCaller(
  transaction: BusinessTransaction,
  req: Request,
  res: Response,
  next: NextFunction,
  auditSink: CallerAuditSink | undefined,
  recordGrant = true,
): Promise<boolean> {
  const callerId = req.callerId;

  if (callerId === undefined) {
    return true;
  }

  const principalId = transaction.authority?.principalId;
  const action = transaction.intent?.action;
  const tenantId = transaction.metadata?.tenantId;

  if (
    !isPrincipalAllowed(principalId, callerId, req.callerAllowedPrincipalIds)
  ) {
    if (auditSink) {
      const recorded = await recordCallerAuditEvent(
        auditSink,
        {
          type: "caller.principal_denied",
          occurredAt: new Date().toISOString(),
          route: req.originalUrl,
          callerId,
          ...(principalId !== undefined ? { principalId } : {}),
          reason: "principal not allowed",
        },
        req,
        next,
      );

      if (!recorded) return false;
    }

    res.status(403).json({
      error: "Caller is not permitted to assert this authority.principalId.",
    });
    return false;
  }

  if (!isCapabilityAllowed(action, req.callerAllowedCapabilities)) {
    if (auditSink) {
      const recorded = await recordCallerAuditEvent(
        auditSink,
        {
          type: "caller.capability_denied",
          occurredAt: new Date().toISOString(),
          route: req.originalUrl,
          callerId,
          ...(action !== undefined ? { capability: action } : {}),
          reason: "capability not allowed",
        },
        req,
        next,
      );

      if (!recorded) return false;
    }

    res.status(403).json({
      error: "Caller is not permitted to invoke this capability.",
      code: "CAPABILITY_NOT_ALLOWED",
    });
    return false;
  }

  // metadata.tenantId selects the signing key (tenant.<tenantId>), so a
  // caller may only name a tenant its own key lists. Null and absent both
  // mean "no tenant", as the SDKs send null.
  if (
    tenantId !== undefined &&
    tenantId !== null &&
    !(req.callerAllowedTenantIds ?? []).includes(tenantId)
  ) {
    res.status(403).json({
      error: "Caller is not permitted to act for this tenantId.",
      code: "TENANT_NOT_ALLOWED",
    });
    return false;
  }

  if (auditSink && recordGrant) {
    const recorded = await recordCallerAuditEvent(
      auditSink,
      {
        type: "caller.capability_granted",
        occurredAt: new Date().toISOString(),
        route: req.originalUrl,
        callerId,
        ...(action !== undefined ? { capability: action } : {}),
      },
      req,
      next,
    );

    if (!recorded) return false;
  }

  return true;
}

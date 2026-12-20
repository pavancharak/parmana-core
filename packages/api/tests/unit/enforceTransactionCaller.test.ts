import { describe, expect, it, vi } from "vitest";
import type { NextFunction, Request, Response } from "express";

import type { BusinessTransaction } from "@parmana/shared";

import type { CallerAuditSink } from "../../src/auth/CallerAuditSink.js";
import { enforceTransactionCaller } from "../../src/auth/enforceTransactionCaller.js";

const CALLER = "caller-a";

function transaction(overrides: {
  principalId?: string;
  action?: string;
  tenantId?: string | null;
}): BusinessTransaction {
  return {
    authority: { principalId: overrides.principalId ?? CALLER },
    intent: { action: overrides.action ?? "test:fixture-execute" },
    metadata: { tenantId: overrides.tenantId },
  } as unknown as BusinessTransaction;
}

function harness(
  callerFields: {
    allowedPrincipalIds?: readonly string[];
    allowedCapabilities?: readonly string[];
    allowedTenantIds?: readonly string[];
  } = {},
) {
  const events: unknown[] = [];
  const sink: CallerAuditSink = {
    record: vi.fn(async (event) => {
      events.push(event);
    }),
  } as unknown as CallerAuditSink;

  const state: { status?: number; body?: unknown } = {};
  const res = {
    status(code: number) {
      state.status = code;
      return this;
    },
    json(body: unknown) {
      state.body = body;
      return this;
    },
  } as unknown as Response;

  const next = vi.fn() as unknown as NextFunction;

  const req = {
    callerId: CALLER,
    originalUrl: "/transactions",
    callerAllowedPrincipalIds: callerFields.allowedPrincipalIds,
    callerAllowedCapabilities: callerFields.allowedCapabilities,
    callerAllowedTenantIds: callerFields.allowedTenantIds,
  } as unknown as Request;

  return { req, res, next, sink, events, state };
}

const ALLOW_ALL = {
  allowedPrincipalIds: [CALLER],
  allowedCapabilities: ["test:fixture-execute"],
  allowedTenantIds: ["tenant-1"],
};

describe("enforceTransactionCaller", () => {
  it("skips every check when caller authentication is disabled", async () => {
    const h = harness();
    const req = { ...h.req, callerId: undefined } as unknown as Request;

    const allowed = await enforceTransactionCaller(
      transaction({ principalId: "someone-else", action: "other:thing" }),
      req,
      h.res,
      h.next,
      h.sink,
    );

    expect(allowed).toBe(true);
    expect(h.events).toHaveLength(0);
    expect(h.state.status).toBeUndefined();
  });

  it("allows, and records a grant, when every check passes", async () => {
    const h = harness(ALLOW_ALL);

    const allowed = await enforceTransactionCaller(
      transaction({ tenantId: "tenant-1" }),
      h.req,
      h.res,
      h.next,
      h.sink,
    );

    expect(allowed).toBe(true);
    expect(h.state.status).toBeUndefined();
    expect(h.events).toEqual([
      expect.objectContaining({
        type: "caller.capability_granted",
        capability: "test:fixture-execute",
      }),
    ]);
  });

  it("does not record a grant when recordGrant is false", async () => {
    const h = harness(ALLOW_ALL);

    const allowed = await enforceTransactionCaller(
      transaction({ tenantId: "tenant-1" }),
      h.req,
      h.res,
      h.next,
      h.sink,
      false,
    );

    expect(allowed).toBe(true);
    expect(h.events).toHaveLength(0);
  });

  it("refuses a principal the caller may not assert, with a principal_denied audit", async () => {
    const h = harness(ALLOW_ALL);

    const allowed = await enforceTransactionCaller(
      transaction({ principalId: "ceo@victim.example" }),
      h.req,
      h.res,
      h.next,
      h.sink,
    );

    expect(allowed).toBe(false);
    expect(h.state.status).toBe(403);
    expect(h.events).toEqual([
      expect.objectContaining({ type: "caller.principal_denied" }),
    ]);
  });

  it("refuses a capability the caller may not invoke, with a capability_denied audit", async () => {
    const h = harness(ALLOW_ALL);

    const allowed = await enforceTransactionCaller(
      transaction({ action: "payments:refund" }),
      h.req,
      h.res,
      h.next,
      h.sink,
    );

    expect(allowed).toBe(false);
    expect(h.state.status).toBe(403);
    expect(h.state.body).toMatchObject({ code: "CAPABILITY_NOT_ALLOWED" });
    expect(h.events).toEqual([
      expect.objectContaining({
        type: "caller.capability_denied",
        capability: "payments:refund",
      }),
    ]);
  });

  it("checks principal before capability, so the first failing check decides", async () => {
    const h = harness(ALLOW_ALL);

    await enforceTransactionCaller(
      transaction({
        principalId: "ceo@victim.example",
        action: "payments:refund",
      }),
      h.req,
      h.res,
      h.next,
      h.sink,
    );

    expect(h.events).toEqual([
      expect.objectContaining({ type: "caller.principal_denied" }),
    ]);
  });

  it("refuses a tenant the caller's key does not list, without an audit record", async () => {
    const h = harness(ALLOW_ALL);

    const allowed = await enforceTransactionCaller(
      transaction({ tenantId: "tenant-2" }),
      h.req,
      h.res,
      h.next,
      h.sink,
    );

    expect(allowed).toBe(false);
    expect(h.state.status).toBe(403);
    expect(h.state.body).toMatchObject({ code: "TENANT_NOT_ALLOWED" });
    expect(h.events).toHaveLength(0);
  });

  it("treats a null tenant as no tenant", async () => {
    const h = harness(ALLOW_ALL);

    const allowed = await enforceTransactionCaller(
      transaction({ tenantId: null }),
      h.req,
      h.res,
      h.next,
      h.sink,
    );

    expect(allowed).toBe(true);
  });
});

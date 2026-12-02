import { describe, expect, it } from "vitest";

import { PolicyRegister, type Person } from "../../src/v2/register.js";

/**
 * Tier 1 in the register (decisions D27, D28). Enabling is a maker-checker change: the action's
 * owner or successor proposes it, and a gate owner who is neither approves it. Disabling is
 * the kill switch and takes effect at once.
 */

const NOW = new Date("2026-11-18T09:00:00.000Z");
const CAPABILITY = "erp:pay-invoice";
const gate: Person = { id: "gate-1", roles: ["gate-owner"] };
const otherGate: Person = { id: "gate-2", roles: ["gate-owner"] };
const actionOwner: Person = { id: "action-owner-1", roles: ["action-owner"] };
const successor: Person = { id: "action-owner-2", roles: ["action-owner"] };
const parmana: Person = { id: "parmana-1", roles: ["parmana-owner"] };

function registerWithAction(): PolicyRegister {
  const register = new PolicyRegister(() => NOW);
  register.registerAction(
    {
      capability: CAPABILITY,
      owner: actionOwner.id,
      successor: successor.id,
      reviewers: ["r1", "r2", "r3"],
      review: { reviewWindowBusinessDays: 1, approvalValidityMinutes: 15 },
    },
    parmana,
  );
  return register;
}

const enabled = (r: PolicyRegister) =>
  (r.toValidationRegister().tier1Enabled ?? []).includes(CAPABILITY);

describe("tier 1 in the register: enabling is maker-checker", () => {
  it("is off for a new action", () => {
    expect(enabled(registerWithAction())).toBe(false);
  });

  it("is still off after a proposal, until a gate owner approves", () => {
    const register = registerWithAction();
    register.proposeTier1(CAPABILITY, actionOwner);
    expect(enabled(register)).toBe(false);
    register.approveTier1(CAPABILITY, gate);
    expect(enabled(register)).toBe(true);
  });

  it("lets the action's successor propose, as well as the owner", () => {
    const register = registerWithAction();
    register.proposeTier1(CAPABILITY, successor);
    register.approveTier1(CAPABILITY, gate);
    expect(enabled(register)).toBe(true);
  });

  it("refuses a proposal from anyone who is not the owner or successor", () => {
    const register = registerWithAction();
    expect(() => register.proposeTier1(CAPABILITY, gate)).toThrow(
      /owner or successor/,
    );
  });

  it("refuses approval without a proposal", () => {
    const register = registerWithAction();
    expect(() => register.approveTier1(CAPABILITY, gate)).toThrow(
      /has not been proposed/,
    );
  });

  it("refuses approval by anyone who is not a gate owner", () => {
    const register = registerWithAction();
    register.proposeTier1(CAPABILITY, actionOwner);
    expect(() => register.approveTier1(CAPABILITY, parmana)).toThrow(
      /gate-owner|gate owner/i,
    );
  });

  it("refuses approval by the proposer, even with the gate role", () => {
    const register = registerWithAction();
    const proposerWithGate: Person = {
      id: actionOwner.id,
      roles: ["gate-owner"],
    };
    register.proposeTier1(CAPABILITY, actionOwner);
    expect(() => register.approveTier1(CAPABILITY, proposerWithGate)).toThrow(
      /owner or successor/,
    );
  });

  it("refuses approval by the successor when they hold the gate role", () => {
    const register = registerWithAction();
    const successorWithGate: Person = {
      id: successor.id,
      roles: ["gate-owner"],
    };
    register.proposeTier1(CAPABILITY, actionOwner);
    expect(() => register.approveTier1(CAPABILITY, successorWithGate)).toThrow(
      /owner or successor/,
    );
  });

  it("keeps the proposal open until it is approved", () => {
    const register = registerWithAction();
    register.proposeTier1(CAPABILITY, actionOwner);
    register.approveTier1(CAPABILITY, otherGate);
    expect(enabled(register)).toBe(true);
  });
});

describe("tier 1 in the register: disabling is immediate", () => {
  it("the action's owner can turn it off at once, with no proposal", () => {
    const register = registerWithAction();
    register.proposeTier1(CAPABILITY, actionOwner);
    register.approveTier1(CAPABILITY, gate);
    register.disableTier1(CAPABILITY, actionOwner);
    expect(enabled(register)).toBe(false);
  });

  it("the gate owner can turn it off at once", () => {
    const register = registerWithAction();
    register.proposeTier1(CAPABILITY, actionOwner);
    register.approveTier1(CAPABILITY, gate);
    register.disableTier1(CAPABILITY, gate);
    expect(enabled(register)).toBe(false);
  });

  it("refuses to disable it for someone with no authority over the action", () => {
    const register = registerWithAction();
    register.proposeTier1(CAPABILITY, actionOwner);
    register.approveTier1(CAPABILITY, gate);
    expect(() => register.disableTier1(CAPABILITY, parmana)).toThrow(
      /may not disable/,
    );
  });

  it("clears a pending proposal when it is disabled", () => {
    const register = registerWithAction();
    register.proposeTier1(CAPABILITY, actionOwner);
    register.disableTier1(CAPABILITY, actionOwner);
    expect(() => register.approveTier1(CAPABILITY, gate)).toThrow(
      /has not been proposed/,
    );
  });
});

describe("tier 1 in the register: audit", () => {
  it("records the proposal, the approval and the disable", () => {
    const register = registerWithAction();
    register.proposeTier1(CAPABILITY, actionOwner);
    register.approveTier1(CAPABILITY, gate);
    register.disableTier1(CAPABILITY, gate);
    const events = register.auditLog().map((e) => e.event);
    expect(events).toEqual(
      expect.arrayContaining([
        "action.tier1-proposed",
        "action.tier1-enabled",
        "action.tier1-disabled",
      ]),
    );
  });
});

import { describe, expect, it } from "vitest";

import { PolicyRegister, type Person } from "../../src/v2/register.js";

/** Tier 1 is enabled per action by the gate owner, and cannot be enabled by the action's owner or successor (D27, D28). */

const NOW = new Date("2026-11-18T09:00:00.000Z");
const CAPABILITY = "erp:pay-invoice";
const gate: Person = { id: "gate-1", roles: ["gate-owner"] };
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

describe("tier 1 in the register", () => {
  it("is off for a new action", () => {
    const register = registerWithAction();
    expect(register.toValidationRegister().tier1Enabled ?? []).not.toContain(
      CAPABILITY,
    );
  });

  it("the gate owner enables it, and the validation view lists the capability", () => {
    const register = registerWithAction();
    register.setTier1(CAPABILITY, true, gate);
    expect(register.toValidationRegister().tier1Enabled).toContain(CAPABILITY);
  });

  it("refuses to enable it for a person who is not the gate owner", () => {
    const register = registerWithAction();
    expect(() => register.setTier1(CAPABILITY, true, actionOwner)).toThrow(
      /gate-owner|gate owner/i,
    );
  });

  it("refuses to enable it for the action's owner even if they also hold the gate role", () => {
    const register = registerWithAction();
    const ownerWithGate: Person = { id: actionOwner.id, roles: ["gate-owner"] };
    expect(() => register.setTier1(CAPABILITY, true, ownerWithGate)).toThrow(
      /owner or successor/,
    );
  });

  it("refuses to enable it for the action's successor", () => {
    const register = registerWithAction();
    const successorWithGate: Person = {
      id: successor.id,
      roles: ["gate-owner"],
    };
    expect(() =>
      register.setTier1(CAPABILITY, true, successorWithGate),
    ).toThrow(/owner or successor/);
  });

  it("lets the action's owner switch it off, the kill switch", () => {
    const register = registerWithAction();
    register.setTier1(CAPABILITY, true, gate);
    register.setTier1(CAPABILITY, false, actionOwner);
    expect(register.toValidationRegister().tier1Enabled ?? []).not.toContain(
      CAPABILITY,
    );
  });

  it("refuses to switch it off for someone with no authority over the action", () => {
    const register = registerWithAction();
    register.setTier1(CAPABILITY, true, gate);
    expect(() => register.setTier1(CAPABILITY, false, parmana)).toThrow(
      /may not disable/,
    );
  });

  it("records each change in the audit log", () => {
    const register = registerWithAction();
    register.setTier1(CAPABILITY, true, gate);
    register.setTier1(CAPABILITY, false, gate);
    const events = register.auditLog();
    expect(events.map((e) => e.event)).toEqual(
      expect.arrayContaining(["action.tier1-enabled", "action.tier1-disabled"]),
    );
  });
});

import { describe, expect, it } from "vitest";

import {
  buildCallerPersonIndex,
  checkPersonSeparation,
  personSeparationRefusal,
} from "../../src/governance/personSeparation.js";

describe("person separation", () => {
  it("refuses when one person holds both the proposer and the approver keys", () => {
    const index = buildCallerPersonIndex([
      { callerId: "maker-pavan", personId: "person:pavan" },
      { callerId: "checker-pavan", personId: "person:pavan" },
    ]);

    expect(checkPersonSeparation(index, "maker-pavan", "checker-pavan")).toBe(
      "same_person",
    );
  });

  it("allows different people", () => {
    const index = buildCallerPersonIndex([
      { callerId: "pavancharak", personId: "person:pavan" },
      { callerId: "mamta-checker", personId: "person:mamta" },
    ]);

    expect(checkPersonSeparation(index, "pavancharak", "mamta-checker")).toBe(
      "separate",
    );
  });

  it("fails closed when either caller has no person recorded", () => {
    const index = buildCallerPersonIndex([
      { callerId: "pavancharak", personId: "person:pavan" },
      { callerId: "regex-check" },
    ]);

    expect(checkPersonSeparation(index, "pavancharak", "regex-check")).toBe(
      "person_not_recorded",
    );
    expect(checkPersonSeparation(index, "unknown-caller", "pavancharak")).toBe(
      "person_not_recorded",
    );
  });

  it("refuses a callerId that is linked to two people", () => {
    expect(() =>
      buildCallerPersonIndex([
        { callerId: "shared", personId: "person:pavan" },
        { callerId: "shared", personId: "person:mamta" },
      ]),
    ).toThrow(/more than one person/);
  });

  it("refuses a callerId whose keys disagree on having a person", () => {
    expect(() =>
      buildCallerPersonIndex([
        { callerId: "shared", personId: "person:pavan" },
        { callerId: "shared" },
      ]),
    ).toThrow(/more than one person/);
  });

  it("gives an error code for each refusal", () => {
    expect(personSeparationRefusal("same_person", "approve").error).toBe(
      "SAME_PERSON_CANNOT_APPROVE",
    );
    expect(personSeparationRefusal("person_not_recorded", "review").error).toBe(
      "PERSON_NOT_RECORDED",
    );
  });
});

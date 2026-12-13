import { describe, expect, it } from "vitest";

import {
  REFUND_APPROVAL_ACTION,
  REFUND_APPROVAL_TTL_SECONDS,
  checkRefundRequestTarget,
  parseRefundApprovalArguments,
} from "../approve-refund.js";

describe("checkRefundRequestTarget", () => {
  it("accepts a request whose intentTarget is the payment being refunded", () => {
    expect(() =>
      checkRefundRequestTarget({ intentTarget: "pay_1042" }, "pay_1042"),
    ).not.toThrow();
  });

  it("refuses a request file with no intentTarget, which the server would refuse", () => {
    expect(() => checkRefundRequestTarget({}, "pay_1042")).toThrow(
      /must include "intentTarget"/,
    );
  });

  it("refuses a request whose intentTarget is a different payment", () => {
    expect(() =>
      checkRefundRequestTarget({ intentTarget: "pay_9999" }, "pay_1042"),
    ).toThrow(/does not match --resource-id/);
  });
});

const base = [
  "--private-key-file",
  "approver.private.pem",
  "--approver-id",
  "manager-priya",
  "--key-id",
  "manager-priya-key-1",
  "--capability",
  REFUND_APPROVAL_ACTION,
  "--resource-id",
  "ORD-1042",
  "--request-file",
  "request.json",
];

describe("refund approval command", () => {
  it("fixes the validity at 60 minutes", () => {
    const parsed = parseRefundApprovalArguments([
      ...base,
      "--max-amount",
      "75000",
      "--confirm-amount",
      "75000",
    ]);

    expect(REFUND_APPROVAL_TTL_SECONDS).toBe(3600);
    expect(parsed.ttlSeconds).toBe(3600);
  });

  it("refuses an attempt to change the validity", () => {
    expect(() =>
      parseRefundApprovalArguments([
        ...base,
        "--max-amount",
        "75000",
        "--confirm-amount",
        "75000",
        "--ttl-seconds",
        "86400",
      ]),
    ).toThrow(/not accepted/);
  });

  it("requires a maximum amount", () => {
    expect(() =>
      parseRefundApprovalArguments([...base, "--confirm-amount", "75000"]),
    ).toThrow(/needs --max-amount/);
  });

  it("requires the amount to be typed again", () => {
    expect(() =>
      parseRefundApprovalArguments([...base, "--max-amount", "75000"]),
    ).toThrow(/--confirm-amount/);
  });

  it("refuses when the confirmed amount differs", () => {
    expect(() =>
      parseRefundApprovalArguments([
        ...base,
        "--max-amount",
        "75000",
        "--confirm-amount",
        "57000",
      ]),
    ).toThrow(/does not match/);
  });

  it("passes the payment and amount through to the shared parser", () => {
    const parsed = parseRefundApprovalArguments([
      ...base,
      "--max-amount",
      "75000",
      "--confirm-amount",
      "75000",
    ]);

    expect(parsed.resourceId).toBe("ORD-1042");
    expect(parsed.capability).toBe(REFUND_APPROVAL_ACTION);
    expect(parsed.maxAmount).toBe(75000);
  });

  it("refuses any capability other than the refund action", () => {
    expect(() =>
      parseRefundApprovalArguments([
        ...base.map((value, index) =>
          base[index - 1] === "--capability" ? "erp:invoice-pay" : value,
        ),
        "--max-amount",
        "75000",
        "--confirm-amount",
        "75000",
      ]),
    ).toThrow(/approves only payments:refund/);
  });
});

// Record what happened to the refund. completionId is the payment provider's refund ID.
const response = await fetch(
  "https://parmana-api-real.vercel.app/v1/inbound/outcomes",
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.PARMANA_PARTNER_KEY ?? ""}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      decisionId: process.env.DECISION_ID ?? "",
      orderId: "ord_123",
      subjectId: "cust_123",
      amountInr: 500,
      status: "completed",
      completionId: "rfnd_123",
    }),
  },
);
console.log(response.status, await response.json());

// Asks Parmana to decide a capability for this partner. Approved checks can be redeemed once.
const response = await fetch(
  "https://parmana-api-real.vercel.app/v1/inbound/checks",
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.PARMANA_PARTNER_KEY ?? ""}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      capability: "payments:refund",
      target: "pay_123",
      parameters: { amountInr: 500 },
      audience: "refunds.example",
    }),
  },
);
console.log(response.status, await response.json());

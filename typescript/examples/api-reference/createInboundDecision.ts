// Asks Parmana for a decision on a refund. Run with PARMANA_PARTNER_KEY set to the partner's key.
const response = await fetch(
  "https://parmana-api-real.vercel.app/v1/inbound/decisions",
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.PARMANA_PARTNER_KEY ?? ""}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      subjectId: "cust_123",
      amountInr: 500,
      audience: "refunds.example",
    }),
  },
);
console.log(response.status, await response.json());

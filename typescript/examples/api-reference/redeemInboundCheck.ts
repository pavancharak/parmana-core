// Redeem an approved check once, before acting on it. DECISION_ID is the decisionId from the check.
const decisionId = process.env.DECISION_ID ?? "";
const response = await fetch(
  `https://parmana-api-real.vercel.app/v1/inbound/checks/${encodeURIComponent(decisionId)}/redeem`,
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.PARMANA_PARTNER_KEY ?? ""}`,
    },
  },
);
console.log(response.status, await response.json());

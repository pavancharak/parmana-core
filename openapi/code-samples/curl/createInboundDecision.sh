# PARMANA_PARTNER_KEY is the partner's own key. audience must match the server's configured audience.
curl -X POST https://parmana-api-real.vercel.app/v1/inbound/decisions \
  -H "Authorization: Bearer $PARMANA_PARTNER_KEY" \
  -H "Content-Type: application/json" \
  --data '{"subjectId":"cust_123","amountInr":500,"audience":"refunds.example"}'

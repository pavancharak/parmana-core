# Asks Parmana to decide a capability for this partner. Approved checks can be redeemed once.
curl -X POST https://parmana-api-real.vercel.app/v1/inbound/checks \
  -H "Authorization: Bearer $PARMANA_PARTNER_KEY" \
  -H "Content-Type: application/json" \
  --data '{"capability":"payments:refund","target":"pay_123","parameters":{"amountInr":500},"audience":"refunds.example"}'

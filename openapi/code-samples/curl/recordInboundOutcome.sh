# Record once per decision. A completed outcome needs the provider's refund ID as completionId.
curl -X POST https://parmana-api-real.vercel.app/v1/inbound/outcomes \
  -H "Authorization: Bearer $PARMANA_PARTNER_KEY" \
  -H "Content-Type: application/json" \
  --data '{"decisionId":"'"$DECISION_ID"'","orderId":"ord_123","subjectId":"cust_123","amountInr":500,"status":"completed","completionId":"rfnd_123"}'

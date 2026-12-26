# Call once, before acting on an approved check. A second call returns 409 already_redeemed.
curl -X POST https://parmana-api-real.vercel.app/v1/inbound/checks/$DECISION_ID/redeem \
  -H "Authorization: Bearer $PARMANA_PARTNER_KEY"

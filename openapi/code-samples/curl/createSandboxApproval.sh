# Asks the sandbox's demo approver to sign an approval for the exact request
# that executeTransaction.sh sends (same action, target and parameters).
# The approval is bound to a digest of those facts, so a different request is refused.
curl -X POST https://parmana-api-real.vercel.app/sandbox/approvals \
  -H "Authorization: Bearer $PARMANA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "capability": "sandbox:receipt",
    "resourceId": "order-docs-example",
    "requestFacts": {
      "action": "sandbox:receipt",
      "intentTarget": "order-docs-example",
      "intentParameters": { "note": "hello" }
    }
  }'

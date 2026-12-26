# Asks Parmana to decide a capability for this partner.
# An approved check can be redeemed once.
import json
import os
import urllib.request

body = json.dumps(
    {
        "capability": "payments:refund",
        "target": "pay_123",
        "parameters": {"amountInr": 500},
        "audience": "refunds.example",
    }
).encode()
request = urllib.request.Request(
    "https://parmana-api-real.vercel.app/v1/inbound/checks",
    data=body,
    method="POST",
    headers={
        "Authorization": f"Bearer {os.environ['PARMANA_PARTNER_KEY']}",
        "Content-Type": "application/json",
    },
)
with urllib.request.urlopen(request) as response:
    print(response.status, json.load(response))

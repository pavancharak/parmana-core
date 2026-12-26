# Asks Parmana for a decision on a refund.
# Set PARMANA_PARTNER_KEY to the partner's key.
import json
import os
import urllib.request

body = json.dumps(
    {
        "subjectId": "cust_123",
        "amountInr": 500,
        "audience": "refunds.example",
    }
).encode()
request = urllib.request.Request(
    "https://parmana-api-real.vercel.app/v1/inbound/decisions",
    data=body,
    method="POST",
    headers={
        "Authorization": f"Bearer {os.environ['PARMANA_PARTNER_KEY']}",
        "Content-Type": "application/json",
    },
)
with urllib.request.urlopen(request) as response:
    print(response.status, json.load(response))

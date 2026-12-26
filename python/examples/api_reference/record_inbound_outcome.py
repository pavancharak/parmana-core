# Record what happened to the refund.
# completionId is the payment provider's refund ID.
import json
import os
import urllib.request

body = json.dumps(
    {
        "decisionId": os.environ["DECISION_ID"],
        "orderId": "ord_123",
        "subjectId": "cust_123",
        "amountInr": 500,
        "status": "completed",
        "completionId": "rfnd_123",
    }
).encode()
request = urllib.request.Request(
    "https://parmana-api-real.vercel.app/v1/inbound/outcomes",
    data=body,
    method="POST",
    headers={
        "Authorization": f"Bearer {os.environ['PARMANA_PARTNER_KEY']}",
        "Content-Type": "application/json",
    },
)
with urllib.request.urlopen(request) as response:
    print(response.status, json.load(response))

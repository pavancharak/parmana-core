# Redeem an approved check once, before acting on it.
# DECISION_ID is the decisionId from the check.
import json
import os
import urllib.parse
import urllib.request

decision_id = urllib.parse.quote(os.environ["DECISION_ID"], safe="")
request = urllib.request.Request(
    f"https://parmana-api-real.vercel.app/v1/inbound/checks/{decision_id}/redeem",
    method="POST",
    headers={"Authorization": f"Bearer {os.environ['PARMANA_PARTNER_KEY']}"},
)
with urllib.request.urlopen(request) as response:
    print(response.status, json.load(response))

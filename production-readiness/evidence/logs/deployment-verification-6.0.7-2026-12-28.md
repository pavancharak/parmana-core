# Deployment verification, release 6.0.7

Release: 6.0.7
Date (UTC): 2026-12-28
Operator: Pavan Charak (owner)
Service: parmana-connect, production
Deployment ID: dpl_ccWpiPDbih2wXqFGcRXzYXdDgWT4 (status Ready, target production, Current)
Commit: 3256cb7 (merge of parmana-connect PR #74). The deployed package.json matches main.

## Steps

1. Health check through the deployment protection bypass: HTTP 200, body `{"status":"UP"}`.
2. Unauthenticated execute request to /execute: HTTP 403, body `release-only: send a signed release from parmana-core`. The service refuses unsigned requests.
3. Commit match: deployed source package.json has the same name, version and @parmana/crypto 6.0.7 and @parmana/envelope-verifier 6.0.7 as main at 3256cb7.
4. Startup without PARMANA_POLICY_DIR: the live service started and answers /health, confirming the change in parmana-connect PR #73.

## Problems found

- The first redeploy of this commit was rate limited by Vercel on the Hobby plan. The service was redeployed after the limit cleared. The failed attempt has no effect on the live service.
- The production key is alias/parmana-prod in ap-south-1. Its public key is set as PARMANA_PUBLIC_KEY and its fingerprint as PARMANA_EXPECTED_KEY_FINGERPRINT. An end-to-end signed release test is not yet run.

## Result

Pass for the deployment checks above. An end-to-end signed release test is still open.

# Runbook: runtime and infrastructure review (G8)

Purpose: review the settings that could change how the service runs or who can reach it.
Run this once per release cycle, before the owner record `runtime-infrastructure-review.json` is signed.

## Checklist

Answer each item yes or no, and note what you changed or checked.

1. **Hosting:** the host, region and plan match the approved decision record. No unexpected region or plan change since the last review.
2. **Secrets:** every secret is set in the host's dashboard, none is in the repository, and the protection bypass secret has been rotated within the last 90 days.
3. **Access:** the list of people who can deploy, change environment variables, or read the database is reviewed, and anyone who no longer needs access is removed.
4. **Database roles:** the service uses its own role, not the owner role, and the reader role used for checks has no write permission.
5. **Network:** the service accepts traffic only where it should. Deployment protection is on, and the allowed hosts list has not grown without a decision record.
6. **Dependencies:** the `@parmana/*` versions in use are the released ones, and no advisory from the last review is open against them.
7. **Logs and alerts:** errors reach a place someone reads, and no secret appears in logs.

## Evidence to save

Copy this block into `production-readiness/evidence/logs/runtime-infrastructure-review-<version>-<YYYY-MM-DD>.md`:

```
Release: <version>
Date (UTC): <YYYY-MM-DD HH:MM>
Reviewer: <name>
1. Hosting: <yes/no, note>
2. Secrets: <yes/no, note>
3. Access: <yes/no, note>
4. Database roles: <yes/no, note>
5. Network: <yes/no, note>
6. Dependencies: <yes/no, note>
7. Logs and alerts: <yes/no, note>
Changes made: <none, or describe>
Open items: <none, or describe>
```

## Pass criteria

Every item is answered and any "no" has an open item with an owner and a date. The review is rerun before the record expires.

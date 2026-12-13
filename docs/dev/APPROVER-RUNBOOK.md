# Approver runbook: signing a refund approval

**Status:** draft. **Owner:** Pavan Charak. Items marked **To confirm** are not settled and must be decided before the pilot.

The refund action is `payments:refund`, defined once in `scripts/approve-refund.ts` (`REFUND_APPROVAL_ACTION`).

---

## 1. What you are doing

When a refund needs approval, Parmana emails the approvers. You review the request and, if you agree, sign a short approval on your own computer. You give the signed file to the person submitting the refund.

Each approval covers one refund, for one payment, up to one amount, for 60 minutes, and can be used once.

- You never send your private key anywhere.
- Parmana never sees your private key.
- You do not log in to approve.

---

## 2. Before you can approve

Complete this before the pilot. You do not do it during a refund.

1. **Generate your key** on your own machine with `scripts/generate-approver-key.ts` (see the script's header for usage). Keep the private key secret.
2. **Register your public key** through the two-person approver change. One person proposes it; a different person approves it with a step-up signature. Until then, your approvals are refused.
3. **Grant the refund action.** Your key must be granted `payments:refund`. A key without that grant cannot approve refunds.

**To confirm:** who proposes and approves approver changes.

---

## 3. When the email arrives

The email subject reads **"Approval needed: [action] [payment] up to [amount]"**. The body shows the policy, the transaction ID, when the request was refused, who sent it, and the action, payment, maximum amount and signal.

Before you sign, check that:

- the amount matches what you expect to approve;
- you recognise the payment;
- the action is `payments:refund`;
- the email came from the address you expect.

If anything is wrong, do not sign. Report it (section 8).

**To confirm:** who receives the email (the `APPROVAL_EMAIL_TO` list), and whether one email is sent per refused request, including retries.

---

## 4. Sign the approval

Run this on your own machine:

```bash
npx tsx scripts/approve-refund.ts \
  --private-key-file ~/.parmana/<your-key>.private.pem \
  --approver-id <your approver id> \
  --key-id <your key id> \
  --resource-id <payment ID from the email> \
  --request-file request.json \
  --policy-file policies/payment-refund/1.0.0/policy.json \
  --max-amount <amount from the email> \
  --confirm-amount <the same amount, typed again> \
  --out approval.json
```

- **`--request-file`** is the request you reviewed, as JSON: `{ "action": "payments:refund", "intentTarget": "<payment id>", "intentParameters": { "amount": <amount> } }`. The `intentTarget` must be the payment named in `--resource-id`; the command refuses the file without it, because the server would refuse the approval. The approval is bound to this exact request, so any change after signing invalidates it.
- **`--confirm-amount`** must equal `--max-amount`. If they differ, nothing is signed.
- **`--policy-file`** is the refund policy file. The command reads its validity cap for `managerApproved` from it, so the approval lasts as long as the policy allows, and never more than 60 minutes. A policy with no cap gives 60 minutes. The command refuses `--ttl-seconds`.
- **`--out approval.json`** writes only the signed approval to a file.

The command does not contact Parmana.

---

## 5. Give the approval to the refund request

The signed file is sent with the refund request, in the signal the policy names. By default that is `signals.approvalArtifact`, with the approval signal set to true.

Give the file to the person or agent submitting the refund. You do not call Parmana yourself.

**To confirm:** how the file reaches the submitter (email, shared folder, ticket, or direct handoff), and whether it goes with the original request or a new one.

---

## 6. What happens next

Parmana checks the signature, the key and its grant, the payment, the amount, the expiry, and that the approval has not been used. If every check passes, the refund is released **once**, the approval is used up, and the decision is recorded in the signed trust record.

---

## 7. When an approval is refused

| What you see                            | Why                                              | What to do                                                                                    |
| --------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| No refund released                      | The approval was missing, or a check failed      | Check that the email matched what you signed. Sign again only if the request has not changed. |
| Refused: expired                        | 60 minutes passed                                | Review and sign a new approval.                                                               |
| Refused: already used                   | The approval was used once                       | Do not reuse it. Sign a new one if another refund is needed.                                  |
| Refused: key not trusted or not granted | Your key is not registered for `payments:refund` | Contact the approver administrator.                                                           |
| Refused: amount or payment mismatch     | The request changed after you signed             | Do not sign again until the request is reviewed.                                              |

---

## 8. Problems and emergencies

- **Lost or compromised key:** tell the approver administrator immediately. The key must be revoked through the two-person change. Revoking a key refuses every approval it has signed.
- **An email you did not expect:** do not sign. Report it to the approver administrator.
- **A refund you did not approve:** report it immediately. The operator can turn on the kill switch (`KILL_SWITCH_ENABLED=true`), which refuses new execution. It does not undo refunds already released.
- **Leaving the role:** the key must be revoked through the two-person change before or on your last day.

**To confirm:** the contact for each of these.

---

## 9. Approving other actions

The same steps apply to any policy that needs manager approval. Use the general command, `scripts/approve-action.ts`, in place of the refund command.

```bash
npx tsx scripts/approve-action.ts \
  --private-key-file ~/.parmana/<your-key>.private.pem \
  --approver-id <your approver id> \
  --key-id <your key id> \
  --capability <the action named in the email> \
  --resource-id <resource from the email> \
  --request-file request.json \
  --policy-file <the policy file> --signal <the approval signal name> \
  --out approval.json
```

- **`--capability`** is the action in the email subject. Your key must be granted that action.
- **`--policy-file` and `--signal`** together let the command apply the policy's validity cap. The approval lasts the smaller of 15 minutes and the policy's cap, and a longer `--ttl-seconds` is refused. Parmana enforces the cap on its own, so this only prevents signing something the server would refuse.
- **`--max-amount` and `--confirm-amount`**, when the email names an amount, must match, as for refunds.

The refund command is the same with the action fixed to `payments:refund`, `--policy-file` required, and validity taken from that policy's cap (at most 60 minutes).

**Decided:** the refund policy's validity cap is 3600 seconds (60 minutes), matching the refund command. The cap takes effect when the policy change that adds it is approved through the two-person process. Other policies' caps are still **to confirm**, set by each policy owner.

## 10. Quick reference

- Your key stays on your machine.
- One refund, one payment, one amount, once, 60 minutes.
- Check the email before you sign.
- Give the signed file to the person submitting the refund, never your key.
- Unexpected email or lost key: stop and report.

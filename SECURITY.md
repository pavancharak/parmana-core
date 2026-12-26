# Security Policy

Parmana is execution trust infrastructure: it authorizes and evidences
what automated systems do. A vulnerability here has more impact than in a
typical application, so we take reports seriously and ask that you
report privately rather than through a public issue.

## Reporting a vulnerability

Report it privately through GitHub: open this repository's **Security** tab and choose **Report a vulnerability**. GitHub keeps the report private between you and the maintainers. If that route is unavailable, email **founder@parmanasystems.com** instead.

Include:

- A description of the issue and its impact.
- Steps to reproduce, or a proof of concept if you have one.
- The commit or version affected.

We will acknowledge your report within 3 business days and aim to give
you a fix timeline or a clarifying question within 10. Please give us a
reasonable window to fix and deploy before any public disclosure.

## Scope

In scope: the runtime, policy engine, execution gateway, cryptographic
signing and verification, the connector SDK and the HubSpot, GitHub,
Slack and Paytm connectors, the REST API and its authentication, and the
envelope verifier. See [docs/internal/CLAIMS.md](docs/internal/CLAIMS.md) for exactly what each of
these claims to do today.

Out of scope: findings that require a compromised signing key or
compromised infrastructure to demonstrate (see the
[security limitations](https://docs.parmanasystems.com/security/limitations) page),
denial-of-service against the demo deployments, and social engineering.

## Threat model

[THREAT-MODEL.md](THREAT-MODEL.md) lists what Parmana protects, the attackers it is designed
against and those it assumes away, and for each threat the control, the evidence and the
residual risk.

## Published advisories

Fixed vulnerabilities with security impact are published as GitHub Security Advisories:
[github.com/pavancharak/parmana-core/security/advisories](https://github.com/pavancharak/parmana-core/security/advisories).
Every gap found and fixed, including those without an advisory, is recorded in
[docs/internal/VERIFICATION-GAPS.md](docs/internal/VERIFICATION-GAPS.md).

## Security challenge

[SECURITY-CHALLENGE.md](SECURITY-CHALLENGE.md) invites you to break Parmana's claims on a copy
you run yourself: what counts as a break, what does not, and how breaks are credited. It
covers local copies only, never the hosted API or the sandbox.

## Open security items

We list the items that are still open, so you can judge the current state for yourself. They are deferred, not forgotten. The full status, with owners and next steps, is in operator runbook KILL-SWITCH-OPERATIONS (private repository) (operator runbook KILL-SWITCH-OPERATIONS, kept in the private repository). Status as of 2026-10-26.

- **Two-person reset control.** The reset has been tested with two keys held by one person. That proves the mechanics, not the control. The control needs two named operators, each with their own key.
- **Third-party check of the kill switch (ADR-0017).** Not done. An independent party has to run the check and keep the evidence.
- **Signed status responses (G-118).** Status responses are unsigned until a signing key tied to the running build exists. The endpoint says so.
- **Key rotation.** Keys that were pasted into chat during setup are being rotated.
- **Probe retention job.** The retention guard exists, but nothing schedules it yet. Today no probe rows are deleted, so the one-year minimum holds.

## Acknowledged reports

We are happy to credit reporters by name in release notes, with your
permission, once a fix ships.

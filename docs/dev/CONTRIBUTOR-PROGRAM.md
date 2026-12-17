# Contributor recognition and endorsement

[Back to community](COMMUNITY.md) · [Developer docs index](README.md)

Status: **draft, proposed by the maintainers for owner review.** It takes effect once the owner accepts it (see [Open decisions](#open-decisions)).

Parmana is source-available and its core is Apache 2.0 licensed. We want to know who does good work on it, so that we can recognise them and, when they ask, vouch for them to other organisations. This document says how that works, what it does not do, and how contributors stay in control.

## Principles

1. **Opt-in.** Nobody is listed, ranked or endorsed without asking. A contributor chooses whether their name, profile and work are shown.
2. **Evidence, not scores.** Recognition rests on work anyone can inspect: merged pull requests, accepted issues, reviews, substantive Discussions answers and verified policy or connector examples. We do not publish a score or a ranking of people.
3. **Honest references.** An endorsement is a written statement from a maintainer about work they observed. It is not a guarantee of hiring, a certification, or a promise about future performance.
4. **No payment.** No one pays for recognition, endorsement, a listing or a place in this programme, and no one is asked to.
5. **Disclosed conflicts.** A maintainer who has a personal, financial or employment relationship with a candidate says so in any endorsement, and does not endorse a candidate they hire or manage in the same organisation.
6. **Revocable.** A contributor can withdraw consent, and ask for a published recognition to be removed, at any time. We remove it within 10 working days.

## What counts as contribution

| Area | Examples | Evidence |
| --- | --- | --- |
| Code | Merged pull request to `parmana-core` or a connector package | Merged PR link |
| Review | Substantive review that led to a change | Review link |
| Issues | Reproduced bug report, accepted feature design | Issue link |
| Policies and examples | A policy, tutorial or connector example that passes CI | PR link |
| Support | Answers in Discussions that other people found useful | Discussion link |
| Verification | Independent check of a signed record or a claim, reported with steps | Issue or Discussion link |

Volume is not the measure. One careful review of a security-relevant change can count for more than many trivial edits. Reporting a vulnerability privately under [SECURITY.md](../../SECURITY.md) is recognised, but the report and its details stay private unless the reporter agrees otherwise.

## Opting in

1. The contributor tells a maintainer (in a Discussion, an issue, or by writing to the address in [CONTRIBUTING.md](../../CONTRIBUTING.md)) that they would like to be recognised.
2. The maintainer records the consent in a private note, with the date and the scope the contributor chose:
   - **Public recognition:** name and GitHub handle listed on the contributors page, with the contributions they choose.
   - **Endorsement on request:** a maintainer may write a reference when the contributor asks for one.
   - Either or both. Consent can be narrower than either option.
3. The contributor may read what will be published before it goes live.

## Endorsement requests

A contributor who wants a reference for an employer or client:

1. Asks a maintainer privately. Do not post the request in a public issue, because it can contain the employer's name, the role, or personal details.
2. Says who the reference is for, and which contributions they want the maintainer to describe.
3. The maintainer writes a short reference covering only what they observed: the work, its scope, the quality of reviews or code, and how they worked with others. It states the maintainer's relationship to the contributor and any conflict of interest.
4. The reference is sent to the contributor, who decides whether to pass it on. We do not send references directly to recruiters or employers unless the contributor asks us to.

We will not write a reference for work we did not see, for someone we have not worked with, or for a person who has not asked.

## What this programme does not do

- It does not rank contributors, award titles, or publish a leaderboard.
- It does not promise interviews, jobs, contracts or commercial terms.
- It does not give any contributor authority over the project, its releases or its policies beyond the normal review process in [CONTRIBUTING.md](../../CONTRIBUTING.md) and [GOVERNANCE](../../governance/README.md).
- It does not use contributor data for any purpose other than this programme. Personal data is held under the project's privacy approach and is not sold or shared.

## Open decisions

These need an owner decision before the programme is switched on. They are listed here rather than decided in this document.

1. **Who may endorse.** Proposed: maintainers only, named in [CODEOWNERS](../../.github/CODEOWNERS).
2. **Outside pull requests.** [CONTRIBUTING.md](../../CONTRIBUTING.md) and [COMMUNITY.md](COMMUNITY.md) say outside pull requests are welcome. The idea-issue template says outside pull requests are not accepted. The two must agree before people are asked to contribute.
3. **Contact address.** [CONTRIBUTING.md](../../CONTRIBUTING.md) names `developer@parmanasystems.com`; [COMMUNITY.md](COMMUNITY.md) names `founder@parmanasystems.com`. One address should be used for recognition and endorsement requests.
4. **Public contributors page.** Whether to publish one at all, and where (repository file, website or Discussions).
5. **Discussions categories.** Whether to add a "Contributor recognition" category. This is a repository setting and needs an owner with admin access.

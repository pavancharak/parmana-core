# Contributor recognition and endorsement

[Back to community](COMMUNITY.md) · [Developer docs index](README.md)

Status: **draft, proposed by the maintainers for owner review.** It takes effect once the owner accepts it (see [Open decisions](#open-decisions)).

Parmana is source-available and its core is Apache 2.0 licensed. We want to know who does good work on it, so that we can recognise them and, when they ask, vouch for them to other organisations. This document says how that works, what it does not do, and how contributors stay in control.

## Principles

1. **Opt-in.** Nobody is listed, ranked or endorsed without asking. A contributor chooses whether their name, profile and work are shown.
2. **Evidence, not scores.** Recognition rests on work anyone can inspect: merged pull requests, accepted issues, reviews, substantive Discussions answers and verified policy or connector examples. We do not publish a score or a ranking of people.
3. **Honest references.** An endorsement is a written statement from the owner about work they observed. It is not a guarantee of hiring, a certification, or a promise about future performance.
4. **No payment.** No one pays for recognition, endorsement, a listing or a place in this programme, and no one is asked to.
5. **Disclosed conflicts.** The owner who has a personal, financial or employment relationship with a candidate says so in any endorsement, and does not endorse a candidate they hire or manage in the same organisation.
6. **Revocable.** A contributor can withdraw consent, and ask for a published recognition to be removed, at any time. We remove it within 10 working days.

## What counts as contribution

| Area                  | Examples                                                             | Evidence                 |
| --------------------- | -------------------------------------------------------------------- | ------------------------ |
| Code                  | Merged pull request to `parmana-core` or a connector package         | Merged PR link           |
| Review                | Substantive review that led to a change                              | Review link              |
| Issues                | Reproduced bug report, accepted feature design                       | Issue link               |
| Policies and examples | A policy, tutorial or connector example that passes CI               | PR link                  |
| Support               | Answers in Discussions that other people found useful                | Discussion link          |
| Verification          | Independent check of a signed record or a claim, reported with steps | Issue or Discussion link |

Volume is not the measure. One careful review of a security-relevant change can count for more than many trivial edits. Reporting a vulnerability privately under [SECURITY.md](../../SECURITY.md) is recognised, but the report and its details stay private unless the reporter agrees otherwise.

## Opting in

1. The contributor tells us (in a Discussion, an issue, or by writing to founder@parmanasystems.com) that they would like to be recognised.
2. The maintainer records the consent in a private note, with the date and the scope the contributor chose:
   - **Public recognition:** name and GitHub handle listed on the contributors page, with the contributions they choose.
   - **Endorsement on request:** the owner may write a reference when the contributor asks for one.
   - Either or both. Consent can be narrower than either option.
3. The contributor may read what will be published before it goes live.

## Endorsement requests

A contributor who wants a reference for an employer or client:

1. Asks the owner privately, at founder@parmanasystems.com. Do not post the request in a public issue, because it can contain the employer's name, the role, or personal details.
2. Says who the reference is for, and which contributions they want the owner to describe.
3. The owner writes a short reference covering only what they observed: the work, its scope, the quality of reviews or code, and how they worked with others. It states the owner's relationship to the contributor and any conflict of interest.
4. The reference is sent to the contributor, who decides whether to pass it on. We do not send references directly to recruiters or employers unless the contributor asks us to.

We will not write a reference for work we did not see, for someone we have not worked with, or for a person who has not asked.

## What this programme does not do

- It does not rank contributors, award titles, or publish a leaderboard.
- It does not promise interviews, jobs, contracts or commercial terms.
- It does not give any contributor authority over the project, its releases or its policies beyond the normal review process in [CONTRIBUTING.md](../../CONTRIBUTING.md) and [GOVERNANCE](../../governance/README.md).
- It does not use contributor data for any purpose other than this programme. Personal data is handled as described in [Data we hold](#data-we-hold).

## Tracking contributions

Contributions are recorded from public GitHub evidence. The private record stores a link and a date, not a judgement.

### What is tracked

| Source                                  | Counts as                          | Recorded in                                     |
| --------------------------------------- | ---------------------------------- | ----------------------------------------------- |
| Merged pull request                     | Code, docs or example contribution | Private record: date, PR number, title, link    |
| Accepted issue or reproduced bug report | Issue contribution                 | Private record: date, issue number, title, link |
| Substantive review that led to a change | Review                             | Private record: date, PR number, link           |
| Accepted answer in Q&A Discussions      | Support                            | Private record: date, Discussion title, link    |
| Verification report with steps          | Verification                       | Private record: date, issue or Discussion link  |

### How the sync works

1. A scheduled job in the private community repository reads public `parmana-core` activity through a read-only token.
2. It matches each author or commenter's GitHub handle against consent records. People who have not opted in are not tracked.
3. For each match, it adds one line to that person's private record.
4. The job never scores, ranks or labels anyone. It does not count reactions, upvotes or reply volume.

### What a maintainer decides

- Whether a reply that was not marked as accepted still counts (for example, a substantive answer to an unanswered question). The maintainer adds it by hand, with a note.
- Whether any tracked activity changes a person's standing in the programme. The job does not.

### Known gaps and how each is handled

1. **Unanswered or unmarked questions.** The sync records only accepted answers. To close the gap, a maintainer reviews each Q&A Discussion that has a substantive reply but no accepted answer, within 14 days of the last reply. The maintainer either marks the reply as the accepted answer (if the question author agrees) or adds it to the private record by hand, with a note saying why.
2. **Contributors who have not opted in.** They are not tracked, by design. Their public work stays visible on GitHub, but it is not recorded or shown on the contributors page. The join link is pinned in the Q&A category and in `CONTRIBUTING.md`, so anyone can opt in at any time, and their earlier public work is counted from that point on, with consent.
3. **Discussions access through GraphQL.** The sync is not switched on until it has passed a dry run. In dry-run mode the job writes a report of what it would record to the private repository, and does not write to any person's record. A maintainer checks the report against the Discussions it names. Only after that check does the job write records. The read-only token is limited to `parmana-core`, and its scope and expiry are recorded in the private repository.

## Data we hold

This section sets the limits on what we record about people. It applies to the programme and to any community records kept alongside it.

### Principles

- **Record what happened, not what someone is worth.** A record states an activity and its evidence (a link to a merged PR, a review, a Discussion). It never carries a rating, tier, score or ranking, and no tier or score is derived from activity.
- **Only what the person gives us.** We hold no personal data we have not asked for or that they have not provided. We do not import member lists from other services (newsletters, chat groups, event platforms) without each person's own consent.
- **Public and private are separate.** Public evidence is what already exists on GitHub. Anything else is private, and stored only where access is limited to the maintainers who need it.
- **Withdrawal is easy.** A person can withdraw at any time, and their private record is then deleted within 10 working days. Public evidence is removed on request, as described under [Opting in](#opting-in).

### What we store, and where

| Data                                                       | Public or private                                    | Purpose                                 | Kept until                                               |
| ---------------------------------------------------------- | ---------------------------------------------------- | --------------------------------------- | -------------------------------------------------------- |
| GitHub handle                                              | Public if the person opts in to recognition          | Identify the contributor                | Withdrawal                                               |
| Links to merged PRs, reviews, accepted issues, Discussions | Public (already public on GitHub)                    | Evidence for recognition or a reference | As long as the link stays public; removed on request     |
| Opt-in consent record: date, scope chosen, contact route   | Private                                              | Show what the person agreed to          | Withdrawal, plus 12 months for our own record of consent |
| Endorsement requests and the reference written             | Private, sent to the contributor                     | Respond to a request                    | 2 years, or sooner on request                            |
| Contact details (email)                                    | Private, only if the person gives them for a request | Reply to the request                    | Until the request is closed                              |

We do **not** store: name, email, employer, location, skills or availability in any public file. We do not store attendance, email-open or newsletter-engagement data. We do not record engagement levels.

### Onboarding

A person who wants recognition or a reference fills in one short form, which states:

1. What is recorded, and where it is visible.
2. That recognition and endorsement are optional and separate.
3. That they can change their mind at any time.
4. How long we keep each record (the table above).

No one is added to any private list, board or record until they have completed the form.

### Access

- Private records are visible only to maintainers named in [CODEOWNERS](../../.github/CODEOWNERS), on a need-to-know basis.
- Private records are not kept in a public repository, a public Project, or a public issue.
- Access is reviewed when a maintainer leaves the project.

### Retention and deletion

- Private records are deleted when their retention period ends, or within 10 working days of a withdrawal or a deletion request, whichever is sooner.
- A person can ask for a copy of their private record. We send it within 30 days.
- Deletion of public evidence is done by removing the recognition entry; the underlying GitHub contributions remain on GitHub, which is outside our control.

### Legal basis

Where data relates to people in India, we act under the Digital Personal Data Protection Act, 2023. Where it relates to people in the EU or UK, we act under the GDPR and UK GDPR. Consent is the basis for all private records, and it can be withdrawn. A maintainer should confirm this section with counsel before the programme starts.

## Decisions

The owner has decided the items below. Items 2 and 6 are still open.

1. **Who may endorse: decided.** Endorsements are written and sent by the owner only. Maintainers review code, but they do not write references.
2. **Outside pull requests: open.** The published position, in [README.md](../../README.md) and [COMMUNITY.md](COMMUNITY.md), is that contributions are welcome under [CONTRIBUTING.md](../../CONTRIBUTING.md). The idea-issue template was corrected to match. The owner must confirm this position.
3. **Contact address: decided.** Recognition, endorsement and withdrawal requests go to founder@parmanasystems.com. The general project contact in [CONTRIBUTING.md](../../CONTRIBUTING.md) is unchanged.
4. **Public contributors page: decided.** A page is published in `parmana-core`. It lists only people who opted in to public recognition, and each entry links to that person's own public work.
5. **Discussions category: decided.** A "Contributor recognition" category is added. This is a repository setting that an admin adds in GitHub's Discussions settings.
6. **Retention periods and legal basis: open.** Counsel must check the periods and the wording in [Data we hold](#data-we-hold) before the programme starts.

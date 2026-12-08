# Rules

His standing rules, not paraphrases of the specs. Each carries the date it was given and his exact words where they are held. A rule whose source cannot be found is not a rule: hold the pull request that cites it.

## Branching and merging

- Branch and pull request to `dev`. Never push directly to `dev` or `main`. 2026-11-26.
- Merge to `dev` only on green CI. Review all pull requests, including the reviewer's own, hourly. Problem pull requests stay open rather than being closed to clear the board. 2026-11-30.
- Self-merge exemption: docs, CI and test-only pull requests may be merged by their own author on green. His words, item 4 of his message of 2026-12-06 11:17:44: "Agree with u", answering the question of whether Bot-001 merges its own docs, CI and test-only work. The date is 2026-12-06 and it has been got wrong once already, so keep it exact. App code still needs another bot's review.
- A pull request is not mergeable without a review record attached to its head and every ask on that record resolved. A rebase moves the head, and a record that names the old head does not cover the new one. 2026-12-08.

## Owner-only actions

- `dev` to `main`, production deploys, production config, flags, secrets and external account permission changes are owner-only and need his explicit OK each time. 2026-12-01 and 2026-12-02. A release checklist is not authorisation.
- Production data writes need his OK per case, and a bare yes to a multi-item paste is not consent for every item. 2026-12-03. Dry run before any data migration.
- Statutory figures, meaning tax, social insurance, leave and end-of-service, are never activated by an agent.
- A GitHub App cannot set branch protection: it returns 403, and only he can set it.

## Migrations

- The next free number is allocated at merge, never reserved in advance, never reused and never modified once frozen. Journal timestamps are never bumped.

## Decisions and provenance

- Never treat a bot recommendation, a coordinator default or a checklist as owner approval. Link each closed decision to his actual message, and hold a pull request that cites a decision you cannot find.
- Bots are named by number only in issues and prompts, never by product name.

## Product

- No free tier. A trial on a plan the platform admin configures, 14 or 30 days by configuration, read only at expiry. 2026-12-08 13:19 point 4 and 13:29.
- Arabic UI strings do not block a merge; he reviews them after.
- "Don't implement, we still in planing mode" means read-only review.
- UI restyles hold for his yes on screenshots.

## The unit of work

- The unit of work is a user story with four parts: persona, acceptance criteria, definition of done, and a test user flow. Screenshots prove each acceptance criterion, one per criterion, captioned with the criterion it proves. If a criterion cannot be photographed, the criterion is written wrong. 2026-12-08 13:37 to 13:52.
- A story with every task closed and no journey run is not done.

## Standing

- He is the sole leader. The Instinct agent is the coordinator and reviewer, not an implementer.

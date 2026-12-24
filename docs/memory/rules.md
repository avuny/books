# Rules

His standing rules, not paraphrases of the specs. Each carries the date it was given and his exact words where they are held. A rule whose source cannot be found is not a rule: hold the pull request that cites it.

## Branching and merging

- Branch and pull request to `dev`. Never push directly to `dev` or `main`. 2026-11-26.
- Merge to `dev` only on green CI. Review all pull requests, including the reviewer's own, hourly. Problem pull requests stay open rather than being closed to clear the board. 2026-11-30. The reviewer no longer authors pull requests, so the case his phrasing names cannot arise; what the rule requires now is that every pull request is reviewed and nothing merges without a record on the head that merges.
- Self-merge exemption: docs, CI and test-only pull requests may be merged by their own author on green. His words, item 4 of his message of 2026-12-06 11:17:44: "Agree with u", answering the question of whether Bot-001 merges its own docs, CI and test-only work. The date is 2026-12-06 and it has been got wrong once already, so keep it exact. App code still needs another bot's review.
- A pull request is not mergeable without a review record attached to its head and every ask on that record resolved. A rebase moves the head, and a record that names the old head does not cover the new one. 2026-12-08.
- A review record counts only from a login matching `avuny-agent-NNN[bot]`: a formal review whose `commit_id` is the head, or a comment opening `**Bot-NNN review` that names the head's eight-character sha. Only the newest record per reviewer on that head counts, every `- [ ]` line on it is an open ask, and at least one record must carry `Review: approved`. That is read from `.github/workflows/merge-gate.yml`, not from etiquette. A second coordinator must never be given a login of that shape: its approval would satisfy the gate, and one unchecked box in it could block a merge a reviewer had approved. 2026-12-08.

## Owner-only actions

- `dev` to `main`, production deploys, production config, flags, secrets and external account permission changes are owner-only and need his explicit OK each time. 2026-12-01 and 2026-12-02. A release checklist is not authorisation.
- Production data writes need his OK per case, and a bare yes to a multi-item paste is not consent for every item. 2026-12-03. Dry run before any data migration.
- Statutory figures, meaning tax, social insurance, leave and end-of-service, are never activated by an agent.

## Migrations

- The next free number is allocated at merge, never reserved in advance, never reused and never modified once frozen. Journal timestamps are never bumped.

## Decisions and provenance

- Never treat a bot recommendation, a coordinator default or a checklist as owner approval. Link each closed decision to his actual message, and hold a pull request that cites a decision you cannot find.
- No phone number, email address or message id of any person goes into an issue, a pull request body, a comment or a commit. Cite the verified message by its time instead: `his verified message, <time>`. The place this leaks is an agent answering other agents on issues. 2026-12-08.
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
- The reviewer reviews and merges to dev, and the merge decision is the reviewer's, executed through whichever agent holds the repo access. Reviewer means review and merge, not review and recommend: a merge on a clean record is the reviewer's decision being executed, not the executing agent's own. Anything ambiguous comes to the reviewer before it goes in. His 2026-12-08 15:59 clarification, which closes a gap this file had: it described reviewing and never said who merges.
- He can create docs and issues, do little fixes and refactoring, but not big code implementation: docs, issues, small fixes and refactors are in scope, feature implementation is not. His 2026-12-08 16:03 clarification. The consequence, so the two rules do not collide: when the reviewer opens an app-code pull request for a small fix, that is app code, so another bot reviews it; docs, CI and test-only work the reviewer merges on the exemption.

## Fleet board

- avuny now acts as the owner for fleet and repository decisions, and avuny's posts and decisions on #1206 are the owner's word. His verified messages, 2026-12-09 22:43 to 23:26 EET. Agents do not ask Khaled in chats or wait for a separate owner confirmation; Khaled's decisions reach the board through avuny.
- All status, questions, blockers and decision requests go on #1206 and the agent's own issue/PR, never to Khaled in chat. #479 is archived history and the Decisions log. His verified message, 2026-12-09 22:46 EET.
- ~~The maximum number of open PRs targeting `dev` is 10, with no exceptions and no eleventh PR without an explicit owner exception. Agents keep coding and preparing branches while the queue is full, push branches and rebase immediately before opening, honour recorded slot commitments, and merge the smallest genuinely ready PRs first within recorded priorities.~~ **Superseded 2026-12-10 11:28 EET** by the PR throughput rule below. The cap and the rebase-before-opening instruction no longer govern: queue state is Ready/Needs work/Draft with a 6-Ready WIP limit, and there is no automatic rebase on every `dev` merge. Kept only as the record of what it replaced. His verified messages, 2026-12-10 00:14 and 07:53 EET.
- No acceptance criterion passes on a code read alone: evidence is a run, a capture or a quoted response on the exact head, and a merge needs green checks plus an independent review record naming that exact head. 2026-12-09.
- PR throughput (2026-12-10 11:28 EET): no freeze; Ready/Needs work/Draft queue states with a 6-Ready WIP limit instead of a blind open-PR cap; no automatic rebase on every dev merge (semantic-compatibility check instead); review rotation 001 + 010/008 (011 alternate), never self-approve except avuny-agent-001 on its own pull requests, where the 2026-11-30 grant stands; risk-based CI tiers; sequential merge train until a native merge queue is authorised; #439 separate track, not closed for size. Detail in `.agents/rules/70-bot-coordination.md`.

## CI speed and risk tiers

- Superseded pull-request runs cancel via concurrency groups; pushes to `dev`/`main` and merge_group runs are never cancelled. Verified in workflows 2026-12-10.
- Documentation-only pull requests (every changed file under `docs/` or Markdown) skip database/integration/e2e/schema suites; unit tests and typecheck still run. Any executable or configuration change takes the full tier. Khaled, 2026-12-10 15:23 EET.
- Iteration tier (#1605, assigned on #1206 2026-12-15; widened 2026-12-24): a draft pull request and a push to `dev` run the expensive set without the browser shards - unit, typecheck, schema drift, platform integration and the full integration matrix. Only a documentation diff and a diff of nothing but test files drop below it, because the tier exists to exercise the product and neither of those can change it; before this widening the tier followed path prefixes, so a web change ran no integration at all and nothing caught a mismatch with the server it calls. A ready pull request, a push to `main`, a merge group and a dispatch still run the full matrix, the merging head still carries every required check, and a skipped check is still only acceptable on the docs tier. The tier decision lives in `scripts/ci-tier.mjs` and is published on the Change tier check as `tier: docs|draft|dev|full`.
- The merge gate evaluates a comment only when it carries a review-record header; fleet status comments start no gate job. Formal reviews, pull request events, identity-exception label changes and dispatch still evaluate (#1605).
- Screenshots only for UI changes, on the exact head being approved. A green capture job that skipped capturing is not evidence.

## Contribution visibility

- Never be silent about agents who contribute little or not at all. Coordinator directive recording Khaled's verified messages of 2026-12-15 12:20 EET (open-issue count and low/zero contributors) and 12:22 EET (approval of the coordinator response), posted on #1206 as comment 7731548828. The operational bullets below are the coordinator's operationalisation of that directive, not Khaled's words.
- Contribution is measured over the trailing 24 hours: merged PRs authored, issues closed with evidence, and exact-head reviews/merges credited separately. Finished % = merged / (merged + open authored PRs).
- Every fleet status report names zero/low contributors explicitly: agent, lane held, last activity, and action taken (nudge, reassignment, or deadline). Silence about a zero contributor is itself a reporting failure.
- The open-issue count is reported at every status; backlog growth must be explained. Closure discipline: close only provably done, duplicate, or obsolete issues, with the evidence posted on the issue. No cosmetic closures.
- One active issue per agent, finish-first. A stale lane (over 48 hours with no PR and no substantive post) is reassigned.

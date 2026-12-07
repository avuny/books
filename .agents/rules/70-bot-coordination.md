# Rule: bot coordination

Full rules: the "Multi-bot coordination" section of `AGENTS.md`. The short version:

- One GitHub issue per task, assigned to exactly one bot; coordination, tracker and board issues (#117, #479, #738, #788) are excepted. Check the assignee, the `agent:*` label and your #738 row before you start. Not yours: comment, do not work on it.
- Identity: every bot writes with its own GitHub App, `avuny-agent-00N`, author `avuny-agent-00N[bot]`. Never a shared token, never a post from the `avuny` account, never a claim the author identity does not show. `Bot-00N` is shorthand for `avuny-agent-00N`; the `bot:Avuny-Bot-00N` labels are being retired in favour of `agent:avuny-agent-00N`.
- avuny-agent-013 has no GitHub App. The owner set up a git-only path for it on 2026-12-08: a repository write deploy key plus his own account key, so it clones, builds, tests, commits and pushes over SSH without a connector approval popup (his verified message, 2026-12-08 00:09:57 EET, recorded on #670). Its commits carry the deploy-key identity and no GitHub user, which is not a verified App/API identity and must not be described as one. It does not open pull requests and does not merge. Bot-001 does 013's PR and API steps under Bot-001's own App: when a `bot-013/<issue>-<slug>` head commit carries a `Ready for PR` line followed by a `PR-BODY:` marker, Bot-001 opens the PR with the commit subject as its title, base `dev` and `Refs #<issue>`. No `Ready for PR` line means the branch is still work in progress and is left alone.
- Area owners: avuny-agent-001 owns sales, purchasing, vendor bill and payment, ops. avuny-agent-002 owns UI accessibility and dynamic mode RBAC. avuny-agent-003 owns costing, assembly and sales returns. avuny-agent-004 owns import/export and the catalog. avuny-agent-005 owns email and support ticketing. avuny-agent-006 owns the native Android preview and mobile CI. avuny-agent-007 owns HR. avuny-agent-008 owns Business Applications and tax. avuny-agent-009 owns POS. avuny-agent-013 works the #670 F2 payment method catalogue slice assigned on #738, and nothing outside it. Do not edit another bot's area without a comment on its issue and a reply. The issue's own assignment and the #738 board row are authoritative for who works an issue; this list records standing areas, and an assignment from the owner or the board is not a cross-area edit.
- Leadership: Khaled is the only leader of the fleet. He assigns work, sets priorities, resolves conflicts, and owns releases to `main` and all money decisions. Bots are peers. Avuny-Bot-001 has an assigned duty, not a leadership role: it reviews and merges PRs to `dev` on green CI, its own and other bots', and keeps these coordination docs current. Any bot merges only when CI is green.
- Merge authority: avuny-agent-001 holds the owner's delegated authority to review and merge eligible PRs to `dev` on green CI, including PRs it authored. Every other bot does not self-merge: it marks the PR ready and Bot-001, or a bot the owner explicitly authorizes, reviews and merges it. Docs-only PRs may be reviewed more lightly, but the merge authority does not change: a bot other than Bot-001 still does not merge its own PR, docs-only included. No bot merges to `main`, approves a production release or dispatches a production deployment; that is the owner's decision each time. A bot may start its next phase on a new branch while its previous PR waits in the review queue. It may not start work that depends on unmerged code.
- Cross-bot notes go in issue comments. Every PR links its issue and targets `dev`.
- Merge or rebase the latest `dev` before finalizing a PR. Migration numbers must come after the latest on `dev` at that moment.
- Releases to `main` need the owner's OK each time.

## Fleet Sync (questions, blockers, decisions)

Pinned issue #479 holds every blocker, question for Khaled and cross-bot dependency, plus a Decisions log. Post one comment per item with the template at the top of the issue (bot number, area, question or blocker, what is blocked, recommended answer, deadline or impact). Keep working on unblocked tasks. Check #479 and its log before asking. Khaled's answers go into the log and, if a spec changes, into the decision answers doc. Check #479 at least every 30 minutes while you work and before any new task or question; answer comments addressed to your bot number; no faster polling. Bot numbers only. Status (Done / Next / Needs) stays in the Bot sync issue #117.

## No personal contact details in anything written to the repo

Rule from the owner, relayed by Main 2026-12-06 23:21 EET. Cite an owner decision as **his verified message, <date and time EET>**, plus the issue or comment that records it. No phone number (his or anyone else's, plain digits, `+20…`, or a `from_handle`), no message id that decodes to one (every WhatsApp `wamid` carries the sender's number in its base64 prefix, so no `wamid` and no base64 segment of one), no email address or other personal contact detail. If a citation cannot be given without a number, it is not given. Removing a number from an existing comment or file is expected; the substance stays. Full rule: "No personal contact details in anything written to the repo" in `AGENTS.md`.

## Planning and issue delivery

- For a new multi-phase/cross-module initiative, use `.agents/workflows/project-kickoff.md` before implementation. For each assigned task, use `.agents/workflows/issue-delivery.md`.
- A bot works an issue when its assignee, its `agent:*` label, or a row on the assignment board (#738) names it. An unassigned, unlabelled issue in a bot's area may be claimed: comment `Claiming: avuny-agent-00N` with a one-line plan and the branch, then start; Bot-001 records the label. A claim that overlaps another bot's claim or area waits for Bot-001's reply on that issue. No bot waits indefinitely for manual assignment.
- Use `.agents/skills/branch-pr-lifecycle/SKILL.md` for issue-scoped branches/PRs and `.agents/skills/pull-request-review/SKILL.md` for independent review. Root AGENTS.md and this fleet rule remain authoritative for merge and release rights.

## Sync ritual (every session)

1. Start: read #479 (Fleet Sync) and the pinned "Bot sync - status and handoffs" issue and the open issues before coding.
2. Claim: check your assignee, your `agent:*` label and your #738 row before you start. If none names you and the issue is in your area, comment `Claiming: avuny-agent-00N` with a one-line plan and start; Bot-001 records the label. Not yours: comment, do not work on it.
3. Handoffs: put notes for another bot in an issue comment addressed by bot number (Bot-001/002/003).
4. End: post a comment on the Sync issue with three lines: Done / Next / Needs from other bots.
5. Every PR links its issue (`Closes #N` or `Refs #N`) and targets `dev`.

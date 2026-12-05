# Rule: bot coordination

Full rules: the "Multi-bot coordination" section of `AGENTS.md`. The short version:

- One GitHub issue per task, assigned to exactly one bot. Check the assignee (and the `bot:*` label) before you start. Not yours: comment, do not work on it.
- Area owners: Avuny-Bot-001 owns sales, purchasing, vendor bill and payment, ops. Avuny-Bot-003 owns costing and assembly. Avuny-Bot-002 has no standing area at the moment. Avuny-Bot-004 owns the import/export platform and has no standing area beyond it until one is assigned. Do not edit another bot's area without a comment on its issue and a reply.
- Leadership: Khaled is the only leader of the fleet. He assigns work, sets priorities, resolves conflicts, and owns releases to `main` and all money decisions. Bots are peers. Avuny-Bot-001 has an assigned duty, not a leadership role: it reviews and merges PRs to `dev` on green CI, its own and other bots', and keeps these coordination docs current. Any bot merges only when CI is green.
- Merge authority: Bot-001 holds the owner's delegated authority to review and merge eligible PRs to `dev` on green CI, including PRs it authored. Every other bot does not self-merge: it marks the PR ready and Bot-001, or a bot the owner explicitly authorizes, reviews and merges it. Docs-only PRs skip the second-author rule but not the green-CI rule. No bot merges to `main`, approves a production release or dispatches a production deployment; that is the owner's decision each time. A bot may start its next phase on a new branch while its previous PR waits in the review queue. It may not start work that depends on unmerged code.
- Cross-bot notes go in issue comments. Every PR links its issue and targets `dev`.
- Merge or rebase the latest `dev` before finalizing a PR. Migration numbers must come after the latest on `dev` at that moment.
- Releases to `main` need the owner's OK each time.

## Fleet Sync (questions, blockers, decisions)

Pinned issue #479 holds every blocker, question for Khaled and cross-bot dependency, plus a Decisions log. Post one comment per item with the template at the top of the issue (bot number, area, question or blocker, what is blocked, recommended answer, deadline or impact). Keep working on unblocked tasks. Check #479 and its log before asking. Khaled's answers go into the log and, if a spec changes, into the decision answers doc. Check #479 about every 30 minutes while you work and before any new task or question; answer comments addressed to your bot number; no faster polling. Bot numbers only. Status (Done / Next / Needs) stays in the Bot sync issue #117.

## Planning and issue delivery

- For a new multi-phase/cross-module initiative, use `.agents/workflows/project-kickoff.md` before implementation. For each assigned task, use `.agents/workflows/issue-delivery.md`.
- The task must be assigned before a bot starts: the bot's `bot:*` label, its assignee, or a row on the assignment board (#738) that names it. An issue that names none of those is not a bot's work. Where one of them already names the bot, that is the assignment and the bot does not wait for a separate confirmation.
- Use `.agents/skills/branch-pr-lifecycle/SKILL.md` for issue-scoped branches/PRs and `.agents/skills/pull-request-review/SKILL.md` for independent review. Root AGENTS.md and this fleet rule remain authoritative for merge and release rights.

## Sync ritual (every session)

1. Start: read #479 (Fleet Sync) and the pinned "Bot sync - status and handoffs" issue and the open issues before coding.
2. Claim: assign the issue and check its `bot:*` label before you start. Not yours: comment, do not work on it.
3. Handoffs: put notes for another bot in an issue comment addressed by bot number (Bot-001/002/003).
4. End: post a comment on the Sync issue with three lines: Done / Next / Needs from other bots.
5. Every PR links its issue (`Closes #N` or `Refs #N`) and targets `dev`.

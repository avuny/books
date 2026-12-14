# Work Tracking — Bots and Human Contributors

This document defines how Avuny implementation work is claimed, executed, handed off and marked complete. It applies to every module and issue, including work performed by a new bot or human who has no prior conversation context.

## 1. The sources of truth

Use each artifact for one purpose; do not duplicate or invent status.

| Artifact | Owns |
|---|---|
| Architecture / SPEC | Product rules, domain ownership, invariants and acceptance criteria |
| IMPLEMENTATION-PLAN | Phase order, task boundaries, dependencies and gates |
| GitHub issue | The assignable unit of work, current owner, actionable scope, issue checklist and blockers |
| PROGRESS.md | Evidence-based implementation state, merged PRs, tests run, decisions, gaps and next action |
| TEST-PLAN.md | Required automated test coverage and verification expectations |
| Pull Request | Actual code/docs change under review; links issue and reports CI/review evidence |
| Package `*.todo.md` | Local package implementation checklist required by that package's AGENTS.md |

**A GitHub issue does not replace the spec. A progress checkbox does not replace test evidence. A PR being open does not mean its issue is Done.**

For the current shared ERP initiative, start from:
- [Shared ERP Foundations delivery tracker #653](https://github.com/avuny/books/issues/653)
- [Operational Branches tracker #654](https://github.com/avuny/books/issues/654)
- [Financial Operations tracker #655](https://github.com/avuny/books/issues/655)
- [POS tracker #656](https://github.com/avuny/books/issues/656)

## 2. Ownership and assignment

- Khaled is the product owner and controls priorities, assignments, cross-team conflict resolution, owner decisions and releases.
- Issues are intentionally created **unassigned**. Do not assume an area label means ownership.
- Khaled assigns issues to bots or human developers. A human may request assignment/claim in an issue comment and start only after owner confirmation. Bots follow root AGENTS.md and `.agents/rules/70-bot-coordination.md`: a bot works an issue when its assignee, its `bot:*` label, or a row on the assignment board (#738) names it. An unassigned, unlabelled issue in a bot's area may be claimed: comment `Claiming: Bot-00N` with a one-line plan and the branch, then start; Bot-001 records the label. A claim that overlaps another bot's claim or area waits for Bot-001's reply on that issue. No bot waits indefinitely for manual assignment.
- Use GitHub Assignees for the current accountable contributor. For a bot, add the corresponding existing `agent:avuny-agent-00N` label only when that bot is actually assigned. The `bot:Avuny-Bot-00N` labels are the pre-App names, still present on older issues and being retired, so no new one gets added. Area labels describe scope, not ownership.
- One contributor should own one bounded issue at a time unless Khaled explicitly approves parallel work.
- Reviewers are separate from implementers; follow the repository's bot coordination/review rules in root AGENTS.md and `.agents/rules/70-bot-coordination.md`. Use `.agents/skills/pull-request-review/SKILL.md` for independent review.

## 3. Start / claim protocol

Before changing code:

1. Read this document, the overall tracker and the relevant concept tracker.
2. Read the issue completely, including dependencies, scope, acceptance criteria and Done checklist.
3. Read the linked SPEC, IMPLEMENTATION-PLAN, PROGRESS and TEST-PLAN, plus root and all relevant package/app AGENTS.md files.
4. Inspect current `dev` code, migrations, tests, open PRs and related issues. Do not implement a stale assumption from the docs without verifying current code.
5. Check whether another contributor already claimed the issue or is editing the same contracts, schemas, generated clients or migration journal.
6. Verify assignment before starting. A bot works an issue when its assignee, its `bot:*` label, or a row on the assignment board (#738) names it. An unassigned, unlabelled issue in a bot's area may be claimed: comment `Claiming: Bot-00N` with a one-line plan and the branch, then start; Bot-001 records the label. A claim that overlaps another bot's claim or area waits for Bot-001's reply on that issue. No bot waits indefinitely for manual assignment. A human developer requests assignment/confirmation first. Once ownership is explicit, comment:
   - `Status: In Progress`
   - `Owner: @handle (or Bot-00N)`
   - `Plan: ...`
   - `Branch: ...` once created
   - `Next checkpoint: ...`
7. Create a bounded branch from latest `dev` using `.agents/skills/branch-pr-lifecycle/SKILL.md` (recommended: `feat/<issue>-<slug>`, `fix/<issue>-<slug>`, `docs/<issue>-<slug>` or `chore/<issue>-<slug>`). One issue should normally correspond to one reviewable PR.

If you cannot claim it, do not edit overlapping files. Pick another unblocked issue and notify Khaled when assignment is unclear.

## 4. During implementation

- Implement only the issue's scope. Do not silently expand into a neighboring phase.
- Follow root and package/app AGENTS.md, type/contracts/database/server/web/mobile conventions and existing module ownership.
- Before a migration, inspect latest `dev` and migration journal; do not guess migration numbers.
- Keep tenant isolation, resource/action RBAC, product entitlements, branch scope, warehouse/account/register scope and App Mode access separate.
- Do not bypass source modules or write journal/stock projection rows directly when an owning service exists.
- Add tests as behavior is built. Prefer focused tests first, then required integration/e2e coverage.
- Never mark a task Done because code compiles or because a PR is open.
- If an owner decision blocks one part, record it and continue with independent work; do not guess money, legal, statutory, security or release decisions.

## 5. Issue status and progress language

GitHub issue state is open/closed; use issue comments and PROGRESS.md for the detailed working state:

| Status | Meaning | Required update |
|---|---|---|
| Not started | Open, no active contributor | No progress claim |
| In progress | Contributor has claimed and started work | Owner, plan, branch and next checkpoint on issue |
| Blocked | A dependency or owner decision prevents this slice | Exact blocker, why it blocks, recommendation, affected tasks and next unblocked issue |
| In review | A PR is open/draft or review/CI is running | Link PR, CI state, review feedback and next action |
| Done | PR merged and all Done criteria evidenced | Close issue; update all progress/spec/test tracking in the merged PR |

Use `[ ]` for not started, `[~]` for in progress, `[blocked]` (or an explicit blocker note) for blocked, and `[x]` only for Done. Never use `[x]` when a PR is merely open.

For an owner decision, add the existing `needs-owner-decision` label and post the question using the format in Fleet Sync #479. Do not invent an unrecognized status label.

## 6. PR and documentation synchronization

Every implementation PR must:

1. Include `Refs #ISSUE_NUMBER` in its body (use `Closes #ISSUE_NUMBER` only when the issue will truly be Done on merge), and use `.github/PULL_REQUEST_TEMPLATE.md`.
2. Name the phase/slice and summarize scope, out-of-scope items, migration safety, tests and remaining risks.
3. Update the relevant module `PROGRESS.md` in the same PR:
   - phase/status board;
   - issue/PR mapping;
   - evidence and exact test commands/results;
   - migration/reconciliation evidence;
   - open decisions/deferred acceptance criteria;
   - the next unblocked action.
4. Update SPEC or IMPLEMENTATION-PLAN when implementation reveals a real policy/contract change; do not silently diverge code and docs.
5. Update TEST-PLAN when acceptance criteria or test strategy change.
6. Update every touched package/app `*.todo.md` as required by that package's AGENTS.md.
7. Update `docs/features/REGISTRY.md` when module status changes.
8. Update the concept tracker and overall tracker when a phase is completed or a dependency changes materially.

**The issue body is the assignment contract; PROGRESS is the durable module status log; the merged PR is the evidence.** If these disagree, do not guess: inspect merged code/CI, then reconcile the issue and docs.

## 7. Definition of Done

A task/phase may be closed only when all applicable items are true:

- Every acceptance criterion has evidence or has been explicitly deferred by Khaled with a linked decision.
- Required tests exist and pass; exact commands and results are recorded.
- Typecheck, lint, code generation and relevant CI checks pass.
- Database changes have fresh/legacy migration evidence and no unapproved production migration has been run.
- Tenant, permission, entitlement, branch/account scope, audit, idempotency, concurrency and reversal invariants are verified where relevant.
- Accounting/stock/subledger totals reconcile to source documents and the General Ledger where relevant.
- EN/AR, RTL, accessibility, supported platforms and visual checks pass for changed UI.
- Docs and package TODOs are synchronized in the merged PR.
- PR is merged to `dev`; issue is closed only after merge and verification.

If any criterion is not applicable, state why in the PR and issue rather than silently deleting it.

## 8. Handoff and resuming unfinished work

Every handoff must be understandable without chat context. Leave a comment on the issue with:

```text
Status: In Progress / Blocked / In Review
Owner: @handle or Bot-00N
Branch / PR:
Completed:
Changed paths:
Tests run (exact commands + results):
Migration / data reconciliation:
Open decisions / blockers:
Next action (one concrete step):
```

A new bot or human resuming an unfinished issue must:
- inspect the current assignee and latest issue comments;
- inspect linked PRs, branch head and latest dev;
- read the linked PROGRESS Next action and compare it with actual merged code;
- rerun or validate reported tests when evidence may be stale;
- continue from the first unchecked acceptance criterion, not restart completed work;
- update the issue and PROGRESS before handing off again.

Do not trust a checklist alone if the code/test evidence says otherwise. If a prior contributor left unmerged or unverified work, inspect it and report accurately before building on top.

## 9. Blockers and coordination

- Product, accounting, legal, statutory, provider, security-policy and production-release decisions are raised to Khaled via [Fleet Sync #479](https://github.com/avuny/books/issues/479).
- Bot session Done/Next/Needs from other bots summaries go to [Bot Sync #117](https://github.com/avuny/books/issues/117), following its exact template.
- A blocked contributor must continue with another unblocked task; never wait idle for an answer.
- Cross-module contracts/schema changes require an explicit owner and coordination comment before multiple bots edit the same files.
- Dependencies must be linked in both the task issue and the concept tracker; update IMPLEMENTATION-PLAN/PROGRESS when dependency order changes.

## 10. Existing overlapping work to reuse

For the shared Branches/Financial Operations/POS initiative:
- [Sales Returns #162](https://github.com/avuny/books/issues/162) owns return stock/credit lifecycle; POS consumes it.
- [POS barcode/SKU omni-field #572](https://github.com/avuny/books/issues/572) owns shared item search integration; POS must reuse it.
- [App Modes POS shell #624](https://github.com/avuny/books/issues/624) owns specialized workspace shell/navigation; it does not implement POS register/checkout/finance.
- HR Expenses #470 and Payroll #469 retain their source-domain ownership and existing approval/statutory gates.

---
End of work tracking protocol.

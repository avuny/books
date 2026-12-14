---
name: issue-decomposition
description: Convert an approved implementation plan into non-overlapping, independently assignable GitHub tracker and task issues with dependencies and measurable completion criteria.
---

# Issue Decomposition Skill

Use after repository analysis and the plan are stable. Do not create implementation issues from an unreviewed guess or create duplicate issues for work already owned elsewhere.

## 1. Search before creating

Search repository issues (open and closed as needed), PRs and active branches for:
- same module or capability;
- same phase/task ID;
- bug/follow-up issues;
- current bot ownership and cross-module dependencies;
- in-flight or merged implementations.

Reuse/expand the owning issue when the work is the same. Create a follow-up only for a genuinely new scope. Reference existing issues such as a return module or shared search field instead of cloning their work into a POS issue.

## 2. Issue hierarchy

Use:
1. **Overall initiative tracker** — objective, invariants, high-level dependencies, links to concept trackers and all phase issues.
2. **Concept/module tracker** — owns the task table for a separately governed domain.
3. **Task issue** — one bounded, assignable delivery unit.

GitHub sub-issue functionality is optional. If not explicitly supported/available, use ordinary Markdown issue links and a parent tracker table. Do not imply a native parent-child relationship where only links exist.

Avoid an issue per trivial code edit. A task issue should represent a reviewable outcome that one contributor can own and one PR can usually deliver. Split when the change spans different owners, risky schema boundaries, separate approval gates or unrelated release outcomes.

## 3. Required task issue structure

Every issue must contain:
- Title with module/phase/task ID and outcome.
- Parent overall/concept tracker links.
- Goal: user/system outcome.
- Read first: exact SPEC, IMPLEMENTATION-PLAN, PROGRESS, TEST-PLAN, relevant architecture/ADR and AGENTS files.
- Scope: bounded deliverables.
- Out of scope: neighboring features explicitly excluded.
- Dependencies: linked issue numbers and why they block; note independent work that can proceed.
- Acceptance criteria: observable checkbox statements, testable and unambiguous.
- Test/verification expectations, including data reconciliation or migration preflight where relevant.
- Definition of Done: code/doc changes, tests, locale/security, typecheck/lint/CI, merged PR and progress sync.
- Handoff/resume protocol: changed paths, branch/PR, tests run, decisions/blockers, exact next action.
- PR linking instruction: Refs #N or Closes #N only where issue closure on merge is correct.

Do not leave placeholder tokens such as #<ISSUE> or Refs #ISSUE_NUMBER in created issues. Read the created issue number back and verify its body after creation.

## 4. Dependency design

- Use stable phase and slice IDs that match IMPLEMENTATION-PLAN and PROGRESS.
- Build a DAG: no circular dependencies. Explicitly separate hard prerequisites from coordination notes.
- A shared service contract must precede its consumers; the consumers must not duplicate the service while waiting.
- A channel/UI phase must not be a prerequisite for the enterprise-wide domain foundation unless there is real code-level dependency.
- Split cross-domain integrations by source-domain owner when parallel implementation is useful.
- Keep discovery/owner decision gates ahead of migrations or irreversible behavior.
- When two teams need the same shared contract/schema, name one owner issue and make consumer issues depend on it.

## 5. Assignment and labels

Follow root AGENTS.md and .agents/rules/70-bot-coordination.md exactly:
- Khaled owns priorities and bot/human allocation.
- Do not infer assignment from area:* labels.
- Do not invent ownership: do not assign a bot or add its `bot:*` label when the owner's allocation is not already recorded.
- A bot starts work only where its `bot:*` label, its assignee, or its row on the assignment board (#738) names it. Those are the authorized claim paths, and a bot does not wait for a separate per-issue confirmation when one of them already names it.
- Merge authority follows `.agents/rules/70-bot-coordination.md`: Bot-001 merges eligible PRs to `dev` on green CI, other bots do not self-merge unless the owner authorizes them, and no bot merges to `main` or approves a production release.
- Leave newly created issues unassigned when the owner intends to allocate them later. A human contributor should request the assignment/claim before starting if ownership is unclear.

Use existing labels discovered from the repository. Never guess a label name. If a needed label is missing, report it or create only when permissions and explicit conventions allow.

## 6. Synchronize docs and issues

After creating the issues:
- Put every issue number/link into the overall tracker and concept tracker.
- Put the same issue number, scope label and status in the module PROGRESS.md.
- Ensure implementation-plan task IDs match issue IDs and dependency order.
- Update docs index/feature registry only when their contents need to change.
- Verify issue body links, dependency links, acceptance criteria and parent tracker links by fetching the created issues.
- Confirm issue numbers are correct; never assume sequential issue numbers before the API returns them.

## 7. Done / status semantics

Use these meanings consistently:
- Not started: open, no active contributor.
- In progress: contributor has accepted assignment and started; branch/plan checkpoint recorded.
- Blocked: dependency/owner decision blocks this slice; exact blocker and next unblocked task recorded.
- In review: PR open or review/CI pending.
- Done: PR merged, acceptance criteria and Definition of Done evidenced, PROGRESS/trackers synchronized; then close the issue.

Do not close issues when code is merely committed, pushed or opened as a PR.

## 8. Verification checklist

Before finishing issue creation, confirm:
- [ ] No duplicate issue already owns the work.
- [ ] Every task is bounded and independently understandable.
- [ ] Dependencies form a directed acyclic graph.
- [ ] Every task references exact current docs and its tracker.
- [ ] Acceptance criteria and Definition of Done are present.
- [ ] All created issues have correct issue numbers in their PR instruction.
- [ ] Tracker and PROGRESS tables reference every task issue.
- [ ] Assignment is left to the owner unless explicitly instructed.

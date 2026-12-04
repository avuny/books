# Workflow: deliver one assigned GitHub issue

Use for each implementation or documentation task after an approved plan and issue exist. This workflow is the repeatable path for bots and human developers.

## Phase 0 — Session sync and claim

1. Read root AGENTS.md and relevant nested AGENTS.md.
2. Read .agents/rules/70-bot-coordination.md and docs/WORK-TRACKING.md.
3. For bots, read Fleet Sync #479, Bot Sync #117 and open issues as root AGENTS directs.
4. Verify issue assignee and bot:* label. An unassigned/unlabelled issue is not an invitation for a bot to start; ask on the issue and wait for owner assignment/confirmation.
5. Read linked SPEC, IMPLEMENTATION-PLAN, PROGRESS, TEST-PLAN, architecture/ADR and parent tracker.
6. Inspect actual dev code and current open PRs/branches; check no conflicting work.

**Gate 0:** issue ownership and scope are clear; prerequisites are merged or otherwise satisfied.

## Phase 1 — Plan the slice

Comment on the issue with:
- owner;
- intended approach;
- files/packages likely touched;
- branch name;
- test strategy;
- migration/data impact;
- owner decisions/blockers;
- first checkpoint.

Do not expand the issue silently. If acceptance criteria or dependencies are wrong, update the plan/issue with the owner before implementation.

## Phase 2 — Create branch

Use .agents/skills/branch-pr-lifecycle/SKILL.md. Branch from latest dev with the issue number. Check dirty working tree first. Never discard work. Keep one issue per branch/PR.

## Phase 3 — Implement in slices

- Read package-specific skills and rules before touching that layer.
- Work contracts-first when applicable.
- Add tests with each behavior; maintain package TODO.md for multi-step work.
- Inspect and read generated migration SQL; check migration journal at finalization.
- Update progress in small checkpoints; do not tick tasks without test/code evidence.
- Stop at the issue scope; split new requirements into another issue/decision.

## Phase 4 — Verify

Run focused tests first, then required package/repo checks and CI. Record exact commands and outcomes. Check typecheck, lint, codegen, locale parity, e2e screenshots, tenant/security, audit, idempotency, concurrency, migration fixtures, accounting/stock reconciliation as applicable.

**Gate 4:** acceptance criteria are evidenced. A failed/unavailable check is reported honestly and is not silently treated as passing.

## Phase 5 — PR and review

Open PR to dev, include issue link, use PR template, synchronize docs/progress and report checks. Use .agents/skills/pull-request-review/SKILL.md for independent review. Rebase/merge latest dev and rerun checks before final review.

Bot authors never self-merge. Only authorized reviewers merge on green CI; production/main release is separately owner-controlled.

## Phase 6 — Complete or hand off

If complete:
- PR is merged;
- acceptance criteria and Definition of Done are evidenced;
- module PROGRESS, tracker and issue are synchronized;
- close issue only when merged behavior is Done.

If not complete:
- leave issue open;
- update PROGRESS with exact partial state and Next action;
- comment with branch/PR, changed paths, tests run, migration evidence, blockers/decisions and one concrete next step;
- do not mark [x] for open PR work.

A new contributor must be able to resume from the issue, docs and code without asking what happened in the previous chat.

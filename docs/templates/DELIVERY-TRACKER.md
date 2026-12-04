# [Initiative] Delivery Tracker

## Objective

One paragraph describing the outcome and why this initiative exists.

## Read first

- Shared architecture:
- SPEC:
- IMPLEMENTATION-PLAN:
- PROGRESS:
- TEST-PLAN:
- Contributor workflow: docs/WORK-TRACKING.md
- Relevant AGENTS.md / skills / rules:

## Parent and related trackers

- Overall initiative:
- Concept/module trackers:
- Existing related issues/PRs to reuse:

## Phase issues

| Phase / slice | Issue | Outcome | Depends on | Status |
|---|---|---|---|---|
| P0 | #... | ... | none | [ ] |

## Cross-cutting invariants

- Tenant and organization boundary:
- Domain/source-of-truth ownership:
- RBAC / entitlements / branch or resource scope:
- Data/accounting/inventory immutability:
- Idempotency, audit and reconciliation:
- Platform/localization:

## Dependency order

Describe the phase DAG. Distinguish hard dependencies from coordination-only relationships. Do not start a downstream issue before its hard gate passes.

## Assignment policy

- Owner controls priority and assignment.
- Do not infer owners from area labels.
- Bots follow root AGENTS.md and .agents/rules/70-bot-coordination.md.
- Unassigned is not an automatic claim. Contributors request/confirm ownership before starting.
- One owner per task at a time unless explicit parallel ownership is approved.

## Working agreement

- One bounded issue per task and normally one PR per issue.
- Read the issue, docs and current code before starting.
- Follow issue-delivery workflow and update module PROGRESS/issue/tracker together.
- PRs target dev and link their issue.
- No bot self-merge; owner controls production release.
- A PR-open status is In Review, not Done.
- Blockers and owner decisions are recorded in the issue and coordination process; continue unblocked work.

## Status semantics

- Not started: open, no accepted owner/work.
- In progress: owner accepted task and started; branch/checkpoint recorded.
- Blocked: prerequisite or decision blocks progress; exact reason and next task recorded.
- In review: PR is open or CI/review pending.
- Done: PR merged, tests/reconciliation/docs evidence complete; then close the issue.

## Overall Definition of Done

- All required phase issues are Done or explicitly deferred by owner decision.
- Cross-module acceptance/security/reconciliation matrix passes.
- Docs and registry are synchronized.
- Rollout and rollback evidence is recorded.
- Production activation occurs only with owner approval.

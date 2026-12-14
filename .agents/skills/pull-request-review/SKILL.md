---
name: pull-request-review
description: Perform an evidence-based, risk-oriented review of an Avuny Books pull request before merge.
---

# Pull Request Review Skill

Use when asked to review/re-review a PR or when assigned as a reviewer. This is an independent review of the actual diff, not a summary of the author's description.

## 1. Establish review context

Fetch:
- PR metadata, base/head SHAs, changed-file list and full patch/diff;
- linked issue and parent tracker;
- target module SPEC, IMPLEMENTATION-PLAN, PROGRESS and TEST-PLAN;
- root and touched-package AGENTS.md and relevant skills/rules;
- CI status/checks, commits and review discussion;
- latest dev and migration journal for DB-related work.

Confirm the PR targets the correct base (normally dev), is linked to an issue, and does not overlap an active owner's work. Inspect the exact head diff; do not rely on the PR body or bot summary.

## 2. Review in risk order

### Correctness and requirements
- Does the implementation satisfy each issue acceptance criterion and relevant SPEC rule?
- Are important edge cases, error states, concurrency and partial failure handled?
- Does the implementation match existing repository patterns rather than introduce a second way to do the same thing?

### Data and migration safety
- Tenant-scoped composite FKs and unique constraints.
- Explicit FK delete behavior and indexes.
- Backfill correctness, idempotence, legacy/fresh DB behavior, rollback/forward recovery.
- Generated migration SQL contains only intended changes.
- No committed migration rewritten, no migration number collision against latest dev.
- No accidental seed/data mutation.

### Security and authorization
- Tenant/org isolation at repository and server boundaries.
- Correct resource/action permission, entitlements, branch/warehouse/account/member scope.
- No UI-only authorization, client-trusted IDs or generic permission bypass.
- Audit actor/context and sensitive information handling.

### Accounting, money and inventory
Where relevant:
- Balanced journal and source-document uniqueness.
- Correct AR/AP allocations, payment account/method and clearing lifecycle.
- No duplicate income/expense/payment recognition.
- Stock Movement ledger and valuation/costing are authoritative.
- Idempotency, reversal, transfer and reconciliation invariants hold.
- No floats or independent mutable balances.

### Statutory figures and declared numbers

Before you settle a question yourself, ask one thing: **does the value it moves reach a return, a filing or a summary a person would sign?** If it does, it is not the reviewer's to decide, however sound the reasoning. Raise it as an owner question with the options and what each does to the declared number, and say which period the effect lands in. A rounding edge that never leaves the ledger is the reviewer's. One that lands on a VAT return is his.

Two things follow for the implementation:

- **Name the period.** Both readings of a tax-rounding question usually move the same money between periods. A note that says "reduced input tax" without saying which period carries it gets rebuilt twice.
- **The accountant confirms it before it counts as settled.** That is the owner's rule, and a report a person signs is exactly what the rule is for. Merging the code is not the same as settling the figure.

### API and contracts
- Contracts-first schemas and locale/error parity.
- Route operationId uniqueness and correct response/error schemas.
- Result/handleResult patterns, route registration and generated clients updated.
- No runtime/DB dependency leak into contracts.

### UI, i18n and platform
- Pure view/container separation, generated API used through feature API adapter.
- No hardcoded user-facing strings; en/ar parity.
- RTL, semantic theme tokens, responsive behavior, accessibility and screenshots per repo policy.
- Web/mobile/platform readiness is accurately separated.

### Tests and operations
- Tests map to issue acceptance criteria and SPEC rules.
- Test failures are not hidden/skipped/quarantined without a linked issue and rationale.
- Typecheck, lint, codegen and CI evidence are accurate.
- Background jobs/webhooks are idempotent, monitored and recoverable.
- No secrets or production configuration accidentally committed.

### Documentation and tracking
- SPEC/plan/PROGRESS/TEST-PLAN and TODOs match actual behavior.
- Issue checklist and tracker status are synchronized.
- PR body accurately states changed files, tests and limitations.
- Completion is not claimed while PR is open/unmerged.

## 3. Findings format

Report findings first, ordered by severity:

- **[P0 Blocker]** data loss, tenant isolation/auth bypass, financial duplication/imbalance, production outage or unsafe irreversible migration.
- **[P1 High]** major incorrect behavior, missing server authorization, broken source-of-truth lifecycle or required acceptance criterion failure.
- **[P2 Medium]** edge case, compatibility, test, docs or maintainability issue that should be fixed before merge when in scope.
- **[P3 Low]** non-blocking clarity/style improvement; avoid noise.

Each finding includes:
1. exact file and line/range;
2. concrete scenario that triggers it;
3. impact;
4. why it violates requirement/repo invariant;
5. actionable remediation.

Do not write a finding based only on speculation; inspect the call path and cite the code. Do not bury a blocker in a general summary.

## 4. Verdict

Choose one:
- **Request changes** — one or more P0/P1 or material P2 findings.
- **Approve** — no material findings, requirements and tests verified.
- **Comment / needs evidence** — cannot establish correctness due to missing environment/test/CI evidence; state precisely what is missing.

Separate confirmed findings from questions and optional suggestions. Re-review the corrected diff after fixes; close only findings actually resolved.

## 5. Authority

- Reviewer does not change the author's scope without recording it on the issue.
- Bot authors do not self-merge, except Bot-001, which holds the owner's delegated authority to review and merge eligible PRs to `dev` on green CI, its own included - and its own PRs still owe an independent record on the exact head, since the gate does not count the author's own review. No bot merges anything to `main`, and no bot approves or executes a production release.
- A PR review is not production-release approval.
- Do not merge unless the repository's owner/fleet authority and CI policy authorize it.
- Docs-only PRs may be reviewed more lightly, but the merge authority does not change: a bot other than Bot-001 still does not merge its own PR, docs-only included.

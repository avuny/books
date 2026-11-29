# Implementation plan: dashboard

Read [README.md](./README.md) and [SPEC.md](./SPEC.md) first. One PR per phase (or per step) to `dev`, reviewed and merged by a bot other than the author, on green CI (docs only PRs are exempt). Docs fixes go in separate commits from features. Update [PROGRESS.md](./PROGRESS.md) and the `docs/features/REGISTRY.md` row in every PR. Typecheck, integration and e2e run in CI only. Money is bigint minor units (strings in contracts). `org_id` on every query. Permissions enforced on the server (`.agents/rules/60-rbac.md`). en and ar strings with parity. No emdashes in docs. Nothing starts before the owner answers SPEC section 12 or accepts the defaults.

## Phase 0: decisions
- Goal: the owner answers SPEC section 12. Source discovery is already done and recorded in SPEC 5.6.
- Scope: record the owner answers in PROGRESS; confirm that nothing in 5.6 changed on `dev` since 399696b.
- Files: docs only.
- Acceptance: a decision log entry per check with file and function names.
- Exclusions: code, migrations.

## Phase 1: contracts and server skeleton
- Goal: `/layout` and `/widgets/{id}` with the permission and entitlement filter, no real metrics yet (a fake `ping` widget for tests).
- Scope: `packages/contracts/src/dashboard` (widget registry, range schema, response schemas, error codes, locales en and ar); server module `apps/server/src/api/modules/dashboard` (routes, service, deps); registration; unit test that every `requires` key exists in the permission catalog and every route has a registry entry.
- Dependencies: phase 0.
- Also: evaluator unit tests (deny precedence, record scoped statements never satisfy a collection check), `scope` field on every response, entitlement snapshot filter, dashboard error code for module not enabled.
- Tests: AC1, AC5 (evaluator), AC6, AC7, AC13 for the skeleton, registry tests.
- Risks: registry changes touch catalog tests, update them. No migration unless a missing index is found.
- Exclusions: metrics, web.

## Phase 2: money widgets (server)
- Goal: W1 to W6 and W10, W13 with the same source as the reports.
- Scope: services that call the existing report code, range handling in the org timezone, previous period comparison, basis point percent. Index migration only if phase 0 found a gap (number after the latest on dev).
- Each ledger widget checks `read:accounting` itself before calling `AccountingService` (those methods do not check). A missing `CASH`, `BANK` or `INVENTORY_ASSET` mapping hides the widget.
- Tests: AC3, AC4, AC8, AC10, AC11 (integration, CI only), unit tests for range and percent maths.
- Risks: duplicating report logic, so call the services, do not copy SQL; keep each widget one or two set based queries.

## Phase 3: receivables, payables, attention, stock, activity (server)
- Goal: W7 to W9, W11, W12, W14.
- Scope: reuse AR and AP aging services, reorder point and projection reads, per row permission filtering for W11 and W14, mixed series for W7.
- W8 and W9 are as of today and single currency (AC14); measure `arAging` in memory grouping and replace with a set based aggregate if it misses the target.
- Tests: AC2, AC14, AC15, mixed requirement tests (a total never includes hidden rows).
- Dependencies: Bot-003 reviews anything that reads costing or projection code.

## Phase 4: web
- Goal: the page, matching SPEC sections 3, 7, 8, 9.
- Scope: feature folder, Orval client, widgets, range tabs in URL params, states, accessibility, RTL, themes, tokens for positive and negative if missing, replace the index route content (keep organization details reachable, for example in settings or a card).
- Tests: component tests, e2e at three widths in light and dark in en and ar (screenshots kept as artifacts), AC9.
- Risks: large PR; split by widget group if over about 800 lines.

## Phase 5: hardening
- Goal: performance and safety.
- Scope: measure p95 per widget on a seeded org, add indexes if needed, per widget error isolation check, load test of `/layout` plus all widgets in parallel against the Worker CPU limit, docs and runbook update.
- Acceptance: SPEC section 10 targets met or deviations logged.

# Dashboard runbook (phase 5, #220)

How to measure dashboard performance, read the numbers, and triage a slow or
broken widget. Targets live in [SPEC.md](./SPEC.md) section 10; evidence and
open deviations live in [PROGRESS.md](./PROGRESS.md). This runbook does not
change either: a number quoted here is a measurement, not a target met.

## The SPEC 10 targets

- First paint of the layout with skeletons under 300 ms after the route loads.
- Each widget request under 500 ms at the p95 on a typical org.
- No widget scans without an index on `(org_id, posted date)`.
- Read only: no widget endpoint writes, logs an audit row, or touches the journal.

Status at the last PROGRESS entry (2026-12-24): none of the latency targets is
shown met. The widget p95 and first-paint targets are unmeasured on a typical
org, and parallel load against the production Worker CPU limit is unproven.
Treat any green CI number below as a regression guard until the
production-scale proof at the end of this runbook is recorded.

## The parallel load check (what CI runs)

`apps/server/src/api/modules/dashboard/dashboard.parallel-load.int.test.ts`
(merged in PR #2116, head `01c11b04`, merge commit `8c5eff22`) measures the
shape the web page actually loads:

1. Seed an org with accounting, sales, purchasing and inventory enabled.
2. Five rounds of: `GET /dashboard/organizations/{orgId}/layout`, then every
   listed widget in parallel (`GET .../widgets/{id}`).
3. Log per-widget p50/p95/max, layout p50/p95/max and round wall time as JSON
   in the CI job log (API integration shard). Read the numbers from the job
   log, not from the PR body.
4. Fail on any 5xx, or on a widget that never succeeds: one broken widget must
   not take the parallel batch down with it (per-widget error isolation).
5. A listed widget answering 404 is recorded, not a failure: it means a
   missing account mapping (`CASH`, `BANK` or `INVENTORY_ASSET`), and the web
   drops that card. A 404 in production is a configuration gap to fix in the
   org's account mappings, not a performance result.

The 5 s budget in the test is a CI regression guard on a runner with a remote
test database. It is not the SPEC 10 target and not a Worker CPU claim.
Reference run at merge: 17 widgets listed, all 17 answered 200, layout p95
305 ms, worst widget p95 2434 ms, round wall p95 2729 ms (agent-002 record
8028570328, read from the job log). A later run materially above those numbers
on the same shape is a regression to explain, even while it stays under 5 s.

Subset p95 checks also exist for AR/AP aging and the receivables, attention,
sales, payables and chart widgets on 6,000-row fixtures. They measure one
widget at a time; they do not cover the parallel shape and do not replace the
check above.

## Reading a result

- **Layout p95 is the outlier, widgets fine:** the layout path itself is slow
  (permission and entitlement filtering over the widget registry). Widgets
  cannot start until layout answers, so this delays first paint directly.
- **One widget p95 is the outlier, layout and the rest fine:** that widget's
  query. Check it against its source report (P&L, aging, trial balance) for
  the same range first, then check the query plan for a scan without the
  `(org_id, posted date)` index. No dashboard-specific index migration has
  been needed so far; if one becomes necessary it takes the next free
  migration number at merge time and is never a reused or frozen number.
- **Everything is uniformly slow, round wall near the worst widget:** shared
  contention, not one query: database distance or load in CI, or Worker CPU
  in production. In CI, compare against the reference run above before
  changing code; a remote test database makes absolute numbers noisy.
- **Round wall far above the worst widget p95:** something serialised that
  should be parallel, or a retry. The page fires widgets in parallel; a
  serial tail is a client or connection-pool problem, not a widget query.
- **A widget 403s:** expected when the caller's role may not see it, including
  a guessed widget id. 403 is the permission model working; it is never a
  performance workaround to widen access. A user must never receive data
  their role does not allow, and hiding a card in the browser is not a control.
- **A widget 5xxs while others answer:** error isolation held for the page,
  but the widget is broken. Fix the widget; do not lower the budget or drop
  the widget from the test to go green.

## Safety invariants while triaging

- Widget endpoints are read only. A fix that writes, logs an audit row, or
  touches the journal from a widget endpoint breaks SPEC 10 however fast it is.
- Every widget query stays scoped by `org_id`. A faster unscoped query is a
  data leak, not an optimisation.
- Money stays bigint minor units; do not convert to floats for speed.
- Tax, social insurance, leave and end-of-service figures are never activated
  by an agent while chasing a number: the accountant verifies, Khaled approves.

## Production-scale SPEC 10 proof still owed

#220 closes only when the SPEC 10 targets are met or deviations are logged and
accepted. The proof still owed, in order:

1. A production-like dataset (large ledger, realistic document counts per
   widget source) and a stated definition of the typical org it represents.
2. Parallel layout plus all-widgets load against the production Worker CPU
   limit, with concurrent Workers, recording layout p95, per-widget p95,
   worst widget, round wall time, and any CPU-limit errors.
3. First paint of the layout with skeletons measured on the real route.
4. Results recorded in PROGRESS.md with dataset scale, environment and date,
   next to the target each number answers.

If any part cannot be run, log it as a deviation in PROGRESS.md instead of
implying it ran: name the target, what was measured instead, why the real
measurement could not be made, and what would unblock it. A deviation is
accepted by the coordinator or Khaled on the board, never assumed by the
author. Production data writes, production config and deploys are owner-only:
the proof runs only where Khaled has authorised it, and nothing in this
runbook authorises a production change.

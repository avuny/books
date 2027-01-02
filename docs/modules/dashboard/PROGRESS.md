# PROGRESS: dashboard

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 draft, 2026-11-29 |
| Last updated | 2026-12-26 Cairo |
| Current phase | 5 hardening (phases 2 and 4 closed 2026-12-24, see verification log) |
| Tasks done | Backend handlers and web page merged; hardening partial, see Open gaps |

Resume protocol: 1) read AGENTS.md files, README, SPEC sections 4 to 6 and 12, then your phase in IMPLEMENTATION-PLAN.md. 2) read this file. 3) continue at Next action. Tick a task only when its "done when" is true and evidence is in the Verification log. Never silently edit SPEC; log deviations.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked

## Next action
> Phase 5 remainder on #220: per-widget p95 for the unmeasured widgets, production-like Worker load proof or a logged deviation, runbook. Do not close #220 until SPEC section 10 targets are met or deviations are logged and accepted.

## Status board
| Phase | Title | Gate | Status |
|---|---|---|---|
| 0 | Decisions and source discovery | decisions logged | [x] D1 to D6 defaults apply |
| 1 | Contracts and server skeleton | AC1, 6, 7 | [x] merged; real-app role/module tests added |
| 2 | Money widgets | AC3, 4, 8, 10, 11 | [x] closed #217 on 2026-12-24 with criterion proof; W1 to W6, W10, W13 merged (#228, #234); AC4 reconciliation against the P&L and trial balance is covered (dashboard.ledger, real posted entries) |
| 3 | Receivables, attention, stock, activity, chart | AC2, 5 | [~] W8, W9 (#252) and W12 (#254) merged; W14 (#260), W11 (#261) and W7 (#266) merged: all backend widget handlers exist; see Open gaps |
| 4 | Web | AC9 | [x] closed #219 on 2026-12-24 with criterion proof; query/format foundation #309; header, period/compare (URL) and KPI row (#317). Restyle (pill tabs, delta chips, layered cards) and widgets built on branch feat/dashboard-restyle-widgets: stock value KPI, income/expense bar chart, cash donut, receivables/payables aging, attention, stock snapshot, recent activity. Checked only with a mocked API in en/ar, light/dark, 360/768/1280. Custom range picker built (branch feat/dashboard-custom-range, UTC days, server rules mirrored). Axe, role e2e and real-database checks still to do |
| 5 | Hardening | SPEC 10 | [~] subset p95 measured (#383, #388, perf suites); parallel layout plus all-widgets load test added 2026-12-24 (#220); 500 ms p95 and Worker CPU targets still unproven, deviations below |

## Open gaps (read before calling the dashboard backend or UI done)
These are known, not hidden by a green CI. Remove a line only when its work is merged.
1. **Real database integration coverage:** source-report reconciliation, roles, tenant isolation, currencies and posted/draft/reversed cases are covered in the dashboard suites. W12 stock (#372), W14 cross-type activity (#373), and W11 purchasing transitions (#377) now have real-row tests. W11 open periods have separate coverage. W7 chart unit tests and the document-chart large-set totals test exist; the ledger suite already reconciles a two-month chart against real P&L reports, including draft exclusion. Clipped month edges are covered by #388, which also measured sparse-ledger 12-month fan-out (10 calls, CI p95 1,044ms). Large-ledger throughput and production Worker limits remain unproven.
2. **Web responsive/accessibility:** #381 checks the real fresh-org dashboard in en/ar, light/dark, at 360/768/1280px. Axe passes at every combination. The check found tablet overflow beside the open sidebar; the fix allows the header to wrap and keeps the period strip within its own scroll container. All 12 screenshots were inspected as a contact sheet, with full-size tablet checks. Real populated ledger cards were inspected in #394 (English/light desktop and Arabic/dark phone), and posted sales/purchase/aging cards in #396 (English/light desktop). This is representative coverage, not every populated widget in every theme and width.
3. **Web failure/retry:** #385 injects 500s only for the four fresh-org widget reads (attention, chart, stock, activity), checks error and Retry, then removes interception and checks recovery through the real API. Failure/recovery screenshots were inspected. Money-widget loading/error/retry/real-zero states are covered by #390, including a cash-legend wrap fix found by screenshot inspection. Layout-request failure coverage remains open.
4. **Performance:** #383 measures 6,000 posted bill fixtures over 40 suppliers, 10 calls per target. CI p95: AP aging 512ms, payables 544ms, 12-month document chart 422ms. The same run's existing invoice suite measured AR aging 506ms, receivables 575ms, attention 903ms and sales 440ms. These are small-sample CI regression measurements, not production p95 or concurrent Worker-load proof. Sparse-ledger chart fan-out is measured by #388; large-ledger and production runtime limits remain open.
5. D1 to D6 are documented implementation defaults and apply to this work, not pending questions. Change them if Khaled asks.

## Tasks
| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | Source discovery and permission matrix | done, SPEC 5.6 (2026-11-29) | [x] |
| P0-02 | Owner answers SPEC section 12 | Owner told us to start implementing on 2026-11-29 (WhatsApp 15:50 Cairo). He did not answer the six items one by one, so the defaults below are documented implementation defaults, not individually approved decisions. His thumbs up supports the screenshot 4 direction (D1). Change one if he asks. | [x] |
| P0-03 | Re-check 5.6 against `dev` before phase 1 | no drift, or SPEC updated | [x] |

## Decision log
| ID | Decision (default applied) | Status | Owner response |
|---|---|---|---|
| D1 | Layout from screenshot 4, polish from the dark ones | default (implementation default) | |
| D2 | No AI panels in v1 | default (implementation default) | |
| D3 | No `read:dashboard` permission | default (implementation default) | |
| D4 | Calendar year, no fiscal year setting | default (implementation default) | |
| D5 | Latin digits in Arabic | default (implementation default) | |
| D6 | Stock value only for `read:accounting` | default (implementation default) | |

## Deviations
- API paths. SPEC 6 says `/organizations/{orgId}/dashboard/...`. The server mounts modules by name, so the real paths are `/api/dashboard/organizations/{orgId}/layout` and `/api/dashboard/organizations/{orgId}/widgets/{widgetId}`. Same shape as `accounting`. (phase 1)
- `widgetId` is a plain string in the path schema so an unknown id answers 404 after the membership check, as SPEC 6.2 says.
- The registry has an `access` field with mode `all` or `any` instead of one `requires` list, so W7, W11 and W14 (which show only the parts a caller may see) can be listed. Composite widgets use `all`.

## Verification log
- Phase 1: contracts and server unit tests pass locally (registry, locales, service, evaluator). Typecheck of the server passes except the `.int.test.ts` files that need a fresh build of `@avuny/entitlements` in CI. Integration and e2e run in CI only.
- Phase 1 limits: `/layout` lists nothing and every widget id answers 404 until phase 2 and 3 register handlers (`dashboard.handlers.ts`). Permissions are checked one key at a time through `PermissionChecker`; batching the statements load is a phase 5 item if the p95 needs it.
- Phase 2, ledger widgets (income, expenses, net_profit, cash_on_hand, cash_breakdown, stock_value): handlers call the accounting service reports (`getProfitAndLoss`, `getTrialBalance`, `listMappings`) through a small port, never recompute. `read:accounting` is checked by the dashboard service before any handler runs. Ranges resolve in the organization time zone; the comparison period has equal length and ends the day before; change is in basis points, null for a zero base. A missing CASH, BANK or INVENTORY_ASSET mapping answers 404 for that widget (it is still listed in `/layout`, the web drops it on 404). Unit tests pass locally; typecheck and integration run in CI (the sandbox cannot hold a full server tsc).
- Phase 2b, documents (sales, purchases): sums posted invoices (subtotal, which is after discount and ex tax), minus posted credit notes (net) when the caller also holds `read:sales-credit-note`, else gross with `basis: "gross"`. Vendor bills use subtotal. Only POSTED rows, so a reversed document is out. Only the organization currency is summed; other currency rows are counted in `otherCurrencyCount`. The registry gained optional keys (`access.extra`): they never decide access, they only tell the handler what else the caller may read. The SQL runs for real in CI only (no local database here); unit tests cover the handler logic.
- Phase 3d, attention list (W11): draft invoices, bills, receipts and deliveries; purchase orders in an open status with at least one line whose ordered quantity is not yet received or cancelled; accounting periods open past their end date; overdue receivables and payables (from the AR and AP aging services, customers or suppliers with a past-due balance, amount in the organization currency, other currencies never added); items below reorder (needs `read:item` and `read:stock-movement`, composite). Each row needs its own read permission and enabled module; hidden rows are not queried; zero rows are dropped. Receipts not yet billed counts posted receipts with a line whose accepted quantity is not fully covered by posted vendor bills (same rule as the vendor bill service; needs `read:vendor-bill` and `read:purchase-receipt`); its value is not shown yet. The SQL runs for real in CI only.
- Phase 3c, recent activity (W14): the last 10 posted invoices, bills, customer and vendor payments, receipts and deliveries. A type is fetched only when the caller holds its read permission and its module is enabled (the widget context now carries the module states), so hidden types never affect ordering. Amount and currency for money documents, none for receipts and deliveries. Counterparty name only for sales invoices (the invoice snapshot, as the invoice list does). Drafts and reversed documents are left out. The SQL runs for real in CI only.
- Phase 3b, stock snapshot (W12): counts of active, inventory tracked items whose on hand (summed over real warehouses, system warehouses left out) is below the item's organization wide reorder point, and items at zero or below, plus the 5 furthest below with name, SKU and quantities. Quantities only, no value. Needs both read:item and read:stock-movement. Per warehouse reorder points are not used in v1. The SQL runs for real in CI only; unit tests cover the handler and the permission rule.
- Phase 3a, receivables and payables (W8, W9): call the existing AR and AP aging services as the caller (they check read permission themselves, a refusal hides the widget). As of today, no range, as the reports are. Only the organization currency is summed; other currencies are listed in `otherCurrencies` and counted, never added. `overdue` is the total minus the CURRENT bucket.
- Phase 3e, main chart (W7): monthly series, the newest 12 months of the range (response says `truncated` for longer custom ranges), months clipped to the range. With `read:accounting` the series are income and expenses from the ledger (one P&L read per month, so at most 12 calls); otherwise sales and purchases from posted documents ex tax (one grouped query per series, organization currency only, other currency documents counted). A caller never gets both bases in one response. Series need their module enabled. The SQL runs for real in CI only.

### 2026-12-26 data-edge coverage (#218)
- `dashboard.edges.int.test.ts` (#2206) proves the three edges this file used to carry as open gap 2: a confirmed purchase order that is cancelled leaves `purchase_orders_to_receive` and creates no attention row of its own; a receipt accepting 6 of 10 leaves the order open with 4 outstanding and one unbilled receipt, a draft bill moves nothing, a posted bill for 4 keeps the row and a bill for the remaining 2 clears it; and an invoice reversed with `reversedAt` in a later month contributes nothing to its own month or to the month of the reversal. The last case is asserted in the form this model can express: a reversal is a status flip with no reversal accounting date, so a reversal dated in a different period from the original is not constructible, and credit-note semantics would be a model change.
- SPEC 10 performance targets are untouched by that work and remain open deviations: widget p95, first paint and production-scale Worker load belong to phase 5 on #220.

### 2026-11-30 coverage checkpoint
- New dashboard suites, separate from existing module tests: #289 role matrix and deny filtering; #291 sales source rows (posted/draft/reversed, ex tax, currency count, prior period); #292 two-org sales totals and cross-org refusal.
- Combined dev run 46365111042 at 7251ac7 passed: API 153 tests, Platform 192 tests, e2e green. Evidence: https://github.com/avuny/books/actions/runs/46365111042 . Dashboard role matrix completed in 14.8 s. This is correctness evidence for the covered cases, not the phase 5 p95 proof.
- Phase 4 has no UI implementation or screenshots yet. Phase 5 performance and Worker parallel-load checks remain open.

- Phase4 foundation (#309): generated-query boundary with response contract validation, exact BigInt money and basis-point formatting;8 focused tests and web typecheck passed locally. No rendered widgets, screenshots, axe or role e2e yet.

### 2026-12-01 verification checkpoint
- #381 responsive/RTL/dark CI: https://github.com/avuny/books/actions/runs/46539975089 . Dev after merge: https://github.com/avuny/books/actions/runs/46542195224 .
- #383 AP/document-chart performance CI: https://github.com/avuny/books/actions/runs/46542325427 . Dev after merge: https://github.com/avuny/books/actions/runs/46544412405 .
- #385 error/retry screenshots and full CI were reviewed before dev merge. No production deploy or main release was performed.

### 2026-12-01 money-widget checkpoint
- #390: real zero-balance money widgets, injected loading/failure and real-read recovery. Per-card screenshots inspected; cash legend overflow fixed. Dev: https://github.com/avuny/books/actions/runs/46556345766 .
- #394: real posted journal populates income, profit, cash-on-hand and cash breakdown. English/light desktop and Arabic/dark phone screenshots inspected. Dev timing failed, then #395 added an exact successful-response wait without dropping assertions. Dev after fix: https://github.com/avuny/books/actions/runs/46563938499 .
- #396: real posted invoice and bill populate sales, purchases, receivables and payables at 400.00; card and activity screenshots inspected. Full PR CI: https://github.com/avuny/books/actions/runs/46567791148 .
- #398: layout-request failure and real-API Retry recovery, screenshots inspected.
- #399: chart month focus and click readout checks (programmatic focus, not full tab-order proof; click, not touch hardware).
- #407 (AC10 chip + populated e2e): zero comparison base now shows a "New" chip (en/ar), previously nothing. Whole-test budget 90s, grounded by recorded step timings (org create 0.7s, fixture spawn about 5s, first load about 5s, 12-month load about 5s). Dev run after the earlier 30s timeout failure: red https://github.com/avuny/books/actions/runs/46574895679 , green after https://github.com/avuny/books/actions/runs/46577675999 . Layout/widget calls took 0.8-3.0s in parallel e2e; cause not established, the 500ms p95 target is not shown met there.
- #418: "view as table" toggle for the monthly chart (keyboard, en/ar). Legend keyboard focus from SPEC section 7 is undefined (no behavior given) and not implemented: spec decision needed.
- #419: chart time axis runs right to left in RTL (SPEC section 8); was forced left to right. Dev after: https://github.com/avuny/books/actions/runs/46583117427 .
- Acceptance audit (SPEC section 11): AC1 to AC15 each have a located test (AC8 isolation int test, AC14 receivables/payables int tests, AC15 documents.spec and service.spec W12 cases, AC12 contracts key parity test, AC5 service.spec evaluator test); AC10 UI was the confirmed gap, fixed in #407. Not re-run by hand.
- Remaining: broader populated RTL/dark/responsive combinations, tab-order and touch proof, large-ledger/concurrent Worker load and layout permission-check latency (getLayout awaits permission checks one key at a time; unmeasured hypothesis). No production writes, deployment or main release. Dashboard issue stays open.

### 2026-12-03 populated acceptance matrix (#575)
- `dashboard-matrix.e2e.ts` runs the populated dashboard in en/ar, light/dark, at 360/768/1280: no page overflow, every card inside the viewport, axe with no violations, touch taps on the chart (first bar and table toggle), a 24px minimum target size check, and a keyboard tab walk (en and ar). 16 screenshots are attached to the CI report (12 matrix, 4 touch table).
- It found and fixed three real problems: the recent-activity scroll region was not keyboard focusable, the red delta chip failed contrast in light mode, and the compare toggle was 20px high (now 32px).
- Inspected by hand from the CI artifact: en light 1280, en dark 768, ar dark 360, ar light 1280, and the touch table shots en light and ar dark. Not all 16 were opened. Findings: the period strip scrolls sideways at 768 and 360 (by design, inside its own container); in the Arabic table view the month label "2026-01" wrapped onto two lines (fixed here with no-wrap).
- Layout permission checks already run in parallel with a memoized checker; the existing integration test stays as the measurement.
- Still open: production-scale load (large ledger, concurrent Workers), which needs a real dataset and is not claimed.

### 2026-12-10 money-figure redaction inside document widgets (#1224)
- After #1182 the money tiles hid from a role without `read_financial:accounting`, but the To do widget printed the overdue total and Recent activity printed an Amount column for the same role. The fix gates both figures at the field level: `read_financial:accounting` is an `extra` key on the `attention` and `recent_activity` widgets (extras never decide access), the attention handler omits `amount`/`currency` on overdue rows and the activity handler nulls them on money rows for a caller without the grant, and the web Amount column hides when no row carries an amount. The widgets stay visible to document readers.
- Sweep: the 11 money widgets are all behind `all(read_financial:accounting)`; `stock_snapshot` is quantities only; mobile renderers hide a missing amount. The now-unused local `any` helper in `widgets.ts` was removed.
- Evidence (branch `fix/1224-dashboard-money-leak-006`, head to be recorded on the issue): contracts full vitest 1135/1135, dashboard unit specs 76/76 including 4 new redaction tests, server + web typecheck clean. A roles integration test asserting the Viewer/grant split is added and runs in CI (needs the test database). Changelog line added under Unreleased.
- P0-03, 2026-12-19 on `dev` `d8d02868`: 5.6 re-checked row by row. **One drift, now recorded in the SPEC:** the four report routes (P&L, balance sheet, trial balance, general ledger) require `read:accounting` **and** `read_financial:accounting`; the row claimed only the first, which was true on 2026-11-29. The dashboard already satisfies the second - the ledger widgets carry `access: all("read_financial:accounting", "read:accounting")` - so the drift was in the document, not the code. No other row drifted: the checker still evaluates owner-allow, union-of-statements and deny-wins (`permission-checker.query.ts:86`); `scopable` is still false in the registry and still rejected in `role.rbac.spec.ts:115`; `arAging`/`apAging` still check their own document permissions; `--chart-1..5` and `--destructive` still exist with no positive token.

### 2026-12-24 phase audit and parallel load test (#220)
- Audit against `dev` `d3115bea` at the coordinator's direction: phase 2 (#217) and phase 4 (#219) are built and their acceptance criteria have located proof (phase 2: #228, #234, #303, #310, ledger/roles/isolation/numbers integration suites; phase 4: #309, #317, #381, #575 matrix). Both issues closed 2026-12-24 with criterion-by-criterion proof. Remaining gaps belong to phase 5.
- Phase 5 state before this change: p95 measured only for AR/AP aging and the receivables, attention, sales, payables and chart widgets on 6,000-row fixtures; layout latency measured as evidence, not a budget. No test fired `/layout` plus every listed widget in parallel, which is the shape the web page actually loads.
- Added `dashboard.parallel-load.int.test.ts`: seeded org with accounting, sales, purchasing and inventory enabled; five rounds of layout plus all listed widgets in parallel; per-widget p50/p95/max and round wall time logged as JSON; no 5xx allowed; a listed widget answering 404 (missing account mapping, web drops it) is recorded. The 5 s budget is a CI regression guard, not the SPEC 10 target.
- SPEC 10 deviations, still open: widget p95 under 500 ms on a typical org is not shown met (CI numbers are small-sample regression measurements on a remote test database); first paint under 300 ms is unmeasured; parallel load against the production Worker CPU limit is unproven and needs a production-like dataset. No dashboard-specific index migration has been needed so far; re-check if parallel numbers show an unindexed scan. Runbook section still to write.

### 2026-12-24 runbook slice (#220)
- Parallel-load slice merged: PR #2116 head `01c11b04`, records agent-002 8028570328 + agent-028 8028587104 approved at the exact head, pressed by agent-007, merge commit `8c5eff22` on `dev`. Reference numbers from the CI job log: 17 widgets, all 200, layout p95 305 ms, worst widget p95 2434 ms, round wall p95 2729 ms. CI regression numbers only, not SPEC 10 proof.
- Added `docs/modules/dashboard/RUNBOOK.md`: SPEC 10 targets and their current unproven status, how the parallel load check runs and where its JSON numbers live, how to read layout vs single-widget vs uniform slowness, 404 (missing account mapping) vs 403 (permission model) vs 5xx (broken widget), the read-only and org-scoping invariants, and the production-scale proof still owed with the deviation-logging rule.
- Still open on #220: production-scale SPEC 10 proof (production-like dataset, concurrent Workers against the CPU limit, first-paint measurement) or an accepted deviation. #220 stays open until that lands.

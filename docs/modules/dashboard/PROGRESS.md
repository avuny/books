# PROGRESS: dashboard

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 draft, 2026-11-29 |
| Last updated | 2026-11-30 08:43 Cairo (06:43 UTC) |
| Current phase | 2 and 3 coverage; phase 4 web next |
| Tasks done | Backend handlers present; coverage partial; web and hardening pending |

Resume protocol: 1) read AGENTS.md files, README, SPEC sections 4 to 6 and 12, then your phase in IMPLEMENTATION-PLAN.md. 2) read this file. 3) continue at Next action. Tick a task only when its "done when" is true and evidence is in the Verification log. Never silently edit SPEC; log deviations.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked

## Next action
> Add purchases numbers and ledger/report reconciliation tests, then real-row coverage for W8 to W14. Start phase 4 web in small slices while the backend coverage finishes. No backend or UI completion claim yet.

## Status board
| Phase | Title | Gate | Status |
|---|---|---|---|
| 0 | Decisions and source discovery | decisions logged | [x] D1 to D6 defaults apply |
| 1 | Contracts and server skeleton | AC1, 6, 7 | [x] merged; real-app role/module tests added |
| 2 | Money widgets | AC3, 4, 8, 10, 11 | [~] W1 to W6, W10, W13 merged (#228, #234); AC4 reconciliation against the P&L and trial balance is covered (dashboard.ledger, real posted entries) |
| 3 | Receivables, attention, stock, activity, chart | AC2, 5 | [~] W8, W9 (#252) and W12 (#254) merged; W14 (#260), W11 (#261) and W7 (#266) merged: all backend widget handlers exist; see Open gaps |
| 4 | Web | AC9 | [~] query/format foundation #309; header, period/compare (URL) and KPI row (#317). Restyle (pill tabs, delta chips, layered cards) and widgets built on branch feat/dashboard-restyle-widgets: stock value KPI, income/expense bar chart, cash donut, receivables/payables aging, attention, stock snapshot, recent activity. Checked only with a mocked API in en/ar, light/dark, 360/768/1280. Custom range picker built (branch feat/dashboard-custom-range, UTC days, server rules mirrored). Axe, role e2e and real-database checks still to do |
| 5 | Hardening | SPEC 10 | [ ] |

## Open gaps (read before calling the dashboard backend or UI done)
These are known, not hidden by a green CI. Remove a line only when its work is merged.
1. **Real database integration coverage is mostly done.** Merged dashboard suites: routes and tenant/layout contracts (#269), module on/off (#278), managed role matrix and explicit deny (#289), sales numbers with draft/reversed/second-currency rows (#291), two organizations (#292), purchases totals and AP aging reconciliation with bill activity rows (dashboard.purchases and dashboard.payables suites), and, 2026-11-30, ledger widgets against the P&L and trial balance with real posted journal entries (AC4, dashboard.ledger) and receivables against AR aging with a second currency (AC14, dashboard.receivables). Remaining with real rows: W7 main chart, W12 stock snapshot and W14 recent activity beyond the bill rows, and the W11 rows other than drafts and overdue receivables or payables. New organizations need module overrides, owner switches and entitlement recompute for sales and purchasing.
2. **W11 attention list: all rows built** (drafts, purchase orders with quantity still to receive, accounting periods open past end, overdue receivables and payables, items below reorder, receipts not yet billed). Only the unit tests cover them; the SQL has no real-database test yet (see 1).
3. **W11 purchase orders to receive** now uses remaining base quantity (ordered minus cancelled minus received, above zero, open statuses). No real-database test yet (see 1).
4. **Web UI (phase 4)** built (header, KPI row, restyle and widgets #318, custom range #323). Checked on a real API and database in CI (dashboard.e2e, 2026-11-30): the owner dashboard renders with no widget in error state, axe (wcag2a, wcag2aa) is clean in light mode and English, no horizontal overflow at 360px, and a Viewer sees exactly the widgets the API allows. That scan found and fixed one critical button-name violation on the organization switcher. Not yet checked: axe in dark mode and Arabic, 768px and 1280px on a real database, and the empty or error state of each widget. Earlier screenshots came from a mocked API harness, not a real database run.
5. **Performance (phase 5)** measured once in CI (dashboard.perf, 2026-11-30): 6,000 posted invoices over 40 customers, 10 calls each. AR aging p95 246 ms, receivables widget p95 327 ms, attention p95 587 ms, sales widget p95 278 ms. This is a CI runner with a remote test database, not a production p95. AP aging and the chart (one P&L per month) are not measured yet.
6. D1 to D6 are documented implementation defaults and apply to this work, not pending questions. Change them if Khaled asks.

## Tasks
| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | Source discovery and permission matrix | done, SPEC 5.6 (2026-11-29) | [x] |
| P0-02 | Owner answers SPEC section 12 | Owner told us to start implementing on 2026-11-29 (WhatsApp 15:50 Cairo). He did not answer the six items one by one, so the defaults below are documented implementation defaults, not individually approved decisions. His thumbs up supports the screenshot 4 direction (D1). Change one if he asks. | [x] |
| P0-03 | Re-check 5.6 against `dev` before phase 1 | no drift, or SPEC updated | [ ] |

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

### 2026-11-30 coverage checkpoint
- New dashboard suites, separate from existing module tests: #289 role matrix and deny filtering; #291 sales source rows (posted/draft/reversed, ex tax, currency count, prior period); #292 two-org sales totals and cross-org refusal.
- Combined dev run 46365111042 at 7251ac7 passed: API 153 tests, Platform 192 tests, e2e green. Evidence: https://github.com/avuny/books/actions/runs/46365111042 . Dashboard role matrix completed in 14.8 s. This is correctness evidence for the covered cases, not the phase 5 p95 proof.
- Phase 4 has no UI implementation or screenshots yet. Phase 5 performance and Worker parallel-load checks remain open.

- Phase4 foundation (#309): generated-query boundary with response contract validation, exact BigInt money and basis-point formatting;8 focused tests and web typecheck passed locally. No rendered widgets, screenshots, axe or role e2e yet.

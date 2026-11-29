# Dashboard: specification (DRAFT for owner review)

Status: proposal. Items marked [DECISION] need the owner. Items marked [CHECK] must be verified in phase 0 against the code, they are not assumed.

## 1. Goals and non-goals
Goals: a fast, clear home page; correct numbers that match the ledger and the existing reports; strict per-role visibility; works on phone, tablet and desktop; Arabic with right-to-left; light and dark.
Non-goals: see README "Out of scope". The dashboard never creates or changes business data.

## 2. Design direction
### 2.1 What we take from each screenshot
| Screenshot | Take | Leave |
|---|---|---|
| 4 (light, "Studio Magik") | Our base. Four money cards with a one-line comparison, a monthly bar chart with a hover card, a "to do" attention panel, receivables and payables with aging buckets, recent transactions with in and out colors | its right-side crop, nothing else |
| 3 (light, "Boomerang") | Status tiles with colored left borders for queues, a left rail that stays quiet | the hero tile color block as default |
| 2 (dark, "Overview") | Dark surface depth: soft card borders, subtle texture, rounded bars with the active bar highlighted, donut with center total, invoice status chips | the AI summary and "ask me anything" box |
| 1 (dark, "Insights") | The polish: heatmap style intensity scale, progress gauges, a highlighted accent tile | AI forecast and "AI derived" panels, decorative gauges that show no real metric |

The owner picks screenshot 4 as the layout and takes polish from the dark ones [DECISION: confirm]. Do not copy any screenshot's brand, logo or artwork.

### 2.2 Principles
1. Numbers first, decoration second. Every visual maps to a real metric defined in section 4.
2. Semantic tokens only (`bg-card`, `text-muted-foreground`, `border-border`, `--chart-1..5`); no hardcoded colors (`docs/FRONTEND.md`). Both themes are first class: dark is not an inverted light.
3. Money cards use one number, one comparison. No more than 4 cards in the top row.
4. Color is never the only signal: gains and losses also carry an arrow and a sign; chart series differ by pattern or label too.
5. Each widget loads, fails and is empty on its own. One slow or denied widget never blanks the page.

### 2.3 AI panels: not in v1
Two screenshots show AI summaries and forecasts. v1 has no generated text. If wanted later, only rule based insights ("3 invoices are 30+ days overdue") built from the same permission checked metrics, never free text from a model that could mix data across roles. [DECISION: confirm no AI in v1]

## 3. Layout and responsiveness
Grid of cards on a 12 column desktop grid. Breakpoints use the app's Tailwind 4 breakpoints.

Desktop (>= 1280px):
```
[ Header: org name, date range tabs, compare toggle ]
[ KPI ][ KPI ][ KPI ][ KPI ]                       row of up to 4
[ Main chart (8 cols)               ][ Attention (4) ]
[ Receivables+Payables (4) ][ Stock (4) ][ Recent activity (4) ]
```
Tablet (640 to 1279px): two columns. KPI cards 2 by 2; main chart full width; attention full width above the rest.
Phone (< 640px): one column. Order: attention first (it is what a phone user needs), then KPI cards (horizontal snap scroll is not used, they stack 2 by 2 if they fit 360px, else 1), main chart (shorter height, 6 month default), receivables and payables, stock, activity. Touch targets at least 44px. Charts use tap tooltips, not hover.

The sidebar behavior is unchanged (`OrgDashboardLayout`). Widgets a user may not see are omitted and the grid reflows with no empty holes: layout is computed from the allowed widget list, not from fixed slots.

## 4. Widgets and metric definitions
All money is the organization's default currency (`organizations.default_currency`) in integer minor units (bigint in SQL, strings in contracts). Dates are in the organization timezone (`organizations.timezone`). A period is a half open range `[from, to)` in that timezone. Only POSTED documents count; DRAFT and REVERSED never do (a reversal is netted by its own entry, not by status filtering alone: use the same source as the report named in "Source").

`requires` lists every permission the caller must hold (collection level, resource id `*`). All must pass or the widget is not returned.

| ID | Widget | Definition | Source (reuse, do not recompute) | requires |
|---|---|---|---|---|
| W1 | Income | Sum of income accounts for the period (credit minus debit) | P&L report service (`reports/profit-and-loss`) | `read:accounting` |
| W2 | Expenses | Sum of expense and cost of goods accounts for the period | P&L report service | `read:accounting` |
| W3 | Net profit and margin | W1 minus W2; margin = net profit / income in basis points, shown as percent; no value when income is 0 | P&L report service | `read:accounting` |
| W4 | Cash on hand | Sum of balances of accounts mapped to cash and bank [CHECK: mapping keys in `accounting.seed.ts`] as of the end of the period | trial balance or ledger balance | `read:accounting` |
| W5 | Sales | Posted sales invoices net of posted credit notes, ex tax, for the period | sales invoice and credit note repositories | `read:sales_invoice` (credit note part also needs `read:sales_credit_note`; without it the card shows gross and says so) |
| W6 | Purchases | Posted vendor bills ex tax for the period | vendor bill repository | `read:vendor_bill` |
| W7 | Main chart | Monthly series, last 12 months or the chosen range: W1 and W2 when the caller has `read:accounting`; otherwise W5 and W6 where allowed, else the widget is omitted | as above | per series, see 5.3 |
| W8 | Receivables | Open customer balance with aging buckets (not due, 1 to 30, 31 to 60, 61 to 90, 90+; use the buckets the AR aging report already returns [CHECK]) | `ar-reports/aging` service | `read:sales_invoice` |
| W9 | Payables | Open supplier balance with the same buckets | `ap-reports/aging` service | `read:vendor_bill` |
| W10 | Cash breakdown | W4 by account | trial balance | `read:accounting` |
| W11 | Attention list | A list of counts, each its own row, each with its own permission (below) | per row | per row |
| W12 | Stock snapshot | Items below their reorder point (`item inventory settings reorder_point`, base unit) and count of items with negative or zero on hand; no values | inventory projection and item settings | `read:item` and `read:stock_movement` |
| W13 | Stock value | Balance of the inventory asset account at period end | ledger balance | `read:accounting` |
| W14 | Recent activity | Last 10 posted documents the caller may read (invoices, bills, payments, receipts, deliveries), each row filtered by that document type's read permission | document repositories | per row type; the widget needs at least one |

Attention rows (W11), each shown only if its permission holds and the module is entitled:
- Draft documents waiting to post: invoices, bills, receipts, deliveries (counts per type; `read:<type>`).
- Overdue receivables: count and total past due date (`read:sales_invoice`).
- Overdue payables (`read:vendor_bill`).
- Purchase orders with quantity still to receive (`read:purchase_order`).
- Receipts not yet billed: count and value from AP reconciliation GRNI (`read:vendor_bill` and `read:purchase_receipt`).
- Items below reorder point (same as W12 requirement).
- Accounting period open past its end date (`read:accounting`).

Comparison: each card shows the change against the previous period of equal length, in percent with sign. Percent uses basis points on the server and is `null` when the previous value is 0 (the UI shows "new", not infinity).

Consistency rule: a dashboard number must equal the same number from its source report for the same range. A test compares them (AC4).

## 5. Permissions: the core design
### 5.1 Principles
1. **Server decides.** The widget endpoints check the permission (middleware, then service `can`, per `.agents/rules/60-rbac.md`). The browser's `GET /me/organizations/{orgId}/permissions` is used only to avoid asking for things that will be refused.
2. **Omit, never zero.** A denied widget is not returned at all. It is never returned as 0 or blurred, because that leaks existence and invites wrong decisions.
3. **No new broad grant.** Opening the dashboard needs organization membership as owner or managed member. Portal users and non members get 403. What the user sees is the union of what their roles already allow. No `read:dashboard` permission is added in v1, so no role needs updating and no default role changes [DECISION: or add `read:dashboard` as an off switch for the whole page].
4. **Collection level.** Aggregates cover all records, so each requirement is a collection check (resource id `*`). A role scoped to one record (`scopable` modules, resource id set) does not satisfy it; that user does not see the aggregate. This follows the "collection checks need `*`" rule.
5. **Deny beats allow** exactly as the checker does; the dashboard calls the same `PermissionChecker`, it never re-implements evaluation.
6. **Entitlements.** A widget whose product module is not entitled and switched on for the organization is omitted, same as its sidebar entry (`product` on each registry module).
7. **Drill-down.** Every card links to the existing list or report page. The link is shown only if the caller holds the target's read permission; the target page and API enforce it again. The dashboard returns no row level data except W14 and the attention counts, each gated as listed.
8. **No cross tenant data, ever.** Every query filters by `org_id` from the path after the membership check; no cache key without the org id and the user's permission set hash (see 6.3).

### 5.2 Widget registry
`packages/contracts/src/dashboard/widgets.ts` holds one entry per widget: `id`, `requires: PermissionKey[]`, `product: ProductModuleKey`, size hint, and `label` in en and ar. It is the single source for the server filter, the OpenAPI enum and the web renderer. A unit test fails if a widget lists a permission key that does not exist in the permission catalog, or if a route is added without a registry entry.

### 5.3 Mixed requirement widgets
W7 (main chart) has two series with different requirements. The server returns only the series the caller may see. If neither series is allowed, the widget is omitted. W11 and W14 filter their rows the same way. Totals are never computed over data the caller cannot see (a total that includes hidden rows is a leak).

### 5.4 Sensitive by role (examples, from the checks above)
| Role shape | Sees |
|---|---|
| Owner | everything entitled |
| Sales clerk (`read:sales_order`, `read:sales_invoice`, `read:customer`) | W5, W8, relevant attention rows, W14 sales rows. Not profit, cash, purchases, payables |
| Warehouse user (`read:item`, `read:stock_movement`, `read:purchase_receipt`, `read:sales_delivery`) | W12, receipts and deliveries rows. No money |
| Accountant (`read:accounting`) | W1 to W4, W7, W10, W13, accounting attention row. Not sales detail unless also granted |
| Role with an explicit deny on `read:accounting` | no accounting widgets even if another role allows |

## 6. API
Base path `/organizations/{orgId}/dashboard`. Contracts in `packages/contracts/src/dashboard`, Zod from `@avuny/zod`, routes per `.agents/rules/20-api-routes.md`.

6.1 `GET /layout` returns the widget ids this caller may see, in display order, with each widget's size hint. Requires auth and org membership only. It runs the permission and entitlement filter once. It carries no numbers.
6.2 `GET /widgets/{widgetId}?from=&to=&compare=` returns one widget's data. The handler re-checks `requires` itself (never trusts that the caller got the id from `/layout`). Unknown id 404, known but not allowed 403 `ROLE_PERMISSION_DENIED`, module off 403 with the entitlement error already used by the app [CHECK].
6.3 Why one endpoint per widget and not one big payload: the production Worker has hit CPU and subrequest limits (error 1102) on heavier routes. Small independent requests keep each under budget, load in parallel, and let one failure stay local. Each widget computes with set based SQL (sums and group by), no row loops, no N+1. Cache: none in v1 for correctness; if added later the key is `(orgId, widgetId, range, permissionSetHash)` with a 60 second life, never shared across users with different permissions.
6.4 Range presets: this month, last month, this quarter, this year, last 12 months, custom (max 24 months). The server validates and clamps. Fiscal year start is the calendar year in v1 [DECISION: is a fiscal year start per organization needed?].
6.5 Errors use the standard envelope. 403 and 404 never reveal whether data exists.

## 7. Web
Feature folder `apps/web/src/features/dashboard-module/` (name follows the other `*-module` folders), route stays `/organization/$orgId` (index). Orval client generated from the OpenAPI.
- `useDashboardLayout(orgId)` then one TanStack Query per widget (`staleTime` 60 s, refetch on focus).
- Widget components are small and prop driven (`docs/FRONTEND.md`): `KpiCard`, `BarCompareChart`, `AgingBars`, `AttentionList`, `StockSnapshot`, `ActivityList`, built on shadcn cards and `recharts`. Chart colors from `--chart-1..5`; add `--chart-positive`, `--chart-negative` semantic tokens if missing [CHECK] with both theme values.
- Header: date range tabs (presets), compare toggle, last updated time. The range is kept in the URL search params so a view can be shared and reloaded.
- States per widget: skeleton, empty ("No posted invoices in this period"), error with retry, and denied (should not happen; if the server returns 403 the widget silently disappears and the layout refetches).
- Accessibility: charts have `aria-label`, a visible text summary and a "view as table" toggle; keyboard focus on bars and legend; contrast at least 4.5:1 in both themes; reduced motion respected.

## 8. Arabic, RTL and numbers
- All strings in `packages/contracts/src/dashboard/locales/{en,ar}.json` with key parity (`.agents/rules/50-i18n-rtl-a11y.md`).
- Layout uses logical properties (`ms-`, `ps-`, `start`, `end`) so the grid, cards and header mirror under `dir="rtl"`.
- Charts: in RTL the time axis runs right to left, the y axis moves to the right, legends align to the start. Hover and tap cards flip. Tested with a screenshot in both directions.
- Numbers and currency use `Intl.NumberFormat` with the active locale and the organization currency. Digits: Latin digits in both languages by default [DECISION: Arabic-Indic digits in Arabic?]. Percent signs and minus signs are isolated with bidi marks so "-4%" does not flip.
- Dates use the organization timezone and the locale calendar (Gregorian).

## 9. Themes
Light and dark through the existing `next-themes` setup. The dark theme uses layered surfaces (page, card, raised card) and soft borders, in the spirit of screenshots 1 and 2, with a single accent. Heat intensity and series colors have enough lightness difference in both themes. No theme specific logic in widgets: tokens only.

## 10. Performance and safety budget
- First paint of the layout with skeletons under 300 ms after the route loads; each widget request answers under 500 ms at the p95 on a typical org [target, measure in phase 5].
- No widget scans without an index on `(org_id, posted date)`; phase 1 lists any missing index and adds it in a migration numbered after the latest on dev.
- Read only: no widget endpoint writes, logs an audit row, or touches the journal.

## 11. Acceptance criteria
1. Owner sees every entitled widget; a portal user and a non member get 403 on both endpoints.
2. A managed user with only `read:sales_invoice` sees W5, W8, their attention rows and sales rows of W14, and receives no profit, cash, purchases or stock data (response bodies checked, not just the UI).
3. A user with an explicit deny on `read:accounting` gets none of W1 to W4, W7 accounting series, W10, W13, even with another role that allows it.
4. Each money widget equals its source report for the same range (P&L, aging, trial balance).
5. A role scoped to a single invoice id does not see W5 or W8.
6. Calling `/widgets/{id}` for a widget the caller may not see returns 403 even when the id is guessed.
7. A module that is not entitled omits its widgets from `/layout` and returns 403 on direct calls.
8. Responses carry the right numbers for another organization's user: a user of org A never sees org B totals (two org test).
9. The page is usable at 360px, 768px and 1280px widths with no horizontal scroll, in light and dark, in en and ar (RTL), verified with screenshots.
10. Percent is `null` for a zero base and the UI shows "new".
11. Draft and reversed documents are excluded; a posted then reversed invoice nets to zero in W5.
12. Typecheck, lint, unit, integration and e2e pass in CI; en and ar key parity test passes.

## 12. Open decisions for the owner
1. Layout base: screenshot 4 with dark-style polish (recommended). Confirm.
2. No AI panels in v1 (recommended). Confirm.
3. No new `read:dashboard` permission (recommended); or add one as an off switch.
4. Fiscal year start: calendar year in v1 (recommended) or a per organization setting.
5. Digits in Arabic: Latin (recommended) or Arabic-Indic.
6. Stock value shown only to `read:accounting` holders (recommended), until the costing permission from the inventory costing work exists.

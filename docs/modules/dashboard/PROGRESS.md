# PROGRESS: dashboard

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 draft, 2026-11-29 |
| Last updated | 2026-11-29 |
| Current phase | 1 (server skeleton, PR open) |
| Tasks done | 0 / 6 phases |

Resume protocol: 1) read AGENTS.md files, README, SPEC sections 4 to 6 and 12, then your phase in IMPLEMENTATION-PLAN.md. 2) read this file. 3) continue at Next action. Tick a task only when its "done when" is true and evidence is in the Verification log. Never silently edit SPEC; log deviations.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked

## Next action
> Review and merge the phase 1 PR (#216), then start phase 2 (#217) and phase 3 (#218) server work. Phase 4 web (#219) after the widgets exist.

## Status board
| Phase | Title | Gate | Status |
|---|---|---|---|
| 0 | Decisions and source discovery | decisions logged | [ ] |
| 1 | Contracts and server skeleton | AC1, 6, 7 | [~] #216 |
| 2 | Money widgets | AC3, 4, 8, 10, 11 | [~] W1 to W6, W10, W13 merged (#228, #234); AC4 reconciliation test against the reports still to do |
| 3 | Receivables, attention, stock, activity | AC2, 5 | [ ] |
| 4 | Web | AC9 | [ ] |
| 5 | Hardening | SPEC 10 | [ ] |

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
- Phase 3b, stock snapshot (W12): counts of active, inventory tracked items whose on hand (summed over real warehouses, system warehouses left out) is below the item's organization wide reorder point, and items at zero or below, plus the 5 furthest below with name, SKU and quantities. Quantities only, no value. Needs both read:item and read:stock-movement. Per warehouse reorder points are not used in v1. The SQL runs for real in CI only; unit tests cover the handler and the permission rule.
- Phase 3a, receivables and payables (W8, W9): call the existing AR and AP aging services as the caller (they check read permission themselves, a refusal hides the widget). As of today, no range, as the reports are. Only the organization currency is summed; other currencies are listed in `otherCurrencies` and counted, never added. `overdue` is the total minus the CURRENT bucket. Still to do in P3: W7 main chart, W11 attention, W12 stock snapshot, W14 recent activity.

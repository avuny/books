# B6 — Shared branch context and branch-aware UI: integration matrix and test plan

| | |
|---|---|
| Phase | B6 ([#665](https://github.com/avuny/books/issues/665)) |
| Owner | avuny-agent-011 |
| Status | Planning only. No B6 code, schema, migration or screen exists yet. |
| Written against | `dev` `dbc6f59dbd` |
| Last updated | 2026-12-07 |

## 1. Scope and authority

Owner confirmation on [#665](https://github.com/avuny/books/issues/665) (2026-12-07) sets the boundary:

- **B1 [#658](https://github.com/avuny/books/issues/658) owns** operational-branch contracts, schema, repositories, services and API routes.
- **B6 [#665](https://github.com/avuny/books/issues/665) owns** Settings > Operational Branches screens, the branch context selector, and branch-aware UI filters and context.
- `hr_branches` is never reused or modified (SPEC §2.5, AC16).
- The shell may fetch branch options and cache them as **display context only**. The cache is never authorization; B3 [#660](https://github.com/avuny/books/issues/660) server enforcement stays authoritative.

Supporting owner decisions:

- **OD-7** operational-branch entitlement is `core`; it does not depend on the Inventory paid entitlement.
- **OD-8** MAIN is seeded by B1 for new organizations only; existing organizations get MAIN in B2 after the read-only preflight.
- **OD-9** branch type is a closed **descriptive** enum: `store`, `distribution_center`, `office`, `showroom`, `workshop`, `other`. The values must not create different authorization or accounting behaviour.
- [#914](https://github.com/avuny/books/issues/914) governs how settings are built: module-owned typed settings, organization-first scope with branch overrides only where a real business need and the domain support it, server validation, audit and effective-date history, en/ar and RTL, presets as starting points.

## 2. The rule that decides every row

**The server returns branch; the client never infers it.**

Three things must come from the API:

1. the branch on each branch-attributable document and list item;
2. the branch on each warehouse and location (B2/B4 add it to the DTOs);
3. the member's authorized branch list and scope mode (B3's options endpoint).

Permitted client use of server data: displaying a `branchName` the API returned, and filtering a warehouse picker by a `branchId` the API returned on that warehouse. Forbidden: any hardcoded warehouse-to-branch mapping, and any branch filter applied over an unfiltered full fetch. The second is not hypothetical: `apps/web/src/features/sales-invoice-module/list/sales-invoice-list.tsx` fetches every invoice and filters status tabs in the browser. A branch filter added that way would ship unauthorized rows to the client and hide them with a `filter()`, which is exactly the UI-only access AC10 forbids.

## 3. B1 surface B6 consumes

Planned B1 routes, from `B1-PLAN.md` §5.1. Names are planned, not built, and may change in review.

| Route | Purpose | Permission key |
|---|---|---|
| create, update, get, list, options | CRUD and the active-only picker | `create:`, `update:`, `read:` |
| delete | Hard delete, only while nothing references the branch | `delete:` |
| deactivate, reactivate | Status change; deactivate runs the registered blocker checks | `deactivate:` (`update:` to reactivate) |
| set-default | Moves the default flag; exactly one default per organization | `update:` |
| deactivation blockers (read, one branch) | Runs the same registered checks as deactivate | `read:` |

Consequences B6 must respect:

- There is **no all-branches blocker route**. The Settings list calls the one-branch read per row, on demand, and never computes blockers in the browser.
- The blocker response says which check kinds are registered. In B1 the registry holds only "default branch cannot be deactivated", so an empty blocker list must be rendered as "no registered checks", not as "safe to deactivate".
- The options route returns active branches only, ordered default first then name. In B1 it carries **no scope filter**; B3 adds it. Until B3 lands, the selector shows active branches the API returns, and authorization remains a server question on every data request.
- There is no branch id in a session or context payload, so the selector fetches options when the shell needs them.
- `branchId` filters are required on the **warehouse and warehouse-location list query schemas**, not only on the options endpoints, because the web warehouse picker calls the list endpoints (`useListWarehouses`, `useListWarehouseLocations` in `apps/web/src/features/warehouse-module/components/warehouse-location-filter.tsx`). B4's answer on [#661](https://github.com/avuny/books/issues/661) (2026-12-07, proposal until the contract PR is accepted) is that the list and options endpoints take the same derived `branchId` and options stay the picker surface, so B6 does not need to switch hooks.
- The transfer list takes `sourceBranchId` and `destinationBranchId` as **separate** filters and returns `isInterBranch` per row; a single either-side `branchId` is not the contract.

## 4. Selector behaviour

| Situation | Required behaviour |
|---|---|
| Member has one authorized branch | No selector is shown. The branch is applied as context silently. |
| Member has several authorized branches | Selector is shown in the shared shell; "All authorized branches" is the default for list and report contexts. |
| Member has no assigned branch and scope is SELECTED | No branch context is assumed. Branch-contextual screens show an explicit empty state, not an organization-wide fallback. |
| Selected branch is deactivated or removed from scope | Context resets to "All authorized branches" and the stale selection is dropped; no silent substitution of another branch. |
| Page is not branch-contextual (shared masters: items, parties, batches) | No selector, no branch column. Masters stay organization-wide (BR-05). |
| POS route | Read-only branch display, fixed by the register and shift. No selector inside POS; branch there belongs to B7 [#666](https://github.com/avuny/books/issues/666). |

Context persistence is deliberately left open. The options are a URL search parameter, a member preference stored server-side, or a client store; the first is shareable and needs no schema, the second needs a migration and an owner decision. Nothing is built either way yet.

## 5. Settings > Operational Branches screens

Screens B6 owns, all against B1 routes and under the #914 rules. The planned route is `/organization/$orgId/settings/operational-branches`, following the existing `settings/billing` and `settings/features` pattern; no route file exists yet.

1. **List and search** — code, name, type, status, default flag, address; per-row on-demand blocker read; branch type rendered from the OD-9 enum.
2. **Create / edit** — typed fields, OD-9 type select, validation from the B1 contract, en/ar labels, RTL layout.
3. **Deactivate / reactivate** — blocker preview first, then the action; a blocked deactivation shows which check kind blocked it.
4. **Set default** — single default per organization, confirmed by the server.
5. **Warehouse assignment** — depends on B2; shows warehouses and their branch, with the organization default warehouse called out.
6. **Member scope assignment** — depends on B3; ALL vs SELECTED, explicit branch assignment, and no implicit grant of future branches to SELECTED members.

Audit and history: material changes must show actor, time and previous value, per #914 principle 5. B6 does not invent an audit store; it reads what the platform layer provides.

## 6. Module-by-module matrix

All paths are on `dev` `dbc6f59dbd`. "Seam" is where a branch filter or column attaches. Every row's branch value is server-returned; none is computed in the browser.

| Domain | Web route and list component | Server route and query schema | Authoritative branch source | B6 change | Blocked on |
|---|---|---|---|---|---|
| Sales orders | `/sales-orders`; `sales-order-module/list/sales-order-list.tsx` | `list-sales-orders` → `SalesOrderOffsetListQuerySchema` | document branch plus line allocation; stock side from the fulfilling warehouse | branch column, filter, details chip | #662 |
| Sales invoices | `/sales-invoices` (+`/reports`); `sales-invoice-module/list/sales-invoice-list.tsx`, `reports/ar-reports.tsx` | `list-sales-invoices` → inline `{status?, partyId?}` | document branch; a non-POS sale always has one | filter must become server-side before any branch UI is added | #662 |
| Sales credit notes | `/sales-credit-notes`; `sales-credit-note-module/list/sales-credit-note-list.tsx` | `list-sales-credit-notes` → inline `{status?, partyId?}` | inherited from the credited invoice | column, filter | #662 |
| Purchase orders | `/purchase-orders`; receipts and shipments panels | `list-purchase-orders` → `PurchaseOrderOffsetListQuerySchema` | buying branch and receiving warehouse branch are distinct | two columns, never collapsed into one | #662 |
| Vendor bills | `/vendor-bills` (+`/reports`); `vendor-bill-module/list/vendor-bill-list.tsx`, `reports/ap-reports.tsx` | `list-vendor-bills` → inline `{status?, partyId?}` | bill allocation across branches | filter means "has a line for branch X" | #662 |
| Supplier credit notes | `/supplier-credit-notes`; `supplier-credit-note-module/supplier-credit-note-list.tsx` | `GET /supplier-credit-notes` → `{partyId?, receiptId?}` | inherited from the receipt | display only; no filter in v1 | #662 |
| Purchase returns | inside receipt flows; `purchase-return-module/receipt-returns-dialog.tsx` | `GET /purchase-receipts/{id}/returns` only | the receipt | nothing to filter; display the receipt's branch | #662 |
| Customer payments | `/customer-payments`; `customer-payment-module/payments/customer-payment-list.tsx` | `list-customer-payments` → inline `{status?, partyId?}` | allocation-level, from settled invoices | filter means "settles a branch-X document"; a shared bank account must not collapse branches | #663 |
| Vendor payments | list lives in `vendor-bill-module/payments/vendor-payment-list.tsx` | `list-vendor-payments` → inline `{status?, partyId?}` | allocation-level | same as customer payments | #663 |
| Items | `/items`; `item-module` list, `item-inventory-tab`, `item-stock-movements-tab` | `list-items` → `ItemOffsetListQuerySchema` | none — masters stay organization-wide (BR-05) | no branch filter on the list; branch appears inside the stock tabs only | #661 |
| Stock movements and balances | `/stock-movements`; `stock-movement-module/list/stock-movement-list.tsx` | `list-stock-movements` → `StockMovementLineHistoryQuerySchema`; `list-stock-balances` → `StockBalanceListQuerySchema`; `getItemStock` | derived through warehouse and location (BR-03, BR-04); a movement has two sides, so the row exposes the source and destination branch and filters on either; TRANSIT neutral | two branch columns with a filter per side, never one merged value; rows must carry both from the API | #661 |
| Inventory adjustments | `/inventory-adjustments` | `list-inventory-adjustments` → `InventoryAdjustmentOffsetListQuerySchema` | warehouse of the adjustment | filter, column | #661 |
| Inventory transfers | `/inventory-transfers`; `inventory-transfer-module/transfer-list.tsx` | `listInventoryTransfers` → `InventoryTransferOffsetListQuerySchema` (page, pageSize, search, sourceWarehouseId, destinationWarehouseId, status, fromDate, toDate) | source and destination warehouse branches | source and destination branch columns; filter per side, not one "either" value; `isInterBranch` from the API | #661 |
| Warehouses and locations | `/warehouses`, `/warehouses/$warehouseId/locations`; picker `warehouse-module/components/warehouse-location-filter.tsx` | `list-warehouses` → `WarehouseOffsetListQuerySchema`; `list-locations` → `WarehouseLocationOffsetListQuerySchema`; tree and lookup routes incl. `getWarehouseLocationTree` | warehouse owns one branch (BR-03); locations derive through the parent warehouse | branch column; pass `branchId` to the picker's list calls and to the tree query; derive branch on selection | #661 + #659 |
| Assembly orders and BOM | `/assembly-orders` (+`/reports`), `/boms` | assembly reports module | warehouse-derived | branch on reports; BOM masters stay organization-wide | #661 |
| AR/AP aging and statements | `sales-invoice-module/reports/ar-reports.tsx`, `vendor-bill-module/reports/ap-reports.tsx` | `ar-aging`, `ar-reconciliation`, `customer-statement`, `ap-aging`, `ap-reconciliation`, `supplier-statement` | document and allocation branch | branch dimension on the filters, with an explicit unassigned bucket (AC14) | #663 |
| Inventory costing reports | **no web route exists** (checked the route tree) | `getInventoryCostingValuation`, `getInventoryCostingReconciliation`, `getInventoryCostingLedger`, `getInventoryCostingLegacyReview` | branch through the warehouse; a branch WAC figure is quantity × organization average cost, never a branch pool | nothing to attach until a web surface exists; the ledger has no warehouse filter today | #661 |
| Accounting (journal, P&L, balance sheet) | **no web route and no feature module exist** under `apps/web` | `list-journal-entries` → `JournalEntryOffsetListQuerySchema`; `list-accounts`, `list-account-mappings`, `list-periods` | line-level branch dimension (SPEC §5.1) | nothing to attach to; AC14/AC15 need a report surface that does not exist and is not B6 scope | #928 + a surface decision |
| Expenses | `/hr/expenses`; `expenses-module` (claims, advances, loans, approvals, balances) | `list-expense-claims` → `ExpenseClaimOffsetListQuerySchema` and five sibling offset schemas | explicit mapping or allocation, **never** the HR branch (BR-02, AC16) | branch column and filter; unassigned state visible | #927 |
| Assets | **no route, no module, no server module** | none | not applicable | nothing to plan until the asset domain exists | #928 |
| Tax | `/tax`; `tax-module` tabs (classes, codes, groups, policy, profiles, rules, calculate) | `tax-reports` → `TaxReportPeriodQuerySchema` | external tax branch code, independent of the internal branch (AC17) | branch appears as a tax-context mapping in Settings and as a filter on tax reports, never on tax master data | #928 |
| POS | `/pos-sales`, `/pos-sales/new`; `pos-sale-module` (`new-sale`, `omni-field`, `sale-history`) | `GET /pos-sales` → `{limit}` only; `PosSaleListItemSchema` has no branch or register field | fixed by register and shift; POS consumes branch, never owns it | read-only branch display once the server returns it; no selector inside POS | #666 |

B5 ownership after the 2026-12-07 split: #662 Sales/Purchasing → avuny-agent-001, #663 AR/AP → avuny-agent-003, #927 People/HR → avuny-agent-007, #928 Assets/Tax → avuny-agent-008, with #664 kept as the parent tracker.

## 7. Server-returned versus client-derived

**Must come from the server:** branch on every branch-attributable document and list row; `branchId`, `branchCode` and `branchName` on warehouse and location DTOs and options; derived branch per row on stock, balance and projection read models; `sourceBranchId`, `destinationBranchId` and `isInterBranch` on transfers; the authorized branch list and scope mode for the selector; every blocker result.

**Permitted client derivation:** rendering a warehouse's branch from the `branchId` the API returned for that warehouse, and filtering the warehouse picker by it.

**Forbidden:** inferring branch from a hardcoded warehouse map, from the organization default, from an item or party, from the HR branch, or from the selected App Mode; filtering an unfiltered full fetch by branch in the browser; treating the selector or its cached options as authorization.

## 8. Localization, RTL and accessibility

- API copy: `packages/contracts/src/operational-branch/locales/{en,ar}.json` once B1 creates the module; UI copy in the web i18n resources. Parity enforced with `node .agents/skills/locales/scripts/check-locale-parity.mjs`.
- The navbar `end` group already wraps five controls; a sixth needs a measured narrow-width check in both LTR and RTL before it ships.
- The selector needs an accessible name, a keyboard path, and a readable current value for screen readers; the Settings screens need labelled fields, error announcement and focus order.
- Every branch-aware list needs empty, loading, error and permission-denied states in both languages.

## 9. Acceptance criteria to tests

| AC | Test | Location |
|---|---|---|
| AC13 | Branch context end-to-end: switch branch, list filters follow, single-branch member sees no selector, warehouse picker filtered by branch, selecting a warehouse derives the branch, reload keeps context, unauthorized branch never offered | new `apps/web/e2e/specs/branch-context.e2e.ts`, harness `apps/web/playwright.config.ts`, helpers in `apps/web/e2e/support/` |
| AC13 | Settings screens: create, edit, deactivate blocked by the default-branch check, set default, blocker read per row | `apps/web/e2e/specs/operational-branches.e2e.ts` |
| AC10, AC12 | Branch scope denies list/get/create/post at the API; App Mode visibility and entitlement do not bypass branch scope | server integration tests following `customer-payment.routes.int.test.ts` and `sales-order.routes.test.ts` |
| AC14 | Aging and statement reconciliation: branch sums equal organization totals plus an explicit unassigned bucket | `ar-aging` and `ap-aging` integration tests |
| AC15 | Not testable today: no report surface exists | blocked |
| AC16 | No write path from operational-branch settings touches `hr_branches`; an HR employee branch grants no operational access | contract/DB test beside `org-structure.routes.int.test.ts` |
| AC17 | External tax branch code differs from the internal branch id | tax integration test |
| Locale, RTL, a11y | Parity script, per-module RTL screenshots, keyboard and accessible-name checks | CI plus inspected screenshots per the #479 2026-12-03 decision |

## 10. Marked assumptions and open items

- Every B1 route name above is a plan, not a contract. Shapes marked "planned" must be re-read from the merged B1 code before B6 builds against them.
- Branch-context persistence is undecided (URL parameter, member preference, or client store). Only the member-preference option needs a migration and an owner decision.
- Branch stock summary shape: agent-010 described on [#661](https://github.com/avuny/books/issues/661) one endpoint returning branch totals with a nested per-warehouse breakdown. The merged `B4-PLAN.md` section 8 does not define that endpoint; it adds branch filters to valuation, reconciliation and the movement reads instead. Treat the summary shape as unconfirmed and read whatever the merged contract returns.
- Warehouse and warehouse-location `branchId`: both surfaces accept it, per the owner's confirmation and B4's answer. B6 keeps the list hooks it already uses and adds no second fetch path.
- AC14/AC15 stay unreachable until an accounting report surface exists.

## 11. Out of scope for B6

- Branch contracts, schema, migrations and services: B1 and B2.
- Server-side scope enforcement: B3.
- Register, shift, cash-drawer and payment-account branch binding: B7 [#666](https://github.com/avuny/books/issues/666).
- Mobile application shell branch context: follows the mobile shell work; not part of this phase.
- The cross-module settings architecture and its module-owned follow-up issues: [#914](https://github.com/avuny/books/issues/914), coordinated by avuny-agent-001.
## 12. Reconciliation against the merged B1 and B4 plans (2026-12-07)

`B1-PLAN.md` (section 5.1 amendment) and `B4-PLAN.md` (PR #941) merged after this matrix was drafted. Checked line by line against sections 3 to 6 above.

| Seam | What the merged plan says | Effect here |
|---|---|---|
| B1 routes and permissions | Same as section 3: create, update, get, list, options; delete; deactivate, reactivate; set-default; per-branch blocker read. No all-branches blocker route. Options are active-only, default first, unscoped until B3 | Section 3 stands as written |
| Branch type values | B1 section 5.1 still says the type values wait on OD-9. OD-9 was answered on [#658](https://github.com/avuny/books/issues/658) (comment 7474677398) after that line was written | The merged B1 plan carries one stale sentence. Raised with agent-008 on #658 rather than edited by me; B6 renders the six descriptive values |
| Warehouse and location DTOs | `branchId` nullable, plus `branchCode` and `branchName`; `branchId` filter on list, options and the tree query | Section 6 row extended to the tree and lookup routes |
| Transfers | Separate `sourceBranchId` and `destinationBranchId` filters and `isInterBranch` per row | Section 6 row stands |
| Stock movements | A movement has two sides, so the row exposes the source and destination branch and filters on either | Section 6 row corrected: two branch columns, never one merged value |
| Costing | Valuation and reconciliation get branch filters; a branch WAC figure is quantity × organization average cost, never a branch pool; the ledger has no warehouse filter today | New row: API only, no web surface exists, so nothing for B6 to attach |
| Error codes | `WAREHOUSE_BRANCH_REQUIRED`, `WAREHOUSE_OUT_OF_SCOPE`, `WAREHOUSE_VIRTUAL_NOT_SELECTABLE`, `TRANSFER_BRANCH_CHANGED`, `DOCUMENT_MULTIPLE_BRANCHES`, each with English and Arabic copy | B6 surfaces them as messages, never raw codes; table below |
| Warehouse usage guard | `shared/warehouse-usage.ts` has no production registrations, so the used-warehouse guard fails open; [#944](https://github.com/avuny/books/issues/944) is the fix prerequisite | The Settings deactivate preview and the warehouse assignment screen must not present that guard as reliable until #944 lands, and must say which check kinds are registered |
| Offline sync | The sync streams publish whole-organization stock with no warehouse or branch column | A REST-only branch filter leaks stock to a restricted member's device. The selector's branch has to match what sync delivers, and B6 must not present a branch-scoped view as complete on a device that syncs unfiltered |

### Error codes B6 has to present

Draft English copy only, pending the locale review that B1 and B4 own; the Arabic entries land with theirs.

| Code | Where it appears | Copy intent |
|---|---|---|
| `WAREHOUSE_BRANCH_REQUIRED` | warehouse assignment screen | choose a branch for this warehouse |
| `WAREHOUSE_OUT_OF_SCOPE` | picker and save | this warehouse is outside your branch scope |
| `WAREHOUSE_VIRTUAL_NOT_SELECTABLE` | picker | virtual warehouses cannot be assigned to a branch |
| `TRANSFER_BRANCH_CHANGED` | transfer detail | the warehouse branch changed since dispatch |
| `DOCUMENT_MULTIPLE_BRANCHES` | document post error | this document has lines in more than one branch |

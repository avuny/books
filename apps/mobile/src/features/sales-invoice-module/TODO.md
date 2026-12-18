# TODO — sales-invoice-module (Sales agent, Phase 3)

Task: sales-invoice list (number, customer, date, total, outstanding,
status badge) + detail (lines, subtotal/tax/discounts/total,
paid/outstanding, payments, activity). Read-only: no invoice create
on the phone in this phase (invoices are created from posted
deliveries online, or captured offline via the POS capture path).

## Pending

- [ ] Wire routes: sales-invoice list/detail screens under the Sales tab (coordinator — `src/app/**` is out of scope for this agent)
- [ ] Server-side pagination/search on the list endpoint (today the endpoint returns every invoice; search is client-side)
- [ ] Post / reverse / delete actions on detail (server endpoints exist; no mobile UI yet — posting books the ledger, so it stays an explicit online action)
- [ ] Create from delivery + sales receipt (POS) flows (server endpoints exist; no mobile UI yet)
- [ ] Check in LTR and RTL (Arabic)

## Completed

- [x] Sales-invoice module implementation — completed: 2026-12-01 14:25

- [x] Sales-invoice API layer (`sales-invoice-api.ts`): list/get, client-side search, invoice payments from allocations — completed: 2026-12-01 14:10
- [x] List (`list/sales-invoice-list.tsx`): status filter, search, pull-to-refresh, outstanding on every row — completed: 2026-12-01 14:10
- [x] Detail (`details/sales-invoice-details.tsx`): lines, totals, paid/credited/outstanding, POSTED allocations, lifecycle activity — completed: 2026-12-01 14:10
- [x] Tests: `__tests__/sales-invoice-api.test.ts` — completed: 2026-12-01 14:10

## Blocked

- (none)

## Decisions and Notes

- List endpoint has no pagination/search params — the contract
  response is `{ items: SalesInvoiceDto[] }`. Search filters the
  returned DTOs client-side; that is a UI filter, not a server
  query. Large orgs will feel this; the server change is a
  follow-up, not a mobile invention.
- Payments on the detail are the POSTED allocations on this invoice
  only — a payment spanning several invoices contributes just its
  allocation, never its full amount. DRAFT payments are not applied
  yet, so they are not shown.
- Detail "activity" is the DTO's own timestamps only
  (created/posted/reversed/updated) — the activity-log module has
  no HTTP routes (AUDIT.md gap 2).
- i18n gap: no `sales-invoice:ui.credited` key exists in contracts,
  so the detail uses `t('sales-invoice:ui.credited', 'Credited')`.
  A contracts follow-up should add `ui.credited` (en + ar).
  All other copy comes from wired namespaces.

## Modified Files

- `apps/mobile/src/features/sales-invoice-module/types.ts` (new)
- `apps/mobile/src/features/sales-invoice-module/sales-invoice-api.ts` (new)
- `apps/mobile/src/features/sales-invoice-module/list/sales-invoice-list.tsx` (new)
- `apps/mobile/src/features/sales-invoice-module/details/sales-invoice-details.tsx` (new)
- `apps/mobile/src/features/sales-invoice-module/index.ts` (new)
- `apps/mobile/src/features/sales-invoice-module/__tests__/sales-invoice-api.test.ts` (new)

## Verification

- 2026-12-01 14:25: vitest — 61 tests pass across 8 files
  (money 10, party-api 10, party-lib 8, sales-order-api 7,
  build-payload 6, sales-invoice-api 7, customer-payment-api 10,
  sales-delivery-api 3).
- 2026-12-01 14:25: `tsc --noEmit` — 0 errors in this module.
  7 errors remain elsewhere in the app, all pre-existing and in
  files outside this agent's scope: `src/app/(tabs)/items.tsx`,
  `src/app/organization/[orgId]/items/[itemId].tsx`,
  `src/features/accounting-module/list/banking-container.tsx` (3),
  `src/features/accounting-module/list/journal-list-view.tsx`,
  `src/features/inventory-transfer-module/details/inventory-transfer-details-view.tsx`.
- No build, no device run, no live-API run — no backend was running
  for this task; verification is unit tests + typecheck only.

## Next Steps

1. Run vitest for the sales-invoice tests + `tsc --noEmit`.
2. Build customer-payment-module next.

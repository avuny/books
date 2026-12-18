# TODO — sales-order-module (Sales agent, Phase 3)

Task: real sales-order list (status filter, search, pull-to-refresh,
pagination) + detail (status badge, lines, totals, activity) + create
as a DRAFT via the sync outbox.

## Pending

- [ ] Wire routes: sales-order list/detail/create screens under the Sales tab (coordinator — `src/app/**` is out of scope for this agent)
- [ ] Show the offline-created draft in the list before its outbox entry replays (today the list is server-only; the local draft row has no number yet)
- [ ] Multi-unit line picker (lines are base-unit only today; web supports the item's unit collection)
- [ ] Item picker search beyond the first options page (cursor pagination)
- [ ] Confirm / close / cancel / delete actions on detail (server endpoints exist; no mobile UI yet — confirm also needs the reservation-policy choice)
- [ ] Edit draft (server endpoint exists; no mobile UI yet)
- [ ] Check in LTR and RTL (Arabic)

## Completed

- [x] Sales-order module implementation — completed: 2026-12-01 14:25

- [x] Sales-order API layer (`sales-order-api.ts`): list/get/number-preview, item/warehouse/location/payment-term pickers, outbox enqueue — completed: 2026-12-01 14:10
- [x] Payload builder (`lib/build-payload.ts`): port of the web builder, contract-validated — completed: 2026-12-01 14:10
- [x] List (`list/sales-order-list.tsx`): status filter, search, pull-to-refresh, offset pagination — completed: 2026-12-01 14:10
- [x] Detail (`details/sales-order-details.tsx`): status badge, lines, totals, lifecycle activity, deliveries — completed: 2026-12-01 14:10
- [x] Create form (`forms/create-sales-order-form.tsx`): DRAFT via sync outbox, never posts money directly — completed: 2026-12-01 14:10
- [x] Tests: `__tests__/sales-order-api.test.ts`, `__tests__/build-payload.test.ts` — completed: 2026-12-01 14:10

## Blocked

- (none)

## Decisions and Notes

- Create goes through the outbox (`enqueueSalesOrderCreate`):
  local draft row + outbox entry in one Drizzle transaction, patch =
  `CreateSalesOrderInput`, client UUIDv7 id, schemaVersion 1. The
  server replays it as a real DRAFT row and recomputes totals.
- Number preview supplies the org currency (money conversion) and
  the org-local today (order-date default). The number is advisory.
- Lines are base-unit only: the item detail fetch fills the base
  unit + selling price on pick. Location picker lists stockable,
  active locations of the header warehouse.
- Detail "activity" is the DTO's own lifecycle timestamps only
  (created/confirmed/closed/cancelled/updated) — the activity-log
  module has no HTTP routes (AUDIT.md gap 2).
- i18n: all copy from the wired `sales-order`, `sales-delivery`,
  `party`, `activity`, `common`, `dashboard` namespaces. No new
  namespace needed.

## Modified Files

- `apps/mobile/src/features/sales-order-module/index.tsx` (removed stub)
- `apps/mobile/src/features/sales-order-module/index.ts` (new barrel)
- `apps/mobile/src/features/sales-order-module/types.ts` (new)
- `apps/mobile/src/features/sales-order-module/sales-order-api.ts` (new)
- `apps/mobile/src/features/sales-order-module/lib/build-payload.ts` (new)
- `apps/mobile/src/features/sales-order-module/list/sales-order-list.tsx` (new)
- `apps/mobile/src/features/sales-order-module/details/sales-order-details.tsx` (new)
- `apps/mobile/src/features/sales-order-module/forms/create-sales-order-form.tsx` (new)
- `apps/mobile/src/features/sales-order-module/__tests__/sales-order-api.test.ts` (new)
- `apps/mobile/src/features/sales-order-module/__tests__/build-payload.test.ts` (new)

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

1. Run vitest for the sales-order tests + `tsc --noEmit`.
2. Build sales-invoice-module next.

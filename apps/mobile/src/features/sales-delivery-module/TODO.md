# TODO — sales-delivery-module (Sales agent, Phase 3 — stretch)

Task: deliveries list/detail. There is no top-level deliveries list
endpoint — deliveries are always listed per sales order.

## Pending

- [ ] Wire routes: delivery list/detail screens (coordinator — `src/app/**` is out of scope for this agent). The sales-order detail already links to deliveries via `onSelectDelivery`.
- [ ] Create / post / reverse actions (server endpoints exist; no mobile UI yet)
- [ ] Check in LTR and RTL (Arabic)

## Completed

- [x] Sales-delivery module implementation — completed: 2026-12-01 14:25

- [x] Sales-delivery API layer (`sales-delivery-api.ts`): list-by-order/get — completed: 2026-12-01 14:10
- [x] List (`list/sales-delivery-list.tsx`): per-order list, pull-to-refresh — completed: 2026-12-01 14:10
- [x] Detail (`details/sales-delivery-details.tsx`): lines, cost, carrier/tracking, lifecycle activity — completed: 2026-12-01 14:10
- [x] Tests: `__tests__/sales-delivery-api.test.ts` — completed: 2026-12-01 14:10

## Blocked

- (none)

## Decisions and Notes

- Delivery is NOT sync-writable, so list/detail are online reads
  only. No offline create.
- Detail "activity" is the DTO's own timestamps only
  (created/posted/reversed/updated) — the activity-log module has
  no HTTP routes (AUDIT.md gap 2).
- i18n gap: no `sales-delivery:ui.lines` key exists in contracts,
  so the detail uses `t('sales-delivery:ui.lines', 'Lines')`.
  A contracts follow-up should add `ui.lines` (en + ar). The back
  label reuses `sales-invoice:ui.back`. All other copy comes from
  wired namespaces.

## Modified Files

- `apps/mobile/src/features/sales-delivery-module/types.ts` (new)
- `apps/mobile/src/features/sales-delivery-module/sales-delivery-api.ts` (new)
- `apps/mobile/src/features/sales-delivery-module/list/sales-delivery-list.tsx` (new)
- `apps/mobile/src/features/sales-delivery-module/details/sales-delivery-details.tsx` (new)
- `apps/mobile/src/features/sales-delivery-module/index.ts` (new)
- `apps/mobile/src/features/sales-delivery-module/__tests__/sales-delivery-api.test.ts` (new)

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

1. Route wiring (coordinator).

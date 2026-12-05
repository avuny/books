# TODO — vendor-payment-module (Purchases agent, Phase 3)

Task: vendor payments list + record payment (DRAFT only, never posted from the phone) + payment detail.

## Pending

- [ ] Route wiring under `src/app/` (tabs / Purchases screens) — out of scope for this agent; containers take `orgId` and callback props, routes decide.
- [ ] Post / reverse / delete payment actions on mobile — server supports them; not in this phase's scope (list/detail/record only). A DRAFT payment recorded on the phone must be posted from web (or a later mobile action) before the money moves.
- [ ] Offline pending-payment capture — NOT possible for vendor payments: `vendor_payment` is not a sync-writable entity (see below). A payment can only be recorded while online.

## In Progress

(none)

## Completed

- [x] Vendor-payment API layer (`vendor-payment-api.ts`) — list/detail/create + `isPayableBill` — completed: 2026-12-01 14:10
- [x] Vendor payment list container + pure view (status chips, client search) — completed: 2026-12-01 14:10
- [x] Vendor payment detail container + pure view (amount, allocations with bill links) — completed: 2026-12-01 14:10
- [x] Record vendor payment form (vendor → payable bills → allocations, method, date, reference, notes; total derived) — completed: 2026-12-01 14:10
- [x] Normaliser + `isPayableBill` tests — completed: 2026-12-01 14:10

## Blocked

- [ ] None.

## Decisions and Notes

- Endpoints verified against server routes before calling: `GET /vendorPayment/.../vendor-payments?status=&partyId=`, `GET .../vendor-payments/{id}`, `POST .../vendor-payments`. No endpoint or field invented.
- Record = create DRAFT only. The create endpoint creates the payment with status DRAFT and no journal entry; the phone never calls `POST .../vendor-payments/{id}/post`. A payment recorded on the phone is a promise, not money moved.
- Offline: `vendor_payment` is NOT in `SYNC_WRITABLE_ENTITIES` (only `sales_order`, `sales_invoice`, `customer_payment`, `stock_movement`). Unlike customer payments, vendor payments have no offline capture path at all — recording posts online via `apiClient` and needs connectivity. The 72h pending-payment expiry (`SYNC_PENDING_PAYMENT_EXPIRY_HOURS`) applies to sync-captured customer payments, not to vendor payments.
- Allocations: only POSTED bills with outstanding money (`isPayableBill`, exact BigInt check) are offered; each allocation amount is capped at that bill's outstanding amount; an empty amount defaults to the full outstanding. The payment amount is the sum of allocations — the server derives it.
- Currency: a payment has one currency, taken from the first allocated bill; once an allocation exists the bill picker only offers bills in that currency. The server is the final authority (it 422s anything invalid).
- i18n: the `vendor-payment` namespace in contracts has NO `ui` section (only errors/labels/msgs), so list/detail/form copy comes from the vendor-bill namespace's payments keys (`ui.payments.*`, `ui.payDialog.*`, `ui.tabs.all`, `ui.supplier`, `ui.notes`, `ui.back`, `ui.number`) — real keys, no invention — plus `vendor-payment:labels.*` and `common`. Two keys do not exist anywhere in contracts and use English fallbacks via `t(key, 'fallback')`: `vendor-payment:ui.reference` ("Reference") and `common:combobox.retry` ("Retry"). A `vendor-payment` `ui` section in contracts (list title, form labels, empty states) would remove the cross-namespace borrowing; no `src/i18n/resources.ts` edit was made.

## Modified Files

- `apps/mobile/src/features/vendor-payment-module/types.ts` (new)
- `apps/mobile/src/features/vendor-payment-module/vendor-payment-api.ts` (new)
- `apps/mobile/src/features/vendor-payment-module/list/vendor-payment-list.tsx` (new)
- `apps/mobile/src/features/vendor-payment-module/list/vendor-payment-list-view.tsx` (new)
- `apps/mobile/src/features/vendor-payment-module/details/vendor-payment-details.tsx` (new)
- `apps/mobile/src/features/vendor-payment-module/details/vendor-payment-details-view.tsx` (new)
- `apps/mobile/src/features/vendor-payment-module/forms/record-vendor-payment-form.tsx` (new)
- `apps/mobile/src/features/vendor-payment-module/__tests__/vendor-payment-api.test.ts` (new)
- `apps/mobile/src/features/vendor-payment-module/index.ts` (new)
- `apps/mobile/src/features/vendor-payment-module/TODO.md` (new)

## Verification

- `EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/vitest run src/features/vendor-bill-module src/features/purchase-order-module src/features/vendor-payment-module src/features/purchase-receipt-module src/features/purchase-return-module` from `apps/mobile` — 2026-12-01 14:10: 7 files, 48 tests, all pass (this module: 5 tests).
- `EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/tsc --noEmit` from `apps/mobile` — 2026-12-01 14:10: zero errors in this module's files (one own bug fixed: `bill.outstandingMinor` → `outstandingAmount`, the real DTO field). The full-app run reports 35 pre-existing errors in other agents' modules — none in this module, none touched here.

## Next Steps

1. Run the verification commands above; fix failures in this module's code.
2. Wire routes under `src/app/` (coordinator / another agent — `src/app/**` is out of scope here).
3. Add post/reverse actions (and a contracts `ui` section for `vendor-payment`) when the scope extends.

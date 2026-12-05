# TODO — purchase-order-module (Purchases agent, Phase 3)

Task: purchase orders list/detail/create.

## Pending

- [ ] Route wiring under `src/app/` (tabs / Purchases screens) — out of scope for this agent; containers take `orgId` and callback props, routes decide.
- [ ] Confirm / close / cancel order actions on mobile — server supports them; not in this phase's scope (list/detail/create only).
- [ ] Ordering in a non-base unit — the line editor uses the item's base unit as the line unit (the item list DTO carries no other units of the collection). Web supports picking a collection unit; mobile needs either the item detail endpoint in the picker or a unit-collection options endpoint.
- [ ] Line discounts on mobile — the create form sends `discountAmount: "0"` / `discountRateBps: 0` on every line; the contracts support both, the form does not expose them yet.
- [ ] Edit order — server supports update of DRAFT orders; not in scope.

## In Progress

(none)

## Completed

- [x] Purchase-order API layer (`purchase-order-api.ts`) — list/detail/number-preview/create + item/warehouse/location/payment-term pickers, envelope normalisers — completed: 2026-12-01 14:10
- [x] Shared money lib (`lib/format-money.ts`, ported from web) + tests — completed: 2026-12-01 14:10
- [x] Purchase order list container + pure view (server search, status chips, server pagination) — completed: 2026-12-01 14:10
- [x] Purchase order detail container + pure view (amounts, lines, receipts section) — completed: 2026-12-01 14:10
- [x] Create purchase order form (vendor, dates, payment term, warehouse, line editor with item/location/qty/price/tax) — completed: 2026-12-01 14:10
- [x] Normaliser tests for orders + all pickers — completed: 2026-12-01 14:10

## Blocked

- [ ] None.

## Decisions and Notes

- Endpoints verified against server routes before calling: `GET /purchaseOrder/.../purchase-orders` (search/status/partyId/page/pageSize), `GET .../purchase-orders/{id}`, `GET .../purchase-orders/number-preview`, `POST .../purchase-orders`, `GET /item/.../items`, `GET /warehouse/.../warehouses`, `GET /warehouseLocation/.../locations?usable=true`, `GET /paymentTerm/.../payment-terms`, `GET /purchaseReceipt/.../purchase-orders/{id}/receipts` (detail receipts section). No endpoint or field invented.
- The number-preview endpoint supplies the org-local `today` for the order-date default and the org currency for major→minor conversion; the device date is only the fallback, never UTC.
- The warehouse is required by the server (`PURCHASE_ORDER_WAREHOUSE_REQUIRED`); the form defaults it to the org's default warehouse and requires a selection.
- Offline: `purchase_order` is NOT in `SYNC_WRITABLE_ENTITIES`. Order creation posts online via `apiClient` and needs connectivity. Created orders are DRAFT; confirming is never done from the phone.
- Money: `lib/format-money.ts` is the shared formatter for all Purchases features (vendor-bill, vendor-payment, receipts, returns import it from here), mirroring web where vendor-bill payments import it from purchase-order-module.
- i18n: all copy from the wired `purchase-order`, `vendor-bill` (vendor picker), `common` namespaces. Three keys do not exist in the `purchase-order` namespace and use English fallbacks via `t(key, 'fallback')`: `pagination.pageOf` ("Page {page} of {pages}"), `pagination.previous` ("Previous"), `pagination.next` ("Next") — the pagination keys exist only in the `party` namespace. No `src/i18n/resources.ts` edit was made.

## Modified Files

- `apps/mobile/src/features/purchase-order-module/types.ts` (new)
- `apps/mobile/src/features/purchase-order-module/purchase-order-api.ts` (new)
- `apps/mobile/src/features/purchase-order-module/lib/format-money.ts` (new)
- `apps/mobile/src/features/purchase-order-module/lib/__tests__/format-money.test.ts` (new)
- `apps/mobile/src/features/purchase-order-module/list/purchase-order-list.tsx` (new)
- `apps/mobile/src/features/purchase-order-module/list/purchase-order-list-view.tsx` (new)
- `apps/mobile/src/features/purchase-order-module/details/purchase-order-details.tsx` (new)
- `apps/mobile/src/features/purchase-order-module/details/purchase-order-details-view.tsx` (new)
- `apps/mobile/src/features/purchase-order-module/forms/create-purchase-order-form.tsx` (new)
- `apps/mobile/src/features/purchase-order-module/__tests__/purchase-order-api.test.ts` (new)
- `apps/mobile/src/features/purchase-order-module/index.ts` (new)
- `apps/mobile/src/features/purchase-order-module/TODO.md` (new)

## Verification

- `EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/vitest run src/features/vendor-bill-module src/features/purchase-order-module src/features/vendor-payment-module src/features/purchase-receipt-module src/features/purchase-return-module` from `apps/mobile` — 2026-12-01 14:10: 7 files, 48 tests, all pass (this module: 10 format-money + 9 API tests).
- `EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/tsc --noEmit` from `apps/mobile` — 2026-12-01 14:10: zero errors in this module's files (one own bug fixed: `warehouseName` optional in the DTO needed `?? null`). The full-app run reports 35 pre-existing errors in other agents' modules — none in this module, none touched here.

## Next Steps

1. Run the verification commands above; fix failures in this module's code.
2. Wire routes under `src/app/` (coordinator / another agent — `src/app/**` is out of scope here).
3. Add confirm/close/cancel actions and the non-base-unit picker when the scope extends.

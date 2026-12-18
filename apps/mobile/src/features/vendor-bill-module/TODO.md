# TODO — vendor-bill-module (Purchases agent, Phase 3)

Task: vendor bills list/detail/create (create from a posted receipt),
payments shown on the bill detail, and vendor list/detail screens
reading the party API directly (party-module does not exist yet).

## Pending

- [ ] Route wiring under `src/app/` (tabs / Purchases screens) — out of scope for this agent; containers take `orgId` and callback props, routes decide.
- [ ] Manual create-bill with hand-typed receipt lines (no receipt picker) — needs a receipt-line browser; the from-receipt flow covers mobile creation for now.
- [ ] Vendor create/update on mobile — belongs to party-module (Sales agent); this feature is read-only for vendors.
- [ ] Post / reverse / delete bill actions on mobile — server supports them; not in this phase's scope (list/detail/create only).

## In Progress

(none)

## Completed

- [x] Vendor-bill API layer (`vendor-bill-api.ts`) — list/detail/from-receipt create + bill payments, envelope normalisers — completed: 2026-12-01 14:10
- [x] Vendor (party) API layer (`vendors/vendor-api.ts`) — options/list/get for role VENDOR — completed: 2026-12-01 14:10
- [x] Vendor bill list container + pure view (status chips, client search) — completed: 2026-12-01 14:10
- [x] Vendor bill detail container + pure view (amounts, lines, payments section, record-payment callback) — completed: 2026-12-01 14:10
- [x] Create bill from receipt form (vendor → order → POSTED receipt → header fields) — completed: 2026-12-01 14:10
- [x] Vendor list + vendor detail (contacts, bills, BigInt outstanding total) — completed: 2026-12-01 14:10
- [x] Normaliser + paymentsForBill tests — completed: 2026-12-01 14:10

## Blocked

- [ ] None.

## Decisions and Notes

- Endpoints verified against server routes before calling: `GET /vendorBill/.../vendor-bills?status=&partyId=`, `GET .../vendor-bills/{id}`, `POST .../vendor-bills/from-receipt`, `GET /vendorPayment/.../vendor-payments?partyId=`, `GET /party/.../party-options?role=VENDOR`, `GET /party/.../parties?role=VENDOR`, `GET /party/.../parties/{partyId}`. No endpoint or field invented.
- Bill detail payments: the server has no payments-by-bill endpoint. The detail lists the bill's supplier's payments (`?partyId=`) and keeps only allocations naming the bill — same source as web's bill-detail payments tab, narrowed to the bill's supplier.
- Create is from-receipt only: `CreateVendorBillSchema` needs receipt lines with `purchaseReceiptLineId`; the server's dedicated from-receipt endpoint prefills them. A manual-lines create would need a receipt-line browser and is deferred.
- Offline: `vendor_bill` is NOT in `SYNC_WRITABLE_ENTITIES` (only `sales_order`, `sales_invoice`, `customer_payment`, `stock_movement`). Bill creation posts online via `apiClient` and needs connectivity. Created bills are DRAFT; posting is never done from the phone.
- Vendors live here, not in party-module: party-module does not exist yet (Sales agent owns it). When it lands, `vendors/` should be deleted and these screens should consume it — the vendor API layer (`vendors/vendor-api.ts`) is the seam to replace. Duplication risk noted for the coordinator.
- Money: `formatMinorAmount` / `majorToMinor` live in `purchase-order-module/lib/format-money.ts` (ported from web) and are imported from there, mirroring web.
- i18n: all copy from the wired `vendor-bill`, `vendor-payment`, `party`, `purchase-order`, `purchase-receipt` and `common` namespaces. Two keys do not exist in contracts and use English fallbacks via `t(key, 'fallback')`: `vendor-bill:ui.credited` ("Credited") and `common:combobox.retry` ("Retry"). No `src/i18n/resources.ts` edit was made.

## Modified Files

- `apps/mobile/src/features/vendor-bill-module/types.ts` (new)
- `apps/mobile/src/features/vendor-bill-module/vendor-bill-api.ts` (new)
- `apps/mobile/src/features/vendor-bill-module/list/vendor-bill-list.tsx` (new)
- `apps/mobile/src/features/vendor-bill-module/list/vendor-bill-list-view.tsx` (new)
- `apps/mobile/src/features/vendor-bill-module/details/vendor-bill-details.tsx` (new)
- `apps/mobile/src/features/vendor-bill-module/details/vendor-bill-details-view.tsx` (new)
- `apps/mobile/src/features/vendor-bill-module/forms/create-vendor-bill-form.tsx` (new)
- `apps/mobile/src/features/vendor-bill-module/vendors/vendor-api.ts` (new)
- `apps/mobile/src/features/vendor-bill-module/vendors/vendor-list.tsx` (new)
- `apps/mobile/src/features/vendor-bill-module/vendors/vendor-list-view.tsx` (new)
- `apps/mobile/src/features/vendor-bill-module/vendors/vendor-details.tsx` (new)
- `apps/mobile/src/features/vendor-bill-module/vendors/vendor-details-view.tsx` (new)
- `apps/mobile/src/features/vendor-bill-module/__tests__/vendor-bill-api.test.ts` (new)
- `apps/mobile/src/features/vendor-bill-module/index.ts` (new)
- `apps/mobile/src/features/vendor-bill-module/TODO.md` (new)

## Verification

- `EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/vitest run src/features/vendor-bill-module src/features/purchase-order-module src/features/vendor-payment-module src/features/purchase-receipt-module src/features/purchase-return-module` from `apps/mobile` — 2026-12-01 14:10: 7 files, 48 tests, all pass (this module: 10 tests).
- `EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/tsc --noEmit` from `apps/mobile` — 2026-12-01 14:10: zero errors in this module's files. The full-app run reports 35 pre-existing errors in other agents' modules (accounting, item, party, sales-order, inventory-adjustment, stock-movement, warehouse, `src/app` routes) — none in this module, none touched here.
- Two own bugs found and fixed during verification: the payment test fixture needed an explicit `VendorPaymentDto` type (literal widening), and `bill.outstandingMinor` in the vendor-payment form was the wrong field name (real field is `outstandingAmount`).

## Next Steps

1. Run the verification commands above; fix failures in this module's code.
2. Wire routes under `src/app/` (coordinator / another agent — `src/app/**` is out of scope here).
3. When party-module lands, delete `vendors/` and re-point the bill screens at it.

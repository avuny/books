# TODO — purchase-return-module (Purchases agent, Phase 3 — stretch)

Task: purchase returns list/detail/create. The server fully implements
the purchase-return module, so this is a build, not a gap report.

## Pending

- [ ] Route wiring under `src/app/` (tabs / Purchases screens) — out of scope for this agent; containers take `orgId` and callback props, routes decide.
- [ ] Post / reverse / delete return actions on mobile — server supports them; not in this phase's scope (list/detail/create only). A DRAFT return created on the phone must be posted from web (or a later mobile action) before stock moves.
- [ ] Returning from a different location than the receipt line's — the create form fixes each line's location to where the goods were received; the server accepts any location, web lets the user pick. Mobile defers the picker.

## In Progress

(none)

## Completed

- [x] Purchase-return API layer (`purchase-return-api.ts`) — list-by-receipt/detail/returnable/create, envelope normalisers — completed: 2026-12-01 14:10
- [x] Exact quantity math lib (`lib/returnable.ts`, scaled-BigInt division) + tests — completed: 2026-12-01 14:10
- [x] Return list container + pure view (returns of one receipt) — completed: 2026-12-01 14:10
- [x] Return detail container + pure view (cost, lines, against buckets) — completed: 2026-12-01 14:10
- [x] Create purchase return form (returnable buckets → quantities per line, reason, date) — completed: 2026-12-01 14:10
- [x] Returns section wired into the purchase receipt detail — completed: 2026-12-01 14:10
- [x] Normaliser tests — completed: 2026-12-01 14:10

## Blocked

- [ ] None.

## Decisions and Notes

- Endpoints verified against server routes before calling: `GET /purchaseReturn/.../purchase-receipts/{id}/returns`, `GET .../purchase-receipts/{id}/returnable`, `POST .../purchase-receipts/{id}/returns`, `GET .../purchase-returns/{id}`. No endpoint or field invented.
- Returnable quantities are BASE quantities; the form types quantities in the receipt line's unit, so the cap is `baseQty / baseUnitFactor` computed with exact scaled-BigInt division truncated toward zero (`lib/returnable.ts`) — the form can never offer more than is returnable. The server re-validates on submit.
- Cost is never typed: the stock engine decides it at post (`engineCostAmount` is "0" until posted). The form sends no cost.
- The reason is required in the form (contracts locale `ui.reasonRequired`) even though the schema leaves it nullish — the server accepts it.
- Offline: `purchase_return` is NOT in `SYNC_WRITABLE_ENTITIES`. Creating a return posts online via `apiClient` and needs connectivity. Created returns are DRAFT; posting is never done from the phone.
- i18n: all copy from the wired `purchase-return` and `common` namespaces. Five keys do not exist in the `purchase-return` namespace and use English fallbacks via `t(key, 'fallback')`: `ui.titleNoNumber` ("Returns"), `ui.back` ("Back"), `ui.receipt` ("Receipt"), `ui.notes` ("Notes"), `ui.lines` ("Lines"). No `src/i18n/resources.ts` edit was made.

## Modified Files

- `apps/mobile/src/features/purchase-return-module/types.ts` (new)
- `apps/mobile/src/features/purchase-return-module/purchase-return-api.ts` (new)
- `apps/mobile/src/features/purchase-return-module/lib/returnable.ts` (new)
- `apps/mobile/src/features/purchase-return-module/lib/__tests__/returnable.test.ts` (new)
- `apps/mobile/src/features/purchase-return-module/list/purchase-return-list.tsx` (new)
- `apps/mobile/src/features/purchase-return-module/list/purchase-return-list-view.tsx` (new)
- `apps/mobile/src/features/purchase-return-module/details/purchase-return-details.tsx` (new)
- `apps/mobile/src/features/purchase-return-module/details/purchase-return-details-view.tsx` (new)
- `apps/mobile/src/features/purchase-return-module/forms/create-purchase-return-form.tsx` (new)
- `apps/mobile/src/features/purchase-return-module/__tests__/purchase-return-api.test.ts` (new)
- `apps/mobile/src/features/purchase-return-module/index.ts` (new)
- `apps/mobile/src/features/purchase-return-module/TODO.md` (new)
- `apps/mobile/src/features/purchase-receipt-module/details/purchase-receipt-details.tsx` (modified: returns section)
- `apps/mobile/src/features/purchase-receipt-module/details/purchase-receipt-details-view.tsx` (modified: returns section)
- `apps/mobile/src/features/purchase-receipt-module/index.ts` (modified: export `PurchaseReceiptReturnRow`)
- `apps/mobile/src/features/purchase-receipt-module/TODO.md` (modified: returns section done)

## Verification

- `EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/vitest run src/features/vendor-bill-module src/features/purchase-order-module src/features/vendor-payment-module src/features/purchase-receipt-module src/features/purchase-return-module` from `apps/mobile` — 2026-12-01 14:10: 7 files, 48 tests, all pass (this module: 5 API + 5 returnable-math tests).
- `EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/tsc --noEmit` from `apps/mobile` — 2026-12-01 14:10: zero errors in this module's files. The full-app run reports 35 pre-existing errors in other agents' modules — none in this module, none touched here.

## Next Steps

1. Run the verification commands above; fix failures in this module's code.
2. Wire routes under `src/app/` (coordinator / another agent — `src/app/**` is out of scope here).
3. Add post/reverse actions when the scope extends.

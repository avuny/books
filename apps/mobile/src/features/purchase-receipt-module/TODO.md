# TODO — purchase-receipt-module (Purchases agent, Phase 3)

Task: purchase receipts list/detail. The server implements the full
purchase-receipt module, so this is a build, not a gap report.

## Pending

- [ ] Route wiring under `src/app/` (tabs / Purchases screens) — out of scope for this agent; containers take `orgId` and callback props, routes decide.
- [ ] Create receipt on mobile — NOT built in this phase. A receipt posts stock, so a create flow needs the offline capture story (receipts are not sync-writable) and the full line editor (received/accepted/rejected per PO line, batches, expiry). Web has it; mobile defers it. The receipt detail's "Create bill" action is the mobile path from a receipt to money.
- [ ] Post / reverse receipt actions on mobile — server supports them; not in this phase's scope (list/detail only).

## In Progress

(none)

## Completed

- [x] Purchase-receipt API layer (`purchase-receipt-api.ts`) — list-by-order/detail, envelope normalisers — completed: 2026-12-01 14:10
- [x] Receipt list container + pure view (receipts of one order) — completed: 2026-12-01 14:10
- [x] Receipt detail container + pure view (header, value, lines, create-bill action, returns section) — completed: 2026-12-01 14:10
- [x] Normaliser tests — completed: 2026-12-01 14:10

## Blocked

- [ ] None.

## Decisions and Notes

- Endpoints verified against server routes before calling: `GET /purchaseReceipt/.../purchase-orders/{orderId}/receipts`, `GET /purchaseReceipt/.../purchase-receipts/{id}`. No endpoint or field invented.
- There is NO global receipt list endpoint: receipts are listed per purchase order only. The mobile receipts list is therefore always scoped to an order (reached from the order detail), and the create-bill form picks a receipt the same way. A global "all receipts" screen would need a backend addition (new list endpoint) — flagged for the coordinator, not built.
- Receipts are read-only on mobile in this phase (list/detail only, no create/post/reverse).
- i18n: all copy from the wired `purchase-receipt` and `common` namespaces. Three keys do not exist in the `purchase-receipt` namespace and use English fallbacks via `t(key, 'fallback')`: `ui.back` ("Back"), `ui.purchaseOrder` ("Purchase order"), `ui.lines` ("Lines"). No `src/i18n/resources.ts` edit was made.

## Modified Files

- `apps/mobile/src/features/purchase-receipt-module/types.ts` (new)
- `apps/mobile/src/features/purchase-receipt-module/purchase-receipt-api.ts` (new)
- `apps/mobile/src/features/purchase-receipt-module/list/purchase-receipt-list.tsx` (new)
- `apps/mobile/src/features/purchase-receipt-module/list/purchase-receipt-list-view.tsx` (new)
- `apps/mobile/src/features/purchase-receipt-module/details/purchase-receipt-details.tsx` (new)
- `apps/mobile/src/features/purchase-receipt-module/details/purchase-receipt-details-view.tsx` (new)
- `apps/mobile/src/features/purchase-receipt-module/__tests__/purchase-receipt-api.test.ts` (new)
- `apps/mobile/src/features/purchase-receipt-module/index.ts` (new)
- `apps/mobile/src/features/purchase-receipt-module/TODO.md` (new)

## Verification

- `EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/vitest run src/features/vendor-bill-module src/features/purchase-order-module src/features/vendor-payment-module src/features/purchase-receipt-module src/features/purchase-return-module` from `apps/mobile` — 2026-12-01 14:10: 7 files, 48 tests, all pass (this module: 4 tests).
- `EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/tsc --noEmit` from `apps/mobile` — 2026-12-01 14:10: zero errors in this module's files. The full-app run reports 35 pre-existing errors in other agents' modules — none in this module, none touched here.

## Next Steps

1. Run the verification commands above; fix failures in this module's code.
2. Wire routes under `src/app/` (coordinator / another agent — `src/app/**` is out of scope here).
3. Build receipt creation (with its offline story) as its own phase.

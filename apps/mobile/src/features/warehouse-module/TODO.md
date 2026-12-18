# Warehouse Module — TODO

Phase 3 (Inventory) of the Avuny ERP mobile redesign.
Contracts: `packages/contracts/src/warehouse/`, `packages/contracts/src/warehouse-location/`.
Server: `apps/server/src/api/modules/warehouse/` (`GET /organizations/{orgId}/warehouses`,
`GET /warehouses/{warehouseId}`), `apps/server/src/api/modules/warehouse-location/`
(`GET /organizations/{orgId}/locations`), `apps/server/src/api/modules/stock-movement/`
(`GET /organizations/{orgId}/stock-balances`).
Web reference: `apps/web/src/features/warehouse-module/`.

## Task Overview

Warehouses list + detail (locations, stock snapshot). No create/edit in this
phase (create is POST-capable but the task scoped list + detail; see Pending).

## Pending

- [ ] Create / update / deactivate / set-default warehouse (POST actions exist
  server-side; UI not built in this phase).
- [ ] Wire routes in `src/app/` (coordinator — out of scope for this agent).

## Completed

- [x] Verify server endpoints + contracts schemas — completed: 2026-12-01 14:10
- [x] Warehouses list (search, status + type chips, pagination) — completed: 2026-12-01 14:10
- [x] Warehouse details (locations, stock snapshot grouped by location) — completed: 2026-12-01 14:10

## Blocked

- [ ] No blockers.

## Decisions and Notes

- The warehouse list shows physical AND virtual warehouses with a type
  filter, mirroring the web warehouse list. The virtual-warehouse rule
  (never show System/Adjustment/Transit/Supplier/Customer names) applies
  to stock-movement display, where virtual warehouses are counterparties;
  the warehouse module itself owns these records and the web list shows
  them with a type badge. Stock snapshot rows, by contrast, only ever
  show physical locations (stock balances are filtered to the warehouse
  and virtual warehouses hold no on-hand stock shown here).
- Warehouse detail stock snapshot uses `GET /stock-balances?warehouseId=`
  (first 20 rows); per-item detail is out of scope for this screen.

## Modified Files

- `apps/mobile/src/features/warehouse-module/types.ts` (new)
- `apps/mobile/src/features/warehouse-module/warehouse-api.ts` (new)
- `apps/mobile/src/features/warehouse-module/list/warehouse-mobile-card.tsx` (new)
- `apps/mobile/src/features/warehouse-module/list/warehouse-list-view.tsx` (new)
- `apps/mobile/src/features/warehouse-module/list/warehouse-list.tsx` (new)
- `apps/mobile/src/features/warehouse-module/list/index.ts` (new)
- `apps/mobile/src/features/warehouse-module/details/warehouse-details-view.tsx` (new)
- `apps/mobile/src/features/warehouse-module/details/warehouse-details.tsx` (new)
- `apps/mobile/src/features/warehouse-module/details/index.ts` (new)
- `apps/mobile/src/features/warehouse-module/__tests__/warehouse-api.test.ts` (new)
- `apps/mobile/src/features/warehouse-module/index.ts` (new)
- `apps/mobile/src/features/warehouse-module/TODO.md` (new)

## Verification

- `EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/vitest run src/features/warehouse-module` — 2026-12-01 14:10: 9/9 pass (6 api normalisers + 3 snapshot lib).
- `./node_modules/.bin/tsc --noEmit` (from `apps/mobile`) — 2026-12-01 14:10: 0 errors in this module (43 errors total in the app, all in other agents' modules).
- Final combined run 2026-12-01 12:25: all five inventory modules **54/54 pass**; `tsc --noEmit` 0 errors in this module, 6 errors total in the app (2 in `src/app/**` item routes — missing `orgId`/`onViewItem` props, coordinator's — and 4 in `accounting-module`, another agent's).

## Next Steps

- Run vitest + tsc for this module; fix failures in own code.
- Coordinator: wire `src/app/` routes for warehouses list / details.

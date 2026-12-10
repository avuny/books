# Item Module — TODO

Phase 3 (Inventory) of the Avuny ERP mobile redesign.
Contracts: `packages/contracts/src/item/`. Server: `apps/server/src/api/modules/item/`
(`GET/POST /organizations/{orgId}/items`, `GET /items/{itemId}`).
Web reference: `apps/web/src/features/item-module/`.

## Task Overview

Real item list (search, category/status filter chips, sort, pull-to-refresh,
FlatList with pagination), item detail (sections, stock per warehouse,
movements), create-item form (react-hook-form + contracts schema, sticky
bottom actions, validation, success/error feedback).

## Pending

- [ ] Update item (PATCH) + delete item (DELETE) — `apiClient` has only
  `get`/`post`; needs a client change outside this feature's scope.
- [ ] Opening-stock lines on create (needs location picker + batch fields).
- [ ] Reuse an existing unit collection on create (`unitCollectionId`
  instead of `baseUnitId`) — needs a unit-collection picker.
- [ ] Per-unit prices on create (`unitPrices`) — needs the item's unit
  collection first, which only exists after the item is created.
- [ ] Wire routes in `src/app/` (coordinator — out of scope for this agent).

## Completed

- [x] Verify server endpoints + contracts schemas — completed: 2026-12-01 14:10
- [x] Item list (search, status + category chips, pagination, pull-to-refresh) — completed: 2026-12-01 14:10
- [x] Item details (sections, stock per warehouse, movements) — completed: 2026-12-01 14:10
- [x] Create-item form (react-hook-form + CreateItemSchema, sticky actions) — completed: 2026-12-01 14:10

## Blocked

- [ ] No blockers. Note: item creation is online-only — `item` is not in
  `SYNC_WRITABLE_ENTITIES`, so there is no outbox path; the form posts via
  `apiClient` and fails visibly offline.

## Decisions and Notes

- No `@hookform/resolvers` in this app (not installed; no new dependencies
  allowed). The create form validates with `CreateItemSchema.safeParse`
  on submit and maps issues onto fields with `setError`.
- `apiClient` implements only `get`/`post`, so update/delete mutations
  are not built; the create/confirm/cancel-style POST actions used by
  this phase all work.
- Category/unit pickers load the first 50 options (the options endpoints
  cap at 50); there is no search inside the picker sheet (the design
  system's `Selector` has no search input).
- Item detail stock: `GET /items/{itemId}/stock` via the
  stock-movement module; only `warehouseType === 'physical'` rows are
  rendered, in-transit is a number, never a virtual warehouse name.
- Item detail movements: `StockMovementList` scoped by `itemId`, with the
  server-computed running balance taken verbatim.

## Modified Files

- `apps/mobile/src/features/item-module/types.ts` (rewritten)
- `apps/mobile/src/features/item-module/item-api.ts` (rewritten)
- `apps/mobile/src/features/item-module/list/item-mobile-card.tsx` (rewritten)
- `apps/mobile/src/features/item-module/list/item-list-view.tsx` (new)
- `apps/mobile/src/features/item-module/list/item-list.tsx` (rewritten)
- `apps/mobile/src/features/item-module/list/index.ts` (new)
- `apps/mobile/src/features/item-module/details/item-details-view.tsx` (new)
- `apps/mobile/src/features/item-module/details/item-details.tsx` (rewritten)
- `apps/mobile/src/features/item-module/details/index.ts` (new)
- `apps/mobile/src/features/item-module/forms/create-item-form-types.ts` (new)
- `apps/mobile/src/features/item-module/forms/use-create-item-form-copy.ts` (new)
- `apps/mobile/src/features/item-module/forms/create-item-form.tsx` (rewritten)
- `apps/mobile/src/features/item-module/forms/create-item.tsx` (new)
- `apps/mobile/src/features/item-module/forms/index.ts` (new)
- `apps/mobile/src/features/item-module/__tests__/item-api.test.ts` (new)
- `apps/mobile/src/features/item-module/index.ts` (rewritten)
- `apps/mobile/src/features/item-module/TODO.md` (new)

## Verification

- `EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/vitest run src/features/item-module` — 2026-12-01 14:10: 10/10 pass (api normalisers, query builder, create validation).
- `./node_modules/.bin/tsc --noEmit` (from `apps/mobile`) — 2026-12-01 14:10: 0 errors in this module. All 15 errors are in `src/features/purchase-order-module/` (another agent's in-progress work).
- Final combined run 2026-12-01 12:25: all five inventory modules **54/54 pass**; `tsc --noEmit` 0 errors in this module, 6 errors total in the app (2 in `src/app/**` item routes — missing `orgId`/`onViewItem` props, coordinator's — and 4 in `accounting-module`, another agent's).

## Next Steps

- Run vitest + tsc for this module; fix failures in own code.
- Coordinator: wire `src/app/` routes for items list / details / create.

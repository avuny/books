# Inventory Transfer Module — TODO

Phase 3 (Inventory) of the Avuny ERP mobile redesign.
Contracts: `packages/contracts/src/inventory-transfer/`.
Server: `apps/server/src/api/modules/inventory-transfer/` — the transfer
module IS implemented server-side (full routes in `hono-routes/index.ts`,
mounted at `/inventoryTransfer`): `GET/POST
/organizations/{orgId}/inventory-transfers`, `GET/PATCH/DELETE /{id}`,
`POST /{id}/dispatch|receive|return|reverse|cancel|close-short`,
`POST /{id}/receipts/{receiptId}/reverse`, `GET .../options`.
Web reference: `apps/web/src/features/inventory-transfer-module/`.

## Task Overview

Transfers list + detail + create (draft), with the server's lifecycle:
create a DRAFT → dispatch (stock goes in transit) → receive (full or
partial) / return to source / close short (write off) / reverse a step.
Cancel is draft-only. All stock effects are server-side; the phone never
posts stock directly.

## Pending

- [ ] Update draft (PATCH) + delete draft (DELETE) — `apiClient` has only
  `get`/`post`; needs a client change outside this feature's scope.
- [ ] Partial dispatch / partial receive with per-line quantities (the
  detail actions dispatch/receive everything pending; per-line quantity
  editing needs a receive form).
- [ ] Reverse a single receipt (`POST /{id}/receipts/{receiptId}/reverse`)
  — endpoint exists; no UI yet.
- [ ] Item picker search inside the create form (options load the first 50
  items; the design-system `Selector` has no search input).
- [ ] Batch selection on lines for batch-tracked items (server requires a
  batch for batch-tracked items on dispatch; the form blocks them with a
  visible message instead of faking it).
- [ ] Wire routes in `src/app/` (coordinator — out of scope for this agent).

## In Progress

- [ ] None — transfers list + details + create finished; remaining work is in Pending (route wiring is the coordinator's).

## Completed

- [x] Verify server endpoints + contracts schemas (transfer IS implemented — the repo AGENTS.md "future feature" note is out of date for this branch) — completed: 2026-12-01 14:10
- [x] Transfers list + details + create — completed: 2026-12-01 12:25

## Blocked

- [ ] No blockers. Note: transfers are NOT a sync entity
  (`SYNC_ENTITIES` has no `inventory_transfer`), so create/dispatch/
  receive are online-only via `apiClient` and fail visibly offline.

## Decisions and Notes

- Receive-all-pending: the detail "Receive" action builds its lines from
  the DTO's allocations (`allocationId` + `pendingBaseQty`); it receives
  everything still in transit at the lines' destination locations.
  Dispatch-all: dispatch posts `{}` (no lines), which the server treats
  as "send every line in full". Return/close-short likewise post `{}`.
- The `inventory-transfer` locale namespace has only `errors` /
  `labels` / `msgs` / `ui` — no `list` / `create` / `fields` / `table` /
  `pagination` sections. Containers use `t(key, 'English fallback')`
  for those; the missing keys are listed in the final report (contracts
  change needed, not invented here).
- No `@hookform/resolvers` in this app: the create form validates with
  `CreateInventoryTransferSchema.safeParse` on submit and maps issues
  onto fields with `setError`.

## Modified Files

- `apps/mobile/src/features/inventory-transfer-module/types.ts` (new)
- `apps/mobile/src/features/inventory-transfer-module/inventory-transfer-api.ts` (new)
- `apps/mobile/src/features/inventory-transfer-module/lib/transfer-progress.ts` (new)
- `apps/mobile/src/features/inventory-transfer-module/lib/transfer-progress.test.ts` (new)
- `apps/mobile/src/features/inventory-transfer-module/list/inventory-transfer-mobile-card.tsx` (new)
- `apps/mobile/src/features/inventory-transfer-module/list/inventory-transfer-list-view.tsx` (new)
- `apps/mobile/src/features/inventory-transfer-module/list/inventory-transfer-list.tsx` (new)
- `apps/mobile/src/features/inventory-transfer-module/list/index.ts` (new)
- `apps/mobile/src/features/inventory-transfer-module/details/inventory-transfer-details-view.tsx` (new)
- `apps/mobile/src/features/inventory-transfer-module/details/inventory-transfer-details.tsx` (new)
- `apps/mobile/src/features/inventory-transfer-module/details/index.ts` (new)
- `apps/mobile/src/features/inventory-transfer-module/forms/inventory-transfer-form-types.ts` (new)
- `apps/mobile/src/features/inventory-transfer-module/forms/use-inventory-transfer-form-copy.ts` (new)
- `apps/mobile/src/features/inventory-transfer-module/forms/transfer-line-fields.tsx` (new)
- `apps/mobile/src/features/inventory-transfer-module/forms/transfer-line-editor.tsx` (new)
- `apps/mobile/src/features/inventory-transfer-module/forms/create-inventory-transfer-form.tsx` (new)
- `apps/mobile/src/features/inventory-transfer-module/forms/create-inventory-transfer.tsx` (new)
- `apps/mobile/src/features/inventory-transfer-module/forms/index.ts` (new)
- `apps/mobile/src/features/inventory-transfer-module/__tests__/inventory-transfer-api.test.ts` (new)
- `apps/mobile/src/features/inventory-transfer-module/index.ts` (new)
- `apps/mobile/src/features/inventory-transfer-module/TODO.md` (new)

## Verification

- `EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/vitest run src/features/inventory-transfer-module` — **11/11 pass** (6 api + 5 transfer-progress), 2026-12-01 12:25.
- Full five-module run (`item-module`, `warehouse-module`, `inventory-adjustment-module`, `inventory-transfer-module`, `stock-movement-module`) — **54/54 pass** (9 test files), 2026-12-01 12:25.
- `./node_modules/.bin/tsc --noEmit` (from `apps/mobile`) — **0 errors in this module**; 6 errors remain in the app, all outside this scope: 2 in `src/app/**` route files (`(tabs)/items.tsx`, `organization/[orgId]/items/[itemId].tsx` — render `ItemList`/`ItemDetails` without the required `orgId`/`onViewItem` props; route wiring is the coordinator's) and 4 in `accounting-module` (another agent's module). Fixed one own error in this run: wrong import depth for `sumDecimalStrings` (`../../../warehouse-module` → `../../warehouse-module`).

## Next Steps

- Coordinator: wire `src/app/` routes for transfers list / details / create.

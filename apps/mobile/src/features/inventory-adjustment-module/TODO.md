# Inventory Adjustment Module — TODO

Phase 3 (Inventory) of the Avuny ERP mobile redesign.
Contracts: `packages/contracts/src/inventory-adjustment/` (SPEC.md).
Server: `apps/server/src/api/modules/inventory-adjustment/`
(`GET/POST /organizations/{orgId}/inventory-adjustments`,
`GET /{id}`, `POST /{id}/confirm`, `POST /{id}/cancel`,
`GET /inventory-adjustments/reasons`, `GET /inventory-adjustments/snapshot`).
Web reference: `apps/web/src/features/inventory-adjustment-module/`.

## Task Overview

Adjustments list + detail + create, following the server's draft/confirm
flow: create saves a DRAFT (no stock effect), confirm posts the stock
movement + journal entry, cancel voids a draft. Confirm/cancel are
server-side only — the phone never posts stock directly.

## Pending

- [ ] Update draft (PATCH) + delete draft (DELETE) — `apiClient` has only
  `get`/`post`; needs a client change outside this feature's scope.
- [ ] Item picker search inside the create form (options load the first 50
  items; the design-system `Selector` has no search input).
- [ ] Batch selection on lines for batch-tracked items (server requires
  `batchId`; the form blocks batch-tracked items with a visible message
  instead of faking it).
- [ ] Wire routes in `src/app/` (coordinator — out of scope for this agent).

## Completed

- [x] Verify server endpoints + contracts schemas — completed: 2026-12-01 14:10
- [x] Adjustments list (search, status chips, pagination) — completed: 2026-12-01 14:10
- [x] Adjustment details (lines, confirm/cancel for drafts) — completed: 2026-12-01 14:10
- [x] Create-adjustment form (draft, snapshot per line, gain cost, direction check) — completed: 2026-12-01 14:10

## Blocked

- [ ] No blockers. Note: adjustments are NOT a sync entity
  (`SYNC_ENTITIES` has no `inventory_adjustment`), so create/confirm/
  cancel are online-only via `apiClient` and fail visibly offline.
  A draft created offline would need a new sync entity + server replay
  path — a backend change, not built here.

## Decisions and Notes

- Draft/confirm flow: create → DRAFT (no stock effect). Confirm posts the
  stock movement + journal; only DRAFT adjustments show Confirm/Cancel.
  Confirm and cancel are POST endpoints, so they work with `apiClient`.
- Each line needs a stock snapshot (`GET .../snapshot`) taken before the
  count: the snapshot returns the system quantity + a `snapshotToken`
  that the create call sends back, so the server can reject a stale
  count (`INVENTORY_ADJUSTMENT_STALE_COUNT`).
- Gain lines (counted above system) need a unit cost (minor units per
  base unit); a zero cost needs a zero-cost reason (SAMPLE / PROMOTION /
  FREE_ISSUE / OTHER). The form shows the cost fields only for gain
  lines and pre-fills the server's `proposedUnitCost` when present.
- Reason direction is enforced: a line whose counted-vs-system direction
  does not match the reason's direction is rejected by the server
  (`INVENTORY_ADJUSTMENT_DIRECTION_MISMATCH`); the form validates this
  client-side before submitting, using the snapshot.
- No `@hookform/resolvers` in this app: the create form validates with
  `CreateInventoryAdjustmentSchema.safeParse` on submit and maps issues
  onto fields with `setError`.

## Modified Files

- `apps/mobile/src/features/inventory-adjustment-module/types.ts` (new)
- `apps/mobile/src/features/inventory-adjustment-module/inventory-adjustment-api.ts` (new)
- `apps/mobile/src/features/inventory-adjustment-module/lib/adjustment-lines.ts` (new)
- `apps/mobile/src/features/inventory-adjustment-module/lib/adjustment-lines.test.ts` (new)
- `apps/mobile/src/features/inventory-adjustment-module/list/inventory-adjustment-mobile-card.tsx` (new)
- `apps/mobile/src/features/inventory-adjustment-module/list/inventory-adjustment-list-view.tsx` (new)
- `apps/mobile/src/features/inventory-adjustment-module/list/inventory-adjustment-list.tsx` (new)
- `apps/mobile/src/features/inventory-adjustment-module/list/index.ts` (new)
- `apps/mobile/src/features/inventory-adjustment-module/details/inventory-adjustment-details-view.tsx` (new)
- `apps/mobile/src/features/inventory-adjustment-module/details/inventory-adjustment-details.tsx` (new)
- `apps/mobile/src/features/inventory-adjustment-module/details/index.ts` (new)
- `apps/mobile/src/features/inventory-adjustment-module/forms/inventory-adjustment-form-types.ts` (new)
- `apps/mobile/src/features/inventory-adjustment-module/forms/use-inventory-adjustment-form-copy.ts` (new)
- `apps/mobile/src/features/inventory-adjustment-module/forms/adjustment-line-editor.tsx` (new)
- `apps/mobile/src/features/inventory-adjustment-module/forms/create-inventory-adjustment-form.tsx` (new)
- `apps/mobile/src/features/inventory-adjustment-module/forms/create-inventory-adjustment.tsx` (new)
- `apps/mobile/src/features/inventory-adjustment-module/forms/index.ts` (new)
- `apps/mobile/src/features/inventory-adjustment-module/__tests__/inventory-adjustment-api.test.ts` (new)
- `apps/mobile/src/features/inventory-adjustment-module/index.ts` (new)
- `apps/mobile/src/features/inventory-adjustment-module/TODO.md` (new)

## Verification

- `EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/vitest run src/features/inventory-adjustment-module` — 2026-12-01 14:10: 12/12 pass (8 api + 4 line-direction lib).
- `./node_modules/.bin/tsc --noEmit` (from `apps/mobile`) — 2026-12-01 14:10: 0 errors in this module (43 errors total in the app, all in other agents' modules).
- Final combined run 2026-12-01 12:25: all five inventory modules **54/54 pass**; `tsc --noEmit` 0 errors in this module, 6 errors total in the app (2 in `src/app/**` item routes — missing `orgId`/`onViewItem` props, coordinator's — and 4 in `accounting-module`, another agent's).

## Next Steps

- Run vitest + tsc for this module; fix failures in own code.
- Coordinator: wire `src/app/` routes for adjustments list / details / create.

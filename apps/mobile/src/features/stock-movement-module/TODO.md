# Stock Movement Module — TODO

Phase 3 (Inventory) of the Avuny ERP mobile redesign. Read-only movement history.
Contracts SPEC: `packages/contracts/src/stock-movement/SPEC.md`.
Server: `apps/server/src/api/modules/stock-movement/` — `GET /organizations/{orgId}/stock-movements`,
`GET /organizations/{orgId}/stock-balances`, `GET /organizations/{orgId}/items/{itemId}/stock`.
Web reference: `apps/web/src/features/stock-movement-module/`.

## Task Overview

Build the mobile stock-movement feature (read-only): movement history list with
type filter + search, per-row physical warehouse/location + IN/OUT direction,
quantities as positive strings in the base unit, server-computed running balance
per (item, location), chronological. Virtual warehouse names (System / Adjustment /
Transit / Supplier / Customer) are NEVER shown.

## Pending

- [ ] Wire routes in `src/app/` (coordinator — out of scope for this agent)

## Completed

- [x] Verify server endpoints + contracts schemas — completed: 2026-12-01 14:10
- [x] `stock-movement-api.ts` (envelope normalisers, `useStockMovements`, `useStockBalances`, `useItemStock`) — completed: 2026-12-01 14:10
- [x] `lib/stock-movement-display.ts` + tests (physical-only display, direction fallback) — completed: 2026-12-01 14:10
- [x] `list/` pure view + container + row card — completed: 2026-12-01 14:10

## Blocked

- [ ] No blockers. Note: the server returns `runningBalance` per (item, location)
  only when the history query is scoped; the client never recomputes balances.

## Decisions and Notes

- Running balance is taken verbatim from the server (`runningBalance` on each
  history item). The server computes it with a window function partitioned by
  (item, physical location), ordered chronologically — the client must not
  recompute it from a paged list (outer filters/pagination would corrupt it).
- Physical display: prefer the server's `physicalWarehouseName` /
  `physicalLocationName` / `direction` fields; fall back to deriving the physical
  side from `fromWarehouseType` / `toWarehouseType` (the physical side is the
  one whose warehouse type is `physical`). Virtual names are never rendered.
- Quantities stay strings; no `Number()` coercion for display.
- No write actions: movements are posted only by server-side document flows
  (adjustment confirm, transfer dispatch/receive, sales, purchases). Nothing
  in this module posts stock from the phone.
- i18n: `stock-movement` namespace is wired but has no `list.*` title/empty
  keys — containers use `t(key, 'English fallback')`. Missing keys are listed
  in the final report (contracts change needed, not invented here).

## Modified Files

- `apps/mobile/src/features/stock-movement-module/types.ts` (new)
- `apps/mobile/src/features/stock-movement-module/stock-movement-api.ts` (new)
- `apps/mobile/src/features/stock-movement-module/lib/stock-movement-display.ts` (new)
- `apps/mobile/src/features/stock-movement-module/lib/stock-movement-display.test.ts` (new)
- `apps/mobile/src/features/stock-movement-module/list/stock-movement-list.tsx` (new)
- `apps/mobile/src/features/stock-movement-module/list/stock-movement-list-view.tsx` (new)
- `apps/mobile/src/features/stock-movement-module/list/stock-movement-row-card.tsx` (new)
- `apps/mobile/src/features/stock-movement-module/list/index.ts` (new)
- `apps/mobile/src/features/stock-movement-module/__tests__/stock-movement-api.test.ts` (new)
- `apps/mobile/src/features/stock-movement-module/index.ts` (new)
- `apps/mobile/src/features/stock-movement-module/TODO.md` (new)

## Verification

- `EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/vitest run src/features/stock-movement-module` — 2026-12-01 14:10: 12/12 pass (7 api normalisers + 5 display-lib tests).
- `./node_modules/.bin/tsc --noEmit` (from `apps/mobile`) — 2026-12-01 14:10: 0 errors in this module. All 15 errors are in `src/features/purchase-order-module/` (another agent's in-progress work, not this module's scope).
- Final combined run 2026-12-01 12:25: all five inventory modules **54/54 pass**; `tsc --noEmit` 0 errors in this module, 6 errors total in the app (2 in `src/app/**` item routes — missing `orgId`/`onViewItem` props, coordinator's — and 4 in `accounting-module`, another agent's).

## Next Steps

- Run vitest + tsc for this module; fix failures in own code.
- Coordinator: wire `src/app/` routes for the movement list (org-scoped).

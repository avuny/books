# sync.todo.md — contracts (`packages/contracts/src/sync/`)

## Task Overview

Offline-sync Phase 1 contracts: sync protocol types, error codes,
capture patches, pull/status schemas, en/ar locales, registry entry
for `sync` permissions + audit events. Branch `feat/sync-phase1`
(PR #313 into `dev`).

## Pending

- [ ] Run `pnpm --filter @avuny/contracts exec vitest run` (constants + schemas specs) — blocked: no build/test run in the authoring VM
- [ ] Run `pnpm --filter @avuny/contracts build` and commit the regenerated `src/index.ts` / `package.json` exports (the barrel was hand-edited to add the sync export; the build regenerates it)

## In Progress

- (none)

## Completed

- [x] `constants.ts` (entities, capture statuses, 72h expiry, 90-day retention, pull limits) — completed: 2026-11-30 09:00
- [x] `errors.ts` (13 SyncErrorCodes) — completed: 2026-11-30 09:00
- [x] `schemas.ts` (mutation envelope, capture patches, pull/status, capture DTO) — completed: 2026-11-30 09:00
- [x] `locales/en.json`, `locales/ar.json`, `locales/index.ts` (every error code mirrored) — completed: 2026-11-30 09:00
- [x] `index.ts`, `constants.test.ts`, `schemas.test.ts` — completed: 2026-11-30 09:00
- [x] `packages/contracts/src/modules/registry.ts`: `sync` module entry (permissions `push:sync` / `pull:sync` / `read:sync`, events `sync.*`) — completed: 2026-11-30 09:00

## Blocked

- [ ] Verification (tests + contracts build) — Blocked: authoring VM is API-only, no clone/build/test run possible. See `apps/server/src/api/modules/sync/SPEC.md` §8.

## Decisions and Notes

- Reference data (item, party) is read-only offline; mutations for it are rejected with `SYNC_ENTITY_NOT_WRITABLE`.
- The idempotency hash covers entity/entityId/op/patch/baseVersion/schemaVersion/deviceId — a retry that refreshes only `clientTimestamp` is the same operation.
- Capture vs posting: invoice/payment/stock captures are stored server-side, never posted in Phase 1; promotion is Phase 2 (needs offline-draft paths in sales-invoice / customer-payment).
- Payment method values are lowercase (`cash`, `bank`) per `ACCOUNTING_PAYMENT_METHODS`.

## Modified Files

- `packages/contracts/src/sync/{constants,errors,schemas,index}.ts`, `locales/{en,ar}.json`, `locales/index.ts`, `constants.test.ts`, `schemas.test.ts`
- `packages/contracts/src/index.ts` (added sync export — regenerate via build)
- `packages/contracts/src/modules/registry.ts` (added `sync` module)

## Verification

- TypeScript transpile (parse-only, no resolution) via a scratch `typescript` install in `/tmp`: 45 files, 0 syntax errors. JSON files validated.
- No `vitest`, typecheck, lint, or build run — see Blocked.

## Next Steps

1. Run the contracts vitest suite and the contracts build; commit regenerated files.
2. Phase 2: promotion schemas (posted document ids on capture promotion), conflict-resolution schemas.

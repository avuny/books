# sync.todo.md — contracts (`packages/contracts/src/sync/`)

## Task Overview

Offline-sync Phase 3 contracts (hardening): promotion lease +
recover / confirm / health / reconciliation / PowerSync token
schemas, `PROMOTING` capture status, transfer/adjustment capture
fields, 30 error codes with en/ar parity. Branch `feat/sync-phase3`
(PR into `dev`), rebased onto dev head `bacb1b5`. Phase 2 base:
promotion + conflict + presign schemas. Phase 1 base: sync protocol
types, error codes, capture patches, pull/status schemas, en/ar
locales, registry entry for `sync` permissions + audit events.

## Pending

- [ ] Run `pnpm --filter @avuny/contracts exec vitest run` (constants + schemas specs, incl. the Phase 3 locale-parity guard: 30 codes en/ar, and the transfer/adjustment patch tests) — blocked: no build/test run in the authoring VM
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
- [x] Phase 3: `constants.ts` — `PROMOTING` status, `SYNC_PROMOTION_LEASE_SECONDS = 900`, `SYNC_ATTACHMENT_STATUSES`, `SYNC_RECONCILIATION_JOB_KEY`, `SYNC_POWERSYNC_STREAMS`, audit events `ATTACHMENT_CONFIRMED` / `CAPTURE_RECOVERED` / `RECONCILIATION_RUN` — completed: 2026-11-30
- [x] Phase 3: `errors.ts` — 8 new codes (30 total): `SYNC_PROMOTION_IN_FLIGHT`, `SYNC_PROMOTION_STALE_LEASE`, `SYNC_PERIOD_CLOSED`, `SYNC_ATTACHMENT_NOT_FOUND` / `_EXPIRED` / `_MISMATCH` / `_UNVERIFIED`, `SYNC_POWERSYNC_NOT_CONFIGURED` — completed: 2026-11-30
- [x] Phase 3: `schemas.ts` — transfer/adjustment capture fields (`fromLocationId` / `toLocationId`, `direction`), `ConfirmAttachmentRequest/Response`, `SyncAttachmentDto`, `RecoverCaptureResponse`, `ReconciliationFinding` / `ReconciliationRunDto`, `SyncHealthResponse`, `PowerSyncTokenResponse`, `promotionLeaseExpiresAt` on the capture DTO — completed: 2026-11-30
- [x] Phase 3: locales en/ar at 30 errors with exact parity (contracts + server intl), new `msgs` `SYNC_ATTACHMENT_CONFIRMED` / `SYNC_CAPTURE_RECOVERED` / `SYNC_RECONCILIATION_COMPLETED` — completed: 2026-11-30
- [x] Phase 3: registry — 3 new audit events (`attachment_confirmed`, `capture_recovered`, `reconciliation_run`), no new permission keys — completed: 2026-11-30

## Blocked

- [ ] Verification (tests + contracts build) — Blocked: authoring VM is API-only, no clone/build/test run possible. See `apps/server/src/api/modules/sync/SPEC.md` §8.

## Blocked (Phase 3)

- [ ] Credit limit: deliberately NOT built — no `credit_limit` field or rule exists anywhere in the domain (verified 2026-11-30), so promotion cannot invent one. If the business adds a `parties.credit_limit_minor` field + rule, the promotion pre-check plugs in next to the period check (see server SPEC §2b).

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

- TypeScript transpile (parse-only, no resolution) via a scratch `typescript` install in `/tmp`: 67 files (server + contracts + mobile Phase 3 files), 0 syntax errors. JSON files validated (journal 64 entries, snapshots, locales).
- No `vitest`, typecheck, lint, or build run — see Blocked.

## Next Steps

1. Run the contracts vitest suite and the contracts build; commit regenerated files.
2. Launch blockers (see server SPEC §10): live PowerSync deployment, scheduled-job runner wiring, real S3 upload + confirm, migration run on a real DB.

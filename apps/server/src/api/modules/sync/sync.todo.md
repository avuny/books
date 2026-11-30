# sync.todo.md — server (`apps/server/src/api/modules/sync/`)

## Task Overview

Offline-sync Phase 1 server: `POST /sync/mutations`, `GET /sync/pull`,
`GET /sync/status`, sync tables (migration 0056), registry permissions,
server intl error locales. Branch `feat/sync-phase1` (PR #313 into `dev`).

## Pending

- [ ] Run `pnpm --filter @avuny/books-server test` (unit: rules + service + promotion + attachment specs) — blocked: no test run in the authoring VM
- [ ] Run `pnpm --filter @avuny/books-server test:int` (`sync.routes.int.test.ts`, needs the test DB) — blocked: same
- [ ] Run `pnpm typecheck` and `pnpm lint` for the touched packages — blocked: same
- [ ] `pnpm --filter @avuny/books-server intl:generate` after adding `apps/server/src/api/intl/locales/sync/` — regenerates server intl typing
- [ ] `drizzle-kit generate` in `packages/db` and diff migrations `0057_sync_tables.sql` (renumbered) and `0058_sync_promotion.sql` (hand-written in generated style; must contain only these changes), then apply to an empty local DB — **rebase onto current dev first** (branch is 2 behind; the journal carries dev's idx-56 purchase-return entry without the file)
- [ ] `pnpm --filter @avuny/db schema:generate` after adding `packages/db/src/schema/sync/` (regenerates the schema barrel)
- [ ] Seed the registry `sync` module and grant `push:sync` / `pull:sync` / `read:sync` to the roles that should sync (otherwise every push/pull is 403); grant the delegated domain permissions too (`confirm:sales_order`, `create/post:sales_delivery`, `create/post:sales_invoice`, `create/post:customer_payment`) or promotion fails per capture with `ROLE_PERMISSION_DENIED`
- [ ] Mobile: `pnpm db:generate`, typecheck, tests, dev-build smoke test of drain + promote + bootstrap + conflicts + attachment upload; `openapi:generate` then `api:generate`
- [ ] Real S3 upload with a presigned URL from `POST /sync/attachments/presign` (SigV4 signer is unit-tested for determinism only)
- [ ] Extend `sync.routes.int.test.ts` for the promote / bootstrap / conflict / presign routes (only service specs exist for Phase 2 so far)

## In Progress

- (none)

## Completed

- [x] Phase 2: `sync.promotion.ts` (confirm → delivery → invoice, invoice-first payment, single-tx stock), `sync.attachments.ts` (hand-rolled SigV4 presign), service methods promoteCapture / bootstrap / getConflict / resolveConflict / presignAttachment, 5 new hono routes, contracts (errors, constants, schemas, locales en/ar), migration 0058 (`posted_document_id` + `promotion_error_code`), migration renumber 0056 → 0057 — completed: 2026-11-30
- [x] Sales-order `create` tx threading (`opts: { tx }`, `apps/server/src/api/modules/sales-order/sales-order.service.ts`) — completed: 2026-11-30
- [x] Sync ports for delivery / invoice / payment / stock in `deps.ts` — completed: 2026-11-30
- [x] Tests: `__tests__/sync.promotion.spec.ts`, `__tests__/sync.attachments.spec.ts`, rules decimal helpers, contracts schema tests — completed: 2026-11-30 (not run — see Blocked)
- [x] Mobile wiring as `apps/mobile/phase2-sync.patch` (apply on `feat/mobile-scaffold` after the Phase 1 patch; reconciles the duplicate `sync-status-view`) — completed: 2026-11-30
- [x] Docs: `docs/modules/mobile/OFFLINE-SYNC-PLAN.md` §7 + §7c, `IMPLEMENTATION-PLAN.md` Phase 2 — completed: 2026-11-30

- [x] `sync.{rules,errors,error-map,permissions,types,mapper,repository,service}.ts`, `deps.ts`, `index.ts`, `testing.ts` — completed: 2026-11-30 09:00
- [x] `hono-routes/` (post-mutations, pull, get-sync-status) + `SPEC.md` — completed: 2026-11-30 09:00
- [x] `__tests__/sync.rules.spec.ts`, `sync.service.spec.ts`, `sync.routes.int.test.ts` — completed: 2026-11-30 09:00
- [x] `packages/db/src/schema/sync/` (tables, relations, index) + `drizzle/0056_sync_tables.sql` — completed: 2026-11-30 09:00
- [x] `apps/server/src/api/routes.ts` (mount `/sync`) — completed: 2026-11-30 09:00
- [x] `apps/server/src/api/intl/locales/sync/{en,ar}.json` (errors only, copied from contracts locales) — completed: 2026-11-30 09:00
- [x] Mobile wiring as `apps/mobile/phase1-sync.patch` (apply on `feat/mobile-scaffold`, PR #299) — patch verified to apply cleanly — completed: 2026-11-30 09:00
- [x] Docs: `docs/modules/mobile/OFFLINE-SYNC-PLAN.md` §7b, `IMPLEMENTATION-PLAN.md` Phase 1 — completed: 2026-11-30 09:00

## Blocked

- [ ] All verification above — Blocked: authoring VM is API-only (GitHub helper only), no clone/build/test run possible. Full list in `SPEC.md` §8.
- [ ] Phase 2 limits, by design (see SPEC §2b/§7): invoice/payment promotion is a saga, not one transaction (orphan DRAFTs possible, recovered via the notes marker); concurrent promotes of one capture are not locked out; `transfer`/`adjustment` captures cannot promote; credit-limit and fiscal-period-open checks were not found in the domain services and are not enforced by promotion.

## Decisions and Notes

- Capture vs posting: sales-order drafts delegate to the sales-order service (real DRAFT rows); invoice/payment/stock land as `sync_captures` (CAPTURED). Promotion is Phase 2.
- Server version = latest `change_log.version` for the entity (no version column on domain rows was verified).
- Sales-order delegation is NOT atomic with the idempotency claim (domain service takes no tx) — crash window can double-create on retry; Phase 2 must thread the tx through. Documented in SPEC §7.
- Balance-level stock availability at replay is NOT checked in Phase 1 (Phase 2 promotion must check it).
- No RLS verified in this repo; tenant isolation is service-level `org_id` scoping.
- Neon: production has no real transactions (WebSocket pool stands in); local test proxy does not roll back — do not rely on local-test runs for atomicity.
- `sync-status-view.tsx` did not exist on the scaffold branch; it is a new file in the mobile patch.

## Modified Files

- `apps/server/src/api/modules/sync/**` (module + SPEC + tests)
- `apps/server/src/api/routes.ts`, `apps/server/src/api/intl/locales/sync/{en,ar}.json`
- `packages/db/src/schema/sync/**`, `packages/db/src/schema/index.ts`, `packages/db/drizzle/0056_sync_tables.sql`
- `docs/modules/mobile/{OFFLINE-SYNC-PLAN,IMPLEMENTATION-PLAN}.md`, `apps/mobile/phase1-sync.patch`

## Verification

- Patch: `patch -p1 --dry-run` clean against pristine scaffold copies; applied copy diffed identical.
- TypeScript transpile (parse-only) via scratch `typescript` in `/tmp`: 45 files, 0 syntax errors. JSON validated.
- GitHub compare `dev...feat/sync-phase1`: 41 ahead, 0 behind, 41 files (before the 4 follow-up files below); spot-reads of `sync.service.ts` and `0056_sync_tables.sql` match local content.
- No build, typecheck, lint, vitest, migration, or integration-test run — see Blocked.

## Next Steps

1. Work the Pending checklist above, in order (rebase onto dev → generate → typecheck/lint → unit tests → int tests → seed → mobile → real S3 upload).
2. Phase 3: attachment confirm endpoint, promotion row lock, transfer/adjustment capture promotion, credit-limit / period-open verification, PowerSync Sync Streams, reconciliation job, RLS test suite.

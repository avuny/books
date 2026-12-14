# sync.todo.md — server (`apps/server/src/api/modules/sync/`)

## Task Overview

Offline-sync Phase 3 server (hardening): promotion lease + recover, transfer/adjustment promotion, fiscal-period pre-check, attachment confirm, PowerSync streams + token endpoint, reconciliation job + sync health, hash-chained audit log, RLS test suite. Branch `feat/sync-phase3` (PR into `dev`), rebased onto dev head `3f157ac` (2026-12-01) — Phase 1 + 2 + 3 re-applied, migrations renumbered 0065 → 0066, 0066 → 0067, 0067 → 0068 (dev took 0065 `assembly_orders` since the last rebase). Phase 2 base: capture promotion (`POST /sync/captures/:captureId/promote`), `GET /sync/bootstrap`, conflict endpoints, attachment presign, sales-order `create` tx threading, sync ports for delivery / invoice / payment / stock. Phase 1 base: `POST /sync/mutations`, `GET /sync/pull`, `GET /sync/status`, sync tables, registry permissions, server intl error locales.

## Pending

- [ ] Run `pnpm --filter @avuny/books-server test` (unit: rules + service + promotion + attachment + Phase 3 specs: promotion-phase3, isolation, audit-chain, reconciliation) — blocked: no test run in the authoring VM
- [ ] Run `pnpm --filter @avuny/contracts exec vitest run` (constants + schemas specs, incl. Phase 3 locale-parity guard: 30 codes en/ar) — blocked: same
- [ ] `drizzle-kit generate` in `packages/db` and diff migrations `0066_sync_tables.sql`, `0067_sync_promotion.sql`, `0068_sync_phase3.sql` (hand-built in generated style; snapshots hand-merged from dev 0064 — the diff must confirm the chain, esp. the `ix_sync_captures_posted_document` index added to the 0066 snapshot and the widened `ck_sync_captures_status`), then apply 0065–0067 to an empty local DB — blocked: same
- [ ] Wire a daily cron to `runSyncReconciliationJob` per org (the `sync_reconciliation` row is seeded by migration 0068, but no runner loop reads `scheduled_jobs` yet)
- [ ] Real S3 upload + confirm (presign → PUT → confirm with the signed HEAD check), and a PowerSync Cloud deployment with the four streams from `sync.powersync.ts` + `POWERSYNC_PRIVATE_KEY` / `POWERSYNC_ENDPOINT` set (until then the token endpoint correctly 503s)
- [ ] Extend `sync.routes.int.test.ts` for the Phase 3 routes (confirm / recover / health / reconciliation / powersync) — only service specs exist for Phase 3 so far
- [ ] Run `pnpm --filter @avuny/books-server test` (unit: rules + service + promotion + attachment specs) — blocked: no test run in the authoring VM
- [ ] Run `pnpm --filter @avuny/books-server test:int` (`sync.routes.int.test.ts`, needs the test DB) — blocked: same
- [ ] Run `pnpm typecheck` and `pnpm lint` for the touched packages — blocked: same
- [ ] `pnpm --filter @avuny/books-server intl:generate` after adding `apps/server/src/api/intl/locales/sync/` — regenerates server intl typing
- [ ] `drizzle-kit generate` in `packages/db` and diff migrations `0057_sync_tables.sql` (renumbered) and `0058_sync_promotion.sql` (hand-written in generated style; must contain only these changes), then apply to an empty local DB — **rebase onto current dev first** (branch is 4 behind at PR creation; the journal carries dev's idx-56 purchase-return entry without the file)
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

## Completed (Phase 3)

- [x] Promotion lease + recover (`claimPromotion`, `POST /sync/captures/:captureId/recover`, `SYNC_PROMOTION_IN_FLIGHT` / `SYNC_PROMOTION_STALE_LEASE`) — completed: 2026-11-30
- [x] Transfer / adjustment promotion (`resolveStockLines`, capture schema `fromLocationId` / `toLocationId` / `direction`) — completed: 2026-11-30
- [x] Fiscal-period pre-check (`PeriodPort` via accounting `listPeriods`, `SYNC_PERIOD_CLOSED`); duplicate-number retry and double-entry balance verified in the domain; credit limit deliberately NOT built (no domain rule exists — see SPEC §2b) — completed: 2026-11-30
- [x] Attachment confirm (`POST /sync/attachments/:key/confirm`, signed HEAD verification, `sync_attachments` rows persisted at presign) — completed: 2026-11-30
- [x] PowerSync Sync Streams + token endpoint (`sync.powersync.ts`, `GET /sync/powersync/token`, `POWERSYNC_PRIVATE_KEY` / `POWERSYNC_ENDPOINT` in config) — streams defined, NOT a live deployment — completed: 2026-11-30
- [x] PowerSync readiness, server side (Option A, Cloud first): Edition 3 streams (`auth.parameter('org_id')`, canonical `sync-config.yaml` rendered by `renderSyncConfigYaml()`, drift test), RS256/JWKS tokens (WebCrypto, `kid`, shared audience `avuny-powersync`, `iss: avuny-books`, 900s TTL; HS256 dev-only behind `POWERSYNC_SIGNING_MODE=hs256` + `ALLOW_DEV_POWERSYNC_AUTH=true`, refused in production at startup), config vars + validation, `docs/ops/powersync-key-rotation.md`, explicit org-membership check at token mint (`MembershipPort`, wired to role `findMembership`) + revoked-session 401 / non-member 403 route tests + no-signing-secret-in-mobile test. Verified locally: 105 sync unit tests pass, server `tsc --noEmit` clean. NOT verified: `sync-config.yaml` against a live PowerSync instance (none exists — Phase 5 prerequisite); route integration tests written but not run locally (no Docker in this VM — they run in CI) — completed: 2026-12-01
- [x] Reconciliation job + sync health (`runReconciliation`, `runSyncReconciliationJob`, `GET /sync/health`, `POST /sync/reconciliation/run`, migration 0068 `sync_reconciliation_runs` + `scheduled_jobs` seed) — completed: 2026-11-30
- [x] Hash-chained audit log (`sync_audit_chain`, `sync.audit-chain.ts`, verify detects tampering/gaps) — completed: 2026-11-30
- [x] RLS test suite (`sync.isolation.spec.ts` — service-level isolation proven; RLS itself NOT enabled, opt-in SQL only in `packages/db/drizzle/rls/sync_rls.sql`) — completed: 2026-11-30
- [x] Rebased onto dev head `3f157ac` + migration renumber 0065 → 0066, 0066 → 0067, Phase 3 0067 → 0068 (dev took 0065 `assembly_orders` since the last rebase); journal 69 entries; snapshots hand-merged from dev 0065 — completed: 2026-12-01
- [x] Mobile wiring as `apps/mobile/phase3-sync.patch` (durable attachment queue + confirm, promotion status, conflict UI, bootstrap, PowerSync stub) — completed: 2026-11-30

## Blocked

- [ ] All verification above — Blocked: authoring VM is API-only (GitHub helper only), no clone/build/test run possible. Full list in `SPEC.md` §8.
- [ ] Phase 2 limits, by design (see SPEC §2b/§7): invoice/payment promotion is a saga, not one transaction (orphan DRAFTs possible, recovered via the notes marker); concurrent promotes of one capture are not locked out; `transfer`/`adjustment` captures cannot promote; credit-limit and fiscal-period-open checks were not found in the domain services and are not enforced by promotion.
- [ ] Phase 3 limits, by design (see SPEC §10): the saga is still multi-transaction (the lease prevents double-promotion, it does not make promotion atomic); no live PowerSync deployment; no scheduled-job runner loop; no real S3 confirm run; no credit-limit rule (deliberate — the domain has none); background sync not built.

## Decisions and Notes

- Capture vs posting: sales-order drafts delegate to the sales-order service (real DRAFT rows); invoice/payment/stock land as `sync_captures` (CAPTURED). Promotion is Phase 2.
- Server version = latest `change_log.version` for the entity (no version column on domain rows was verified).
- Sales-order delegation is atomic with the idempotency claim as of Phase 2: `create` threads `opts.tx` through (helpers already accepted one), so delegation commits in the same transaction as the claim + `change_log`. The Phase 1 crash window is closed; invoice/payment promotion remains a saga (see Blocked).
- Balance-level stock availability at replay is checked in Phase 2 promotion via the stock engine's locked-balance check (`stockMovementService.post`, single-tx for stock captures).
- No RLS verified in this repo; tenant isolation is service-level `org_id` scoping.
- Neon: production has no real transactions (WebSocket pool stands in); local test proxy does not roll back — do not rely on local-test runs for atomicity.
- `sync-status-view.tsx` DID exist on the scaffold branch (`src/lib/sync/sync-status-view.tsx`); Phase 1 added a second copy at `features/sync/sync-status-view.tsx`. Phase 2 makes the lib copy canonical and the features copy a re-export shim.

## Modified Files

- `apps/server/src/api/modules/sync/**` (module + SPEC + tests)
- `apps/server/src/api/modules/sales-order/sales-order.service.ts` (tx threading in `create`)
- `apps/server/src/api/routes.ts`, `apps/server/src/api/intl/locales/sync/{en,ar}.json`
- `packages/db/src/schema/sync/**`, `packages/db/src/schema/index.ts`, `packages/db/drizzle/0066_sync_tables.sql`, `packages/db/drizzle/0067_sync_promotion.sql`, `packages/db/drizzle/0068_sync_phase3.sql`, `packages/db/drizzle/meta/{0065,0066,0067}_snapshot.json`, `packages/db/drizzle/meta/_journal.json`
- `packages/contracts/src/sync/**`, `packages/contracts/src/modules/registry.ts`
- `docs/modules/mobile/{OFFLINE-SYNC-PLAN,IMPLEMENTATION-PLAN}.md`, `apps/mobile/phase1-sync.patch`, `apps/mobile/phase2-sync.patch`

## Verification

- Phase 2 patch: `patch -p1 --dry-run` clean against pristine scaffold copies (scaffold → Phase 1 patch → Phase 2 patch); applied tree diffed identical to the intended tree.
- TypeScript transpile (parse-only) via scratch `typescript` in `/tmp`: 55 files, 0 syntax errors. JSON validated; contracts + server sync locales: 22 error codes, en/ar parity exact.
- GitHub compare `dev...feat/sync-phase2`: diverged, 90 ahead, 4 behind, 60 files (Phase 1 v2 base + Phase 2); `get-file` read-back of `0058_sync_promotion.sql`, `sync.promotion.ts`, `phase2-sync.patch`, journal (59 entries, idx 58 = `0058_sync_promotion`); `0056_sync_tables.sql` returns 404 (deleted).
- PR #325 created: https://github.com/avuny/books/pull/325 (head ec468191).
- No build, typecheck, lint, vitest, migration, or integration-test run — see Blocked.

## Next Steps

1. Work the Pending checklist above, in order (rebase onto dev → generate → typecheck/lint → unit tests → int tests → seed → mobile → real S3 upload).
2. Phase 3: attachment confirm endpoint, promotion row lock, transfer/adjustment capture promotion, credit-limit / period-open verification, PowerSync Sync Streams, reconciliation job, RLS test suite.

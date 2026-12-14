# TODO — @avuny/sync extraction

Pure extraction of the mobile sync engine into `packages/sync`
(`@avuny/sync`). No behaviour change, no startup wiring, no quota
code, no attachments rework, no permission/costing code.

## Done

- [x] 2026-12-03 00:35 — Inventory re-verified against fresh dev `f979235`
      (`apps/mobile/src/lib/sync/` + `src/api/sync.ts` + `lib/db/outbox.ts`).
- [x] 2026-12-03 00:40 — Package scaffold: `package.json`, `tsconfig.json`,
      `tsconfig.build.json`, `eslint.config.js`, `README.md` (package
      conventions from `packages/utils` / `packages/contracts`).
- [x] 2026-12-03 00:45 — Core moved verbatim: `types`, `pos`, `schema`
      (all sync-domain tables), `outbox`, `checkpoint`, `mutations`,
      `promotion`, `conflicts`, `attachments`, `engine`, `signout`.
- [x] 2026-12-03 00:50 — Host contract (`host.ts`): `SyncHost`,
      `configureSync`/`getSyncHost`, `getDb`/`getSyncApi`/`newId`,
      `PowerSyncPort`; `SyncDb` as `BaseSQLiteDatabase<'sync',
      SyncRunResult, Schema>` (structural mirror of expo-sqlite's
      `SQLiteRunResult`, so no expo import is needed).
- [x] 2026-12-03 00:50 — API surface (`api.ts`): `createSyncApi(http)`
      + `SyncApiError`; the app's `ApiError` is mapped onto it in
      `apps/mobile/src/api/sync.ts`.
- [x] 2026-12-03 00:55 — Tests moved to `packages/sync/src/__tests__/`
      (fake-tx, checkpoint-apply, engine, sync-contract) + new
      `import-boundary.test.ts` (no expo-*/react-native/@powersync/*/
      apps/mobile/driver imports).
- [x] 2026-12-03 01:00 — App adapter layer: `lib/sync/host.ts`
      (configureSync at module load), `api/sync.ts` thin adapter,
      `lib/sync/*.ts` + `lib/db/outbox.ts` + `lib/db/schema.ts`
      re-exports, `powersync.ts` `powerSyncPort`, `sync-status-view.tsx`
      import fix, `apps/mobile/package.json` dep. App copies of the
      moved tests deleted (they live in the package now).
- [x] 2026-12-03 01:00 — Verification: package tsc clean, package build
      clean, package vitest 36/36, package eslint clean; mobile tsc
      clean, mobile vitest 45/45, contracts vitest 697/697,
      `drizzle-kit generate` no-op, Expo export clean (iOS + Android).
      CI: `pnpm --filter @avuny/sync test` added to the unit-tests job
      (`.github/workflows/tests.yml`).

## Todo

- [ ] PR `feat/avuny-sync-package` → dev (branch off current dev
      `3a08c5b`); dispatch workflows manually (API pushes do not
      auto-trigger PR runs); wait for the 5 required checks.
      No merge — Avuny-Bot-001 reviews and merges on green CI.

## Deliberately NOT in this PR

- Startup wiring (`initSyncEngines` / drain / promote calls from app
  startup) — next step, on top of this package.
- POS `consumeDocumentQuota` follow-up — separate small PR after this
  extraction.
- Attachments rework — the #479 question (DB-backed decision vs the
  S3 presign path) is still unanswered.
- SQLCipher key rotation — needs a user decision.

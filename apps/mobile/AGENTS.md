# AGENTS.md

Repository guide for AI agents working on the mobile app.

## What this app is

Avuny Books mobile is the main mobile app for the project. Expo SDK 54,
React Native 0.81, React 19.1, TypeScript, Expo Router 6. It mirrors
`apps/web` in structure and shares as much code as possible with it.

Scaffold only. Untested. Do not treat any file here as shipped until
its feature is implemented, typechecked and tested.

## Monorepo architecture

- Package manager: `pnpm` (workspaces). This app is `@avuny/books-mobile`.
- Task runner: `turbo`. Root `pnpm-workspace.yaml` covers `apps/*` and
  `packages/*`.
- Server: Hono + `@hono/zod-openapi` (`apps/server`), Cloudflare Workers or Node.
- Web: React 19 SPA (`apps/web`), TanStack Router and Query, Tailwind 4.
- Mobile: Expo Router file routes (`src/app`), React Native primitives.
- Database: Drizzle ORM with PostgreSQL (`packages/db`), server only.
- Offline store: Drizzle ORM over SQLite on the phone — expo-sqlite
  for the fallback path, op-sqlite under PowerSync for the synced
  path. Never pure SQLite raw SQL. See `src/lib/db/`.
- API contracts: Zod schemas (`packages/contracts`), single source of truth.

## Directory map

| Path | What lives there |
| --- | --- |
| `src/app/` | Expo Router file routes. Mirrors `apps/web/src/routes/`. `(auth)/`, `(tabs)/`, `organization/[orgId]/`. |
| `src/features/<name>-module/` | One feature per domain. Mirrors web features, e.g. `item-module`, `sales-order-module`, `dashboard-module`, `auth-module`. Each has `types.ts`, `<name>-api.ts`, `forms/`, `list/`, `details/`, `index.ts`. |
| `src/api/` | Online API client and sync surface. `client.ts` is the online path only. `sync.ts` calls the new sync APIs in `docs/modules/mobile/OFFLINE-SYNC-PLAN.md`. |
| `src/lib/db/` | Drizzle ORM client, offline schema, durable outbox, drizzle-kit migrations. |
| `src/lib/sync/` | PowerSync setup, mutation drain, checkpoint pull, conflict types, sync status view. |
| `src/lib/auth/` | Session and SecureStore. Tokens live in SecureStore, never in SQLite. |
| `src/providers/` | App providers. Mirrors `apps/web/src/providers/index.tsx`. |
| `src/i18n/` | i18n setup. Locales live in `@avuny/contracts`, never here. |
| `src/theme/` | Semantic tokens. No hard-coded colours. |

## Shared code

Shared verbatim:

- `@avuny/contracts` — Zod schemas, types, error codes, locales in
  `en.json` / `ar.json` per module. Runtime-agnostic.
- `@avuny/zod` — central Zod instance. Always import `z` from here,
  never directly from `zod`.
- `@avuny/i18n` — locale types, default locale, RTL detection.
- `@avuny/utils` — pure utilities and the `Result<T, E>` pattern
  (`ok`, `fail`).

Adapted, never copied blindly:

- UI: `packages/ui` is web shadcn. Mobile uses React Native
  primitives with semantic tokens and Uniwind (Tailwind v4,
  CSS-first, `className`). Do not import `@workspace/ui` into
  mobile, and do not use NativeWind — Uniwind replaced it on
  2026-11-30. See `global.css` and `src/theme/tokens.ts`.
- Router: TanStack Router (web) becomes Expo Router (mobile).
  File routes are thin wrappers around features, same as web.
- Forms: same contracts schemas, same react-hook-form. Forms never
  call the API directly — they write locally and enqueue an outbox entry.
- Queries: same TanStack Query keys and shapes as web, for the online path.

Mobile-only:

- Drizzle ORM over SQLite, PowerSync, SecureStore, NetInfo, background sync, camera /
  file attachments for receipts.

## Core engineering rules

1. Contracts first. Define request bodies, query params and response
   contracts in `packages/contracts/<module>`. Infer types with
   `z.infer<typeof ...>`. Never duplicate schema shapes in mobile.
   When a route or contract changes, regenerate the client.
2. Strict package boundaries. Never import `@avuny/db` into mobile.
   Never import `zod` directly. `packages/contracts` and
   `packages/utils` stay runtime-agnostic.
3. Domain error and Result handling. Services return `Result<T, E>`
   from `@avuny/utils`. Mobile maps errors the same way web does,
   and shows the server reason — never a silent revert.
4. Web feature rules apply to mobile features. Views are pure and get
   already-translated `copy`. Only containers call `useTranslation`,
   API hooks or navigation. Features never navigate — they call
   callbacks and the route decides. Route files are thin.
5. No hard-coded user-facing strings. Text lives in
   `@avuny/contracts/<module>/locales/{en,ar}.json`. Containers read
   keys via `t()` and pass a `copy` object down into forms.
6. RTL-safe and semantic tokens. Use start/end utilities, never
   left/right. Support light and dark modes.
7. One endpoint, one file on the server. Mobile does not change that
   rule — it consumes the same endpoints, plus the sync surface.
8. Execution tracking. When doing multi-step work, maintain a
   `TODO.md` in the working package, grouped by module into Todo,
   InProgress and Done with dates and timestamps. Finish one module
   completely before moving to the next.
9. Offline-first is not optional for new features. Every new feature
   must say in its SPEC: what works offline, what is read-only
   offline, what is queued, and what the server rejects on replay.
   See `docs/modules/mobile/OFFLINE-SYNC-PLAN.md`.

## Offline and sync — the non-negotiables

- Local SQLite is the UI source of truth. The network is a
  background reconciler. The server is the only authority that can
  create money or stock effects.
- Client-generated UUIDv7 ids for everything created offline.
  No server-generated ids for offline records.
- Outbox entry and local change in one local transaction. An entry
  leaves the outbox only on server acknowledgement, never on send.
- Money and stock are append-only operations (`+3` / `-1`, journal
  entries). Never send "new balance = 42" or "new stock = 7" from a phone.
- Server recomputes totals, tax and balances, and re-validates at
  replay time. Posted records are immutable — corrections are
  reversing entries only.
- Push before pull. Checkpoint advances only after a pull is durably
  applied. Never advance it while the upload queue is non-empty.
- Every sync query is tenant-scoped from the JWT. RLS on every table.
- PowerSync is for read sync. Writes go through
  `POST /sync/mutations` with an idempotency key. Do not start on
  Realm, WatermelonDB, Firestore, Electric-alone, TanStack DB alone
  or Couchbase Lite as the primary sync engine — see the plan.
- Never clear local data on a 401. Warn before sign-out deletes a
  database that still has pending writes.

## Essential commands

Run from the repository root with `pnpm`, or from `apps/mobile`:

```bash
pnpm install
pnpm --filter @avuny/books-mobile dev        # Expo dev client
pnpm --filter @avuny/books-mobile android    # run on Android
pnpm --filter @avuny/books-mobile ios        # run on iOS
pnpm --filter @avuny/books-mobile typecheck  # tsc --noEmit
pnpm --filter @avuny/books-mobile lint       # eslint
pnpm --filter @avuny/books-mobile test       # vitest
# No API-client generator yet: src/api/client.ts is hand-written until Phase 1
# (docs/modules/mobile/IMPLEMENTATION-PLAN.md). scripts/generate-openapi-client.ts throws on purpose.
```

Expo Go does not support the native PowerSync / SQLite adapters.
Use a dev build. `@powersync/adapter-sql-js` is Expo Go only, alpha.

## Specs, plans, tests and tracking

- Mobile spec: `docs/modules/mobile/SPEC.md`.
- Offline sync plan: `docs/modules/mobile/OFFLINE-SYNC-PLAN.md`.
- Implementation plan: `docs/modules/mobile/IMPLEMENTATION-PLAN.md`.
- Index: `docs/README.md`. Module status: `docs/features/REGISTRY.md`.
- Each module lives in `docs/modules/<name>/` with `SPEC.md`,
  `IMPLEMENTATION-PLAN.md`, `PROGRESS.md`, `TEST-PLAN.md`.
- Tests: `docs/TESTING.md` and `docs/TESTING-PLAN.md` section 4 is
  the definition of done for every module.

## Definition of done (every PR)

- [ ] Contracts: schemas, codes, `index.ts` export, `en.json` and
  `ar.json` updated (same keys).
- [ ] API: one route file per endpoint, registered in
  `hono-routes/index.ts`; permission check and plan limits in the service.
- [ ] Client regenerated; mobile hooks compile.
- [ ] Mobile: views are pure; containers build `copy`; list, forms
  and details export through folder `index.ts` barrels.
- [ ] Route files created under the right path; the Expo Router path
  matches the file location.
- [ ] Tests for pure logic and normalisers.
- [ ] Offline behaviour documented and tested: 100 edits offline,
  two phones, kill mid-sync, cross-tenant, clock drift, sign-out
  with a pending outbox.
- [ ] Typecheck, lint, tests pass. Checked in LTR and RTL (Arabic).

## When unsure

Prefer the pattern in `.agents/skills/` and the web feature that
already exists over inventing a new one. If a template does not
cover your case, extend it minimally and keep the same layering.
Do not introduce new libraries, new folder layouts or route-level
permission middleware without being asked.

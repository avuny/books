# Avuny Books — Mobile

Main mobile app for Avuny Books. Expo SDK 54, React Native 0.81, React 19.1, TypeScript, Expo Router 6.

Scaffold only. Untested — no build, install or test has been run on this scaffold yet. Do not ship it as-is.

## What it is

The mobile counterpart to `apps/web`. Same contracts, same API, same
i18n — different rendering: Expo Router instead of TanStack Router,
React Native primitives instead of the web shadcn UI, Drizzle ORM over
SQLite on the device instead of a browser cache.

Offline-first by design: the phone reads and writes local SQLite,
writes go in a durable outbox, and the server settles them when the
phone is online. See `docs/modules/mobile/OFFLINE-SYNC-PLAN.md`.

## Requirements

- Node >= 20.19, pnpm 11.25 (repo root)
- A dev build — Expo Go does not support the native PowerSync /
  SQLite adapters. `pnpm dev` starts the dev client.
- `EXPO_PUBLIC_API_URL` set to the API base URL (see `.env.example`).
  `EXPO_PUBLIC_POWERSYNC_URL` empty means fallback sync only
  (expo-sqlite + hand-written outbox).

## Getting started

```bash
pnpm install
pnpm --filter @avuny/books-mobile dev
```

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start Expo dev client |
| `pnpm android` / `pnpm ios` | Run on a device / simulator |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | ESLint |
| `pnpm test` | Vitest |
| `pnpm openapi:generate` | Regenerate the API client from the server OpenAPI spec |

## Structure

- `src/app/` — Expo Router file routes, mirroring `apps/web/src/routes/`
- `src/features/<name>-module/` — one feature per domain, mirroring web features
- `src/api/` — online API client + sync surface (scaffold only until the server lands it)
- `src/lib/db/` — Drizzle ORM over expo-sqlite / op-sqlite + outbox
- `src/lib/sync/` — PowerSync (read sync) + idempotent mutation drain
- `src/lib/auth/` — session, SecureStore
- `src/providers/`, `src/i18n/`, `src/theme/` — shared providers, locales, tokens

## Shared code

Shared verbatim: `@avuny/contracts` (Zod schemas, types, locales),
`@avuny/zod`, `@avuny/i18n`, `@avuny/utils` (`Result`).

Adapted: UI (`packages/ui` is web shadcn — mobile uses React Native
primitives + semantic tokens, Uniwind is the styling route (Tailwind v4, CSS-first),
router (TanStack Router -> Expo Router), forms (same schemas, same
react-hook-form).

Mobile-only: Drizzle ORM over SQLite / PowerSync, SecureStore, NetInfo, background sync.

## Status

- Scaffold: routes, four example features, API client shape, outbox,
  PowerSync setup, checkpoint and conflict types.
- Not done: real screens, generated API client, PowerSync Sync Streams,
  server sync APIs, SQLCipher wiring, EAS builds, tests.
- See `docs/modules/mobile/SPEC.md` and `IMPLEMENTATION-PLAN.md`.

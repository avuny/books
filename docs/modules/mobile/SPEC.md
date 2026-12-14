# Mobile App — SPEC

Status: scaffold only, untested. Branch: `dev` is the recent branch.
Server head for this spec: `dev` at 2026-11-30, head `7251ac7`.
Canonical source of truth for business behaviour is
`packages/contracts/src/<module>/SPEC.md` and the server SPEC in
`apps/server/src/api/modules/<module>/SPEC.md`. This document does
not redefine them; it says how mobile implements them.

## 1. Module overview

Avuny Books mobile is the main mobile app for the project. Expo
SDK 54, React Native 0.81, React 19.1, TypeScript, Expo Router 6.
It is the mobile counterpart to `apps/web` (`@avuny/books-web`):
same contracts, same Hono API, same i18n — different rendering.

Purpose: let warehouse and field staff work offline — look up items,
record sales and stock movements, take payments — and sync when
online, without ever double-posting money or stock.

Main features, in scope for the scaffold:
- Auth: sign-in, sign-up, forgot-password (mirrors
  `apps/web/src/routes/auth/`)
- Organisation home / dashboard (server module on dev:
  `apps/server/src/api/modules/dashboard`)
- Items: list, details, create (mirrors
  `apps/web/src/features/item-module/`)
- Sales orders: list, create as draft (mirrors
  `apps/web/src/features/sales-order-module/`)
- Settings, including sync status ("last synced …", pending / failed)

Out of scope for the scaffold: the remaining 20+ web features,
real screens beyond the four examples, generated API client,
PowerSync Sync Streams, server sync APIs, SQLCipher wiring, EAS builds.

## 2. Frontend requirements

### Screens

| Screen | Route | Source in web |
| --- | --- | --- |
| Sign-in | `(auth)/sign-in` | `apps/web/src/routes/auth/sign-in.tsx` |
| Sign-up | `(auth)/sign-up` | `apps/web/src/routes/auth/sign-up.tsx` |
| Forgot-password | `(auth)/forgot-password` | `apps/web/src/routes/auth/forgot-password.tsx` |
| Dashboard (tabs) | `(tabs)/` | `apps/web/src/routes/organization/$orgId/index.tsx` |
| Items | `(tabs)/items` | `apps/web/src/routes/organization/$orgId/items/index.tsx` |
| Item details | `organization/[orgId]/items/[itemId]` | `apps/web/src/routes/organization/$orgId/items/$itemId.tsx` |
| Sales orders | `(tabs)/sales-orders`, `organization/[orgId]/sales-orders/` | `apps/web/src/routes/organization/$orgId/sales-orders/index.tsx` |
| Settings | `(tabs)/settings` | `apps/web/src/routes/organization/$orgId/settings/index.tsx` |

Web has 23 route dirs under `organization/$orgId` (customers,
vendors, warehouses, purchase-orders, sales-invoices, stock-movements,
data, settings, and more). Mobile starts with the four above and
adds the rest one module at a time, in the same order as web.

### Tables, lists, forms

- Lists are `FlatList`, not tables. The web `item-mobile-card.tsx`
  is the row pattern to copy.
- Forms are three layers, as in `docs/FORMS.md`: form
  (`<name>-form.tsx`) → container (`<name>.tsx`) → route
  (`src/app/**`). Use `@workspace/ui/blocks/form` primitives on web;
  on mobile use React Native primitives with the same contracts schema.
- Create and update forms, dialogs and confirmation dialogs follow
  the web feature. Form fields, defaults, required status, validation
  and conditional visibility come from the contracts schema — never
  redefined in mobile.
- Loading, empty, success, error, validation and permission-denied
  states are required for every screen. A permission-denied screen
  is cosmetic only — the server enforces permissions.
- Responsive behaviour is mobile-first by definition. Localisation
  is en/ar with RTL, same as web. No hard-coded strings.

### Offline behaviour per screen

| Screen | Offline |
| --- | --- |
| Dashboard | Read-only, labelled with its sync time |
| Items list / details | Read, create draft |
| Sales orders | Create / edit draft, post only via sync |
| Auth | Sign-in requires online (first sign-in); session persists offline |
| Settings / sync status | Always available, shows pending / failed counts |

Every record shows its sync state: pending / synced / failed, with
a reason for failed. Never show half-missing data — only expose a
record offline if it is fully available.

## 3. Business rules

Business rules live in contracts and the server SPEC. Mobile
enforces none of them alone:

- Validation and domain constraints come from Zod schemas in
  `packages/contracts`.
- Lifecycle statuses and permitted transitions are server rules.
  `Delivered / Paid / Posted / Period-closed` reject later edits.
- Money and stock are append-only operations. Never overwrite a
  balance or count from a phone.
- Posted records are immutable. Corrections are reversing entries.
- Prices, tax and totals are recomputed on the server at replay
  time, never trusted from the phone.

## 4. API contract

Mobile consumes the same Hono REST API as web, plus the sync
surface in `docs/modules/mobile/OFFLINE-SYNC-PLAN.md`.

| Operation | Endpoint | Purpose |
| --- | --- | --- |
| List items | `GET /organizations/{orgId}/items` | Items list (online path) |
| Get item | `GET /organizations/{orgId}/items/{itemId}` | Item details |
| Post mutations | `POST /sync/mutations` | Write path — idempotent outbox drain |
| Delta pull | `GET /sync/pull?checkpoint=&limit=500` | Delta sync |
| Bootstrap | `GET /sync/bootstrap?tenantId=` | Full sync for a new device / expired cursor |
| Sync status | `GET /sync/status` | Per-device sync state |
| Resolve conflict | `POST /sync/conflicts/:mutationId/resolve` | Human resolution for 409s |
| Presign attachment | `POST /sync/attachments/presign` | Photos / PDFs / receipts |

Operation IDs are camelCase and unique, as in web — they become
hook names. The Orval-generated client in web lives in
`apps/web/src/api` and is not committed (only `.gitkeep` is there);
mobile regenerates its own client from the same OpenAPI document
into `apps/mobile/src/api/generated` in Phase 1.

Permissions are in `packages/contracts/src/modules/registry.ts`
and the server permission map. UI hiding is cosmetic; the server
enforces permissions. A phone's cached role is a UI hint only.

## 5. Screen-to-API mapping

| Screen | Operation | API endpoint |
| --- | --- | --- |
| Items listing | ITEM-LIST | `GET /organizations/{orgId}/items` (online) / SQLite (offline) |
| Item details | ITEM-GET | `GET /organizations/{orgId}/items/{itemId}` / SQLite |
| Create item | ITEM-CREATE | Local write + outbox → `POST /sync/mutations` |
| Sales orders | SALES-ORDER-LIST | `GET /organizations/{orgId}/sales-orders` / SQLite |
| Dashboard | DASHBOARD-GET | Server dashboard widgets (permission-filtered) |

## 6. Cross-module dependencies

- `packages/contracts` — schemas, types, locales. Every feature.
- `packages/i18n`, `packages/zod`, `packages/utils` — shared.
- `apps/server` — API, dashboard, data-exchange, lead, billing
  (all on `dev`), and the new sync surface (not yet built).
- `packages/ui` — web only. Do not import it into mobile.
- `packages/db` — server only. Do not import it into mobile.

## 7. Acceptance criteria

- Contracts, server and mobile agree on every endpoint, schema
  and error code used by a screen.
- Every screen works offline as stated in section 2, or says so.
- Every record shows pending / synced / failed.
- Typecheck, lint and tests pass, in LTR and RTL.
- The test matrix in `OFFLINE-SYNC-PLAN.md` section 9 passes
  before launch.

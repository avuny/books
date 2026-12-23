# Local stack from an empty database

Running the app itself - not the test suite - against a local database, in the order the steps must run, and what each skipped step looks like from the outside.

**What this document is built on.** Everything here uses entry points that exist in this repository: `apps/server/docker-compose.test.yml` for the database, and the `pnpm` scripts in `packages/db` and `apps/server` for migrations and seeds. An earlier draft of this document (written by the QA lane) was built on a PGlite shim, `packages/db/scripts/local-pglite-http.mjs`; that file has never existed in this repository's history or on any branch, and neither has `apps/server/seed-org.ts`, so both are gone from the steps below and the parts of the original advice worth keeping are at the end. The symptom each skipped step produces is the QA lane's, kept because it is the part that costs an hour.

## 1. The database

```bash
docker compose -f apps/server/docker-compose.test.yml up -d --wait
docker compose -f apps/server/docker-compose.test.yml exec postgres createdb -U postgres avuny_local
```

That brings up three containers: Postgres 17 on `127.0.0.1:5432` with the database `avuny_test`, the community Neon HTTP proxy on `127.0.0.1:4444` in front of it, and a WebSocket proxy on `127.0.0.1:5433` used only when `LOCAL_NEON_WS_PORT` is set. The app talks Neon HTTP, so point it at the proxy:

```bash
export DATABASE_URL=postgres://postgres:postgres@db.localtest.me:4444/avuny_local
```

**Use your own database name, not `avuny_test`.** The integration harness drops and recreates the `public` schema of whatever database `TEST_DATABASE_URL` names on every run; an app running in `avuny_test` loses its data the next time someone runs `pnpm test:int`. `db.localtest.me` resolves to 127.0.0.1, which is why the host counts as local and `serve-local` in `database-url` mode accepts it.

**Skipped or wrong:** nothing starts. The API still answers `/api/health` because that route does not touch the database, then every real request fails with `fetch failed` and `NeonDbError`.

## 2. Migrate

```bash
pnpm --filter @avuny/db db:migrate
```

Applies the whole journal in `packages/db/drizzle`, in order. It reads `DATABASE_URL` from the environment and refuses to start without it (`packages/db/drizzle.config.ts`). If it complains about `dist/schema`, run `pnpm --filter @avuny/db build` first: the config points the schema at `./dist/schema/index.js`, and only `db:generate` builds it for you.

**Skipped:** every query fails on a missing relation, which reads like a broken app rather than an unmigrated database.

## 3. Reference seed

```bash
pnpm --filter @avuny/books-server seed
```

This is `apps/server/src/api/seed.ts`: built-in roles, the plan rows and their entitlement snapshots, the permission and module catalog, the sidebar, units and unit conversions, accounting defaults and inventory-adjustment reasons. With `NODE_ENV=development` it also runs the dev-only CRM/HR overrides (`seedDevCrmHr`), granting those modules on every organisation and recomputing its snapshot.

**Skipped:** permission and role lookups come back empty, so the first authenticated request that needs a permission fails rather than the setup step.

## 4. Geo seed (currencies, countries, timezones)

```bash
pnpm --filter @avuny/db seed:geo
```

**Skipped, and this is the one that costs the most time:** creating or updating an organisation answers **422 `ORGANIZATION_REFERENCE_MISSING`**, and the message names the field that has no reference row - `defaultCurrency`, `countryCode`, `timezone` or `stateId` (`referenceMissingField` in `apps/server/src/api/modules/organization/organization.service.ts`, the guard #1468 added). The response itself tells you what to seed: run this seed and retry.

The API log is the fallback, not the first place to look. If a response is still a bare 500, or something else fails the same way, the foreign-key detail is there:

```
insert or update on table "organizations" violates foreign key constraint
"organizations_default_currency_currencies_code_fk"
```

An organisation needs a currency row to point at, and without this seed the `currencies` table is empty.

## 5. A user and an organisation

Either use the app's own sign-up flow, or create them through the same test factories the integration suites use, which needs no email delivery:

```ts
// apps/server/scripts/qa-seed-minimal.ts (scratch, not product code)
import { app } from "../src/index.js"
import { createUserWithOrganization } from "../src/api/test-support/factories.js"

const { owner, org } = await createUserWithOrganization(app as never)
console.log(JSON.stringify({ identifier: owner.identifier, password: owner.password, orgId: org.id }))
```

```bash
cd apps/server
npx tsx scripts/qa-seed-minimal.ts
```

**Skipped:** there is nothing to sign in as, so every authenticated screen is unreachable.

## 6. A plan and its entitlement snapshot

**There is no committed script for this step.** Creating an organisation recomputes its snapshot (`recomputeEntitlements`, cause `organization_created`), and a new organisation gets the plan marked `isDefaultForNewOrgs`, so a snapshot exists from step 5 - it is the default plan's modules, not a paid plan's. What exists to move an organisation onto a paid plan:

- **Through the app's billing flow**, which is the supported route: `GET /billing/plans`, then `POST /billing/organizations/{orgId}/checkout` (gateway) or `POST /billing/organizations/{orgId}/transfer-checkout` (bank transfer) - `apps/server/src/api/modules/billing/hono-routes/index.ts`. Both need an authenticated owner.
- **The dev-only CRM/HR overrides** in `seedDevCrmHr`, which run as part of step 3 when `NODE_ENV=development` and recompute every organisation's snapshot afterwards. That is the only committed bulk path that changes what an organisation sees.

If what you need is a Max subscription on an arbitrary local organisation, there is no committed command for it today: the plan change goes through billing and the snapshot follows it. Saying that plainly is better than pointing at a script that does not exist.

**Skipped:** the organisation exists but every paid module reads as off, and the sidebar looks shorter than the product.

## Before an inventory walk: two switches a new organisation does not have on

Neither of these is a stack failure. Both refusals come from the product's own gates, both are answered by a switch, and a fresh organisation is *supposed* to start with the feature off and the module unentitled. A reader who does not know that spends an hour debugging a working stack.

- **`feature.multi_warehouse` is off by default**, so creating a second warehouse answers **403 `FEATURE_OFF`**. Switch it on with `PUT /organizations/{orgId}/features/feature.multi_warehouse` and body `{ "enabled": true }` - the key is validated against `^feature\.[a-z0-9_]+$` (`apps/server/src/api/modules/organization-feature/hono-routes/index.ts`). The same route answers **409** when the feature is not in the organisation's plan, is frozen, or is blocked from switching off, returning the blockers as data rather than an error string.
- **The inventory module is not entitled on a new organisation**, so creating a transfer answers **403 `MODULE_NOT_ENABLED`**. Switch it with `PUT /organizations/{orgId}/modules/{key}`, the same module-switch endpoint the sidebar reads its state from (`apps/server/src/api/modules/organization-module/hono-routes/index.ts`).

## Order, in one block

```bash
docker compose -f apps/server/docker-compose.test.yml up -d --wait
docker compose -f apps/server/docker-compose.test.yml exec postgres createdb -U postgres avuny_local
export DATABASE_URL=postgres://postgres:postgres@db.localtest.me:4444/avuny_local
pnpm --filter @avuny/db db:migrate
pnpm --filter @avuny/books-server seed
pnpm --filter @avuny/db seed:geo
cd apps/server && npx tsx scripts/qa-seed-minimal.ts      # prints identifier, password, orgId, then sign in
```

## If you keep a PGlite data directory

The QA lane's shim is not in this repository, but the advice about its data directory is worth keeping for anyone who runs a PGlite directory of their own. `@electric-sql/pglite` is pinned at `0.5.12` in `packages/db/package.json`, and 0.5.x is PostgreSQL 18 (0.5.0 moved PGlite from 17 to Postgres 18.3): the data directory is an ordinary PostgreSQL 18 data directory, so an 18 binary opens it and a 14-or-earlier server refuses it. Three rules follow, and the first is the one that cost a night.

- **Stop the writer before you take a copy.** A directory copied while a shim is running is a snapshot of a database mid-write, not a backup. Either stop it cleanly and wait for the process to exit - not a kill that leaves the WAL mid-write - and then copy the directory while nothing has it open, or take a supported dump and restore for PostgreSQL 18 and load it into a new directory. Pin the version in the dump command too, so nobody loads an 18 dump into a 15 restore.
- **Check the restore before you trust it.** Load the copy into a new directory, start against it, and confirm the expected organisation, its roles, and one known fixture row before you rebuild anything on top of it. A directory that starts is not a directory that has your data.
- **A damaged original is preserved separately and never overwritten.** If a directory will not open, move it aside and rebuild into a new path. Do not write over the damaged one while a rebuild is in progress: it is the only copy of whatever was in it, and recovery starts by keeping it untouched.
- A directory that will not open is not an empty one. If a shim aborts at startup with `RuntimeError: Aborted()` while a fresh directory on the same machine works, the data is damaged, not the environment.

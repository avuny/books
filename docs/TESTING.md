# Testing

Three layers, each answering a different question. Write the cheapest layer that can catch the bug.

| Layer | Question it answers | Runs against | Where | Command |
|---|---|---|---|---|
| **Unit** | Is this logic right? (services with fakes, mappers, pure functions) | nothing real | `<module>.service.spec.ts`, `lib/*.test.ts` | `pnpm --filter @avuny/books-server test` |
| **Route integration** | Does the whole backend work through HTTP? (auth, permissions, tenant isolation, real Postgres, error mapping) | real app + real test DB | `<module>/<module>.routes.int.test.ts` | `pnpm --filter @avuny/books-server test:int` |
| **Web e2e** | Can a person complete the journey in a browser? | real browser + real web app + real API + real test DB | `apps/web/e2e/specs/*.e2e.ts` | `pnpm --filter @avuny/books-web e2e` |

Agents: use `.agents/skills/api-integration-tests/SKILL.md` and `.agents/skills/web-e2e-tests/SKILL.md`.

## One-time setup

```bash
docker compose -f apps/server/docker-compose.test.yml up -d --wait     # Postgres + Neon HTTP proxy
pnpm --filter @avuny/books-web exec playwright install chromium         # e2e only
```

No env file is needed: `apps/server/.env.test.example` carries test-only values and the local database URL. Put overrides in `apps/server/.env.test` (git-ignored). Precedence: shell/CI env > `.env.test` > `.env.test.example`. The test runs never read `.env`.

Running the app itself - not the suite - against a local database is a separate sequence, using the same compose database in its own database name so a test run cannot wipe it: see [LOCAL-STACK-SETUP.md](LOCAL-STACK-SETUP.md). Skipping the geo seed there makes organisation creation fail with a 422 naming the missing reference.

## How the test database works

- **Dedicated database.** `TEST_DATABASE_URL`; the harness refuses any name that does not contain `test` or `e2e`, and any remote host unless `TEST_DB_ALLOW_REMOTE=1` (use that only for a dedicated Neon test branch).
- **Same driver as production.** The app talks Neon HTTP. `db.localtest.me` resolves to 127.0.0.1 and the compose file runs the Neon HTTP proxy in front of plain Postgres, so tests exercise the production code path. (`packages/db/src/client.ts` points the driver at the proxy only for that host.)
- **Lifecycle.** Global setup drops and recreates the `public` schema, applies `packages/db/drizzle/*.sql` in journal order (so migrations are proven from scratch on every run) and seeds reference data (USD/EGP, UTC/Africa-Cairo, system roles, units, sidebar, accounting defaults). Global teardown empties the schema again. `KEEP_TEST_DB=1` keeps the data for inspection.
- **Isolation.** There is no per-test rollback (the HTTP driver has no sessions). Instead every test creates its own user and organization through the real endpoints, so tests never share rows and can run in parallel. Do not run integration tests and e2e at the same time against the same database.
- **External providers.** Email/WhatsApp are replaced by `MESSAGE_SENDER_MODE=capture` (refused when `NODE_ENV=production`). Integration tests read OTPs and invitation links from the in-memory outbox; e2e reads them from `apps/web/.e2e/outbox.jsonl`.

## Things to know

- **Real transactions in tests (opt in).** Set `LOCAL_NEON_WS_PORT=5433` (the `wsproxy` service in the compose file) and `db.transaction` runs on a WebSocket connection with BEGIN, COMMIT, ROLLBACK and row locks, like production. CI sets it for both API and Platform integration jobs (#297). Platform has one real commit/rollback proof for setSidebarOverride; this does not prove all transaction callers or concurrent operations. Tests that assert rollback or locking skip themselves when it is unset.
- **`db.transaction` is a pass-through on Neon HTTP when that variable is unset.** `createDbClient` runs the callback on the same client with no BEGIN/COMMIT, so a failure in the middle of a "transaction" leaves the earlier writes in place, in production and in these tests. Rules that rely on rollback (module AGENTS.md §5.2) need an interactive-transaction driver (Neon WebSocket pool) or `db.batch` before a test can assert them.
- **Use the production driver.** Other Postgres drivers expose constraint errors under different property names, so repositories that detect unique violations (`organization.repository.ts` reads `err.constraint`) report a 500 instead of a 409.
- Tests that need real data from a seeded database belong in the integration project, not in unit tests (`geo.routes.test.ts` calls the database through its routes today).
- **A locator that asserts a number is anchored.** `getByText` matches substrings and a page is full of dates, timestamps and longer numbers: `getByText("2/2")` also matched `12/12/2026, 12:00:00 AM`, so `hr-onboarding.e2e.ts` failed on the 12th of a month (#1403, fixed in `789d8f9f` by asking the counter's row). Amounts (`364.80` inside `1364.80`), counts (`6000` inside `16000`) and ids have the same defect; the thirteen remaining sites are listed by file and line in #1409.

## Why the test database is fast, and what not to change (issue #284)

**What was wrong.** CI integration jobs took 12 to 20 minutes and hit time limits (a 30 s subscription test, the 20 min Platform job). Measured on the runner: DNS (0.7 ms) and password hashing in the app (2 ms, `BCRYPT_ROUNDS=4`) were not the cause. The local Neon HTTP proxy repeats the full SCRAM-SHA-256 password exchange with Postgres for every HTTP query and then throws the connection away (its logs show the exchange twice per request and "pool is full"). With the default 4096 iterations that cost about 130 to 190 ms per query. A trivial insert took over a second and a sign-up step 400 to 640 ms.

**The change.** `apps/server/docker/postgres-init/01-scram-iterations.sql` runs once when the compose Postgres starts empty. It sets `scram_iterations = 4` for that session and stores the test password again (`ALTER USER postgres`), so the proxy's repeated exchange is cheap. It is mounted only by `apps/server/docker-compose.test.yml`. The password is the same fixed test password (`postgres`), only how it is stored changed. Same HTTP driver, same tests, same assertions.

**Measured result (one run each, so indicative, not an average).**

| | before | after |
|---|---|---|
| API integration job | 703 s | 174 s |
| API vitest wall time | 783 s | 110 s |
| Platform API job | 1210 s | 190 s |
| Platform vitest wall time | 977 s | 128 s |
| Web e2e job | 264 s | 166 s |
| lifecycle sweep test | 29.5 s (limit 30 s) | 3.7 s |

Evidence: issue #284, PR #295, probe runs 46359227091 (before) and 46361077248 (after).

**Safety rules for this setting.**
- It is for the throw-away test database only: in-memory Postgres, fixed test credentials, no data worth keeping. Never apply low SCRAM iterations, or this init file, to a dev, staging, shared or production database, and never copy it into a deploy config. Production password settings are unchanged.
- It relies on the compose ports being bound to `127.0.0.1` (PR #296). CI fails if a test database port listens on a non-loopback address. Do not publish those ports on all interfaces.
- Do not "fix" speed by swapping the production driver in tests. Production reads and writes over Neon HTTP and uses WebSocket transactions, so the tests keep that path. A pooled direct TCP mode could be faster still, but it has not been benchmarked and would not exercise the production driver; it needs the user's decision.

**Set up again or undo.** The init file only runs on a fresh data directory. Existing local containers keep the old password hash until you recreate them: `docker compose -f apps/server/docker-compose.test.yml down` then `up -d --wait` (the data is in memory, nothing is lost). To roll back, remove the volume line from the compose file and delete the SQL file; the next fresh start stores the default 4096-iteration hash again.

**Follow-ups from #284.** The e2e teardown deadlock fix is merged (#294), guarded by local test host and database-name checks plus connected database verification. Timeout limits (Platform job 30 min from #290) stay until repeated fast runs justify changing them. Platform now sets `LOCAL_NEON_WS_PORT` (#297): the override/audit failure test proves rollback, and its success test exercises commit (2 tests ran, not skipped; 194 Platform tests passed). The commit test checks the override row; it does not independently assert the audit row. Other Platform transaction callers and concurrency/locking cases still need their own tests. This closes the driver-configuration gap, not all service atomicity coverage. Auth e2e navigation polling is a separate race fix (#300), not the proxy-delay cause.

Combined dev speed check: https://github.com/avuny/books/actions/runs/46365111042 (7251ac7): API 178 s, Platform 196 s, e2e 178 s. This is another run, not a statistical performance benchmark.

## CI

`.github/workflows/tests.yml` runs the full matrix on a ready pull request: compose database up, build workspace packages, `test:int`; and for e2e additionally build the server (OpenAPI), `api:generate`, install Chromium, `e2e`. The Playwright report is uploaded when a run fails.

A draft pull request and a push to `dev` run the expensive set without the browser shards (#1605, widened 2026-12-24): unit tests, typecheck, schema drift, platform integration and the full integration matrix, decided in `scripts/ci-tier.mjs`. Only a documentation diff and a diff of nothing but test files skip the expensive jobs; every other change runs them, because a web change that skips integration cannot catch a mismatch with the server it calls. Undrafting re-runs the head with the browser shards, so the head that merges carries every required check; the nightly dispatch runs the full matrix on `dev`.

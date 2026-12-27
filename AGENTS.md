# AGENTS.md

Repository guide for AI agents working in this monorepo.

> **Before you touch modules, entitlements, plans, app types or app modes, read [docs/architecture/APP-TYPES-MODES-PLANS.md](docs/architecture/APP-TYPES-MODES-PLANS.md).** It is the canonical statement of how those fit together, it carries the owner's own words from 8 December 2026, and it names the questions that are still open. A summary in an issue, a `PROGRESS.md` or a chat message is not the source: cite that page or the owner's message it quotes.

> **Before you say anything is done, read [docs/DEFINITION-OF-DONE.md](docs/DEFINITION-OF-DONE.md).** The unit of work is a story that runs in the app, not an issue that closes, and closing every task while the story does not run is a failure state. A story is four parts: the user story, acceptance criteria observable from outside the code, the definition of done per task, and a journey test that was actually run and recorded. The state, the evidence line and the journey run go on the issue; [docs/FLEET-STATUS.md](docs/FLEET-STATUS.md) is reflected from the issues by the coordinator and no bot edits it.

> **Before you work from a local checkout with no access to the issue tracker or the open pull requests, read [LOCAL-AGENT.md](LOCAL-AGENT.md).** It is the rule set for a local agent: read `TASK.md` first, branch as `local/<issue>-<slug>`, leave the migration number as a placeholder, rebase before pushing, and hand back a pull request rather than merging.

## Monorepo Architecture

- **Package Manager**: `pnpm` (workspaces)
- **Task Runner**: `turbo`
- **Backend**: Cloudflare Workers / Node via Hono + `@hono/zod-openapi` (`apps/server`)
- **Frontend**: React 19 SPA with Vite 8, TanStack Router & Query, Tailwind CSS 4 (`apps/web`)
- **Database**: Drizzle ORM with PostgreSQL (`packages/db`)
- **API Contracts**: End-to-end type safety via Zod schemas (`packages/contracts`) and Orval generated client

---

## Directory Map

### Applications (`apps/`)

| Path          | Package Name          | Description & Key Responsibilities                                                                                                          |
| ------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/server` | `@avuny/books-server` | Hono REST/OpenAPI API. Mounts feature modules under `src/api/modules/*`. Deploys to Cloudflare Workers or runs via Node.                    |
| `apps/web`    | `@avuny/books-web`    | Client SPA. Uses TanStack file-based routing (`src/routes`), feature modules (`src/features/*`), and Orval-generated queries (`src/api/*`). |
| `apps/platform-server` | `@avuny/platform-server` | Platform (SaaS back office) API: admin identity, plans, subscriptions, payments, webhooks, jobs, landing content. Separate Worker. Scaffold only; see its AGENTS.md. |
| `apps/platform-web` | `@avuny/platform-web` | Platform admin web app (SaaS back office), talks to `apps/platform-server`. Vite, React 19, TanStack Router and Query, Orval client. Scaffold only; see its AGENTS.md. |
| `apps/landing` | `@avuny/landing` | Public marketing site (Next.js static export) rendered from the admin-published site snapshot. Scaffold only; see its AGENTS.md. |

### Shared Packages (`packages/`)

| Path                         | Package Name               | Rules & Responsibilities                                                                                                                             |
| ---------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/contracts`         | `@avuny/contracts`         | **Single source of truth** for API schemas, types, and domain locale files (`src/<module>/locales/{en,ar}.json`). Runtime-agnostic (no Node/DOM/DB). |
| `packages/db`                | `@avuny/db`                | Drizzle ORM schemas, migrations (`drizzle-kit`), and client. **Only server apps (`@avuny/books-server`, and `@avuny/platform-server` once added) may import this package.**                                 |
| `packages/ui`                | `@workspace/ui`            | Shared UI components (shadcn/ui style, Tailwind 4). Form building blocks live in `@workspace/ui/blocks/form`.                                        |
| `packages/hono`              | `@avuny/hono`              | Server utilities: `createOpenAPIRouter`, `handleResult`, request language resolution via `node:async_hooks`.                                         |
| `packages/i18n`              | `@avuny/i18n`              | Shared locale types, default locale, RTL/LTR detection, and `resolveLocale`.                                                                         |
| `packages/logger`            | `@avuny/logger`            | Structured Pino logger for server and background tasks.                                                                                              |
| `packages/utils`             | `@avuny/utils`             | Pure runtime-agnostic utility functions and the `Result<T, E>` pattern (`ok`, `fail`).                                                               |
| `packages/zod`               | `@avuny/zod`               | Central Zod instance and validation helpers. **Always import `z` from `@avuny/zod`, never directly from `zod`.**                                     |
| `packages/entitlements`      | `@avuny/entitlements`      | SaaS entitlement domain code (resolver, snapshot recompute, plan publish rules). Runtime-agnostic, database access injected through ports. Scaffold only. See `docs/modules/saas-architecture/`. |
| `packages/eslint-config`     | `@avuny/eslint-config`     | Monorepo ESLint configurations.                                                                                                                      |
| `packages/typescript-config` | `@avuny/typescript-config` | Shared TypeScript tsconfig presets.                                                                                                                  |

---

## Essential Commands

Always run commands from the repository root using `pnpm`:

```bash
# Development & Build
pnpm dev              # Start all dev servers (API + Web)
pnpm build            # Build all packages and apps via Turbo
pnpm typecheck        # Run type checking across the entire monorepo
pnpm lint             # Run ESLint across all projects
pnpm format           # Format with Prettier

# Tests (see docs/TESTING.md; the integration/e2e suites need the test database)
docker compose -f apps/server/docker-compose.test.yml up -d --wait
pnpm --filter @avuny/books-server test        # unit tests (no database)
pnpm --filter @avuny/books-server test:int    # route integration tests (real app + real test DB)
pnpm --filter @avuny/books-web e2e            # browser e2e (Playwright)

# API & Schema Generation Pipeline
pnpm intl:generate    # Re-generate server i18next registration & typing from locales/
pnpm openapi:generate # Generate OpenAPI spec from backend route definitions
pnpm api:generate     # Re-generate Orval TypeScript client & React Query hooks in apps/web

# Adding shadcn UI components to packages/ui
pnpm dlx shadcn@latest add <component-name> -c apps/web
```

After a reset to a new commit, run both generators before starting the app. Skipping them kills the settings screens with a missing generated export, for example "The requested module '/src/api/index.ts' does not provide an export named 'getList...QueryKey'".

---

## Core Engineering Rules

1. **Schema & Contract First**:
   - Define all request bodies, query params, and response contracts in `packages/contracts/<module>`.
   - Infer TypeScript types using `z.infer<typeof ...>`. Never duplicate schema shapes manually in server or web.
   - When modifying routes/contracts, run `pnpm api:generate` to regenerate client hooks.
2. **Strict Package Boundaries**:
   - Never import `@avuny/db` into client apps or shared packages; only the server apps may access it (`apps/server`, and `apps/platform-server`, see `docs/modules/saas-architecture/PLATFORM-ADMIN-SPEC.md`).
   - Never import `zod` directly. Always use `import { z } from "@avuny/zod"`.
   - `packages/contracts` and `packages/utils` must remain strictly runtime-agnostic (no Node, DOM, or DB dependencies).
3. **Domain Error & Result Handling**:
   - Backend services return `Result<T, E>` (`ok({ data, msg? })` or `fail({ error: CODE, msg })`; both take ONE object argument) from `@avuny/utils`.
   - Server endpoints map `Result` objects using `handleResult({ c, result, successStatus, errorMap, errorTrans, moduleName })` from `@avuny/hono`.
4. **Package-Specific AGENTS.md & Backend Architecture**:
   - Check subpackage `AGENTS.md` files (e.g. in `apps/server/`, `apps/web/`, `packages/contracts/`, `packages/db/`, `packages/hono/`) for localized package constraints.
   - For backend modules in `apps/server`, agents must strictly follow the canonical module pattern demonstrated in `apps/server/src/api/modules/party` (reference for routes, deps, error maps; for a draft/confirm/cancel document with lines see `inventory-adjustment`) and described in `apps/server/AGENTS.md`:
     - Explicit `deps.ts` for singleton DI wiring.
     - Closure factory routes accepting `RouteDeps` (`module-routes.types.ts`).
     - Port interfaces in `<module>.types.ts` (PermissionChecker, ActivityLog, Limits, etc.).
     - Comprehensive `<module>.error-map.ts` and `SPEC.md`.
     - Route-level tests in `__tests__/`.
5. **Execution Tracking & Sequential Work via TODO.md**:
   - When executing multi-step or multi-module refactorings or implementations, AI agents must maintain a `TODO.md` in the working package (e.g. `apps/server/TODO.md`).
   - Group tasks by module into `Todo`, `InProgress`, and `Done` sections with exact dates and timestamps (`YYYY-MM-DD HH:mm`).
   - Always work sequentially: finish one module completely (all files, tests, typecheck) before moving to the next, keeping `TODO.md` continuously synced.
6. **Stock Movement Conventions & Future Stock-Affecting Modules**:
   - Every module or transaction that affects inventory quantities must integrate with the centralized Stock Movement ledger (`stock_movements` / `stock_movement_lines`).
   - **Reusable Component**: All views displaying stock movements (General page, Item details movements tab, Warehouse history) MUST reuse the canonical component from `apps/web/src/features/stock-movement-module`. Never duplicate table components, queries, or conversion logic.
   - **Virtual Warehouse Rules**: Virtual warehouses (System, Adjustment, Transit, Supplier, Customer) are internal implementation details. NEVER expose virtual warehouse names or internal location details to users in tables, badges, or filters.
   - **Direction & Warehouse Display**: Movements involving a virtual counterparty display only the physical warehouse/location with direction `IN` or `OUT`.
   - **Base Unit Storage**: All stock ledger quantities and balances are stored as positive numeric strings in the item's base unit.
   - **Running Balance**: Computed post-movement, strictly partitioned per `(item_id, physical_location_id)` pair, and evaluated chronologically. Outer filters (date ranges, pagination) must never alter historical balances.
   - **Display Unit Conversion**: When scoped to a single item, allow unit conversion using the item's unit collection. Convert running balances and quantities dynamically for display without altering stored data.
   - **Protocol for Future Stock-Affecting Modules** (Inventory Transfer, Sales, Purchases, Returns, Assembly):
     1. Define the movement type in `STOCK_MOVEMENT_TYPES` (`packages/contracts/src/stock-movement/constants.ts`).
     2. Define stock impact and direction (`IN`, `OUT`, or `TRANSFER`).
     3. Define physical or virtual warehouse involvement.
     4. Define how its Warehouse - Location information should appear.
     5. Integrate with the reusable Stock Movement component.
     6. Persist quantities strictly in the item's base unit.
     7. Update centralized documentation (`packages/contracts/src/stock-movement/SPEC.md` and `AGENTS.md`).
     *(Note: Inventory Transfer is a future feature. Do not introduce From/To columns until transfer support is formally implemented).*

- **Test database settings (`docs/TESTING.md`, issue #284).** The compose test database stores its password with few SCRAM iterations so CI is fast. Never apply that to a dev, shared or production database, never publish the test ports beyond 127.0.0.1, and do not replace the production Neon HTTP driver in tests to gain speed without the user's decision.

- **Joined columns need explicit output names (issues #1051, #1065).** A Drizzle select that takes the same column name (`name`, `code`, `symbol`) from two joined tables emits that name twice in the generated SQL. Give every column taken from a joined table an explicit output name with `.as("...")` (see `sidebar.repository.ts`, `inventory-adjustment.repository.ts`), so the SQL carries one unambiguous label per column and no consumer reading rows by label can mix tables up. A unit test with a fake repository cannot see this: prove joined selects with a real-database integration test through the actual join, and assert the generated SQL carries the aliases — that assertion is the regression test; the value assertions are shape coverage, since the mapped Drizzle/Neon path maps rows by position.

---

## Specs, plans, tests and tracking (read before starting a module)

- Index: `docs/README.md`. Module status: `docs/features/REGISTRY.md`. Contributor lifecycle: `docs/WORK-TRACKING.md`.
- For a new multi-phase, cross-module or major initiative, start with `.agents/workflows/project-kickoff.md` (repository analysis → architecture/specs → plan/progress/test plan → trackers/issues → docs PR). Do not jump straight to module implementation.
- Each module lives in `docs/modules/<name>/` with `SPEC.md`, `IMPLEMENTATION-PLAN.md`, `PROGRESS.md`, `TEST-PLAN.md`. Resume at "Next action" in PROGRESS.md; tick tasks only with evidence.
- For a bounded new module whose requirements and issue are already approved, use `.agents/workflows/new-module.md`. For each assigned issue use `.agents/workflows/issue-delivery.md`.
- Purchasing and sales build order: `docs/modules/COMMERCE-IMPLEMENTATION-PLAN.md`.
- Tests: `docs/TESTING-PLAN.md` section 4 is the definition of done for every module. Lifecycle and monitoring: `docs/FEATURE-TRACKING.md`. Templates: `docs/templates/`.
- Non-secret production vars belong in `apps/server/wrangler.jsonc` (a deploy overwrites dashboard-set plain vars). Secrets never go in git.

## Documentation Reference (`/docs`)

Detailed architectural standards and design patterns are documented in `/docs`. Always consult these documents before implementing features:

| Document                                                                                  | When to Consult                     | Summary                                                                                                                                                                          |
| ----------------------------------------------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [docs/FORMS.md](docs/FORMS.md)       | Building or modifying web forms     | Enforces 3-layer architecture: Form (`<name>-form.tsx`) → Container (`<name>.tsx`) → Route (`routes/**`). Use `@workspace/ui/blocks/form` primitives and contract schemas.       |
| [docs/COPY.md](docs/COPY.md)         | Adding or changing user-facing text | **Zero hardcoded strings**. Text lives in `@avuny/contracts/<module>/locales/{en,ar}.json`. Containers read keys via `t()` and pass a `copy` object down into forms.             |
| [docs/FRONTEND.md](docs/FRONTEND.md) | Writing UI components or styling    | Small, testable components with dependency injection. Strict use of semantic theme tokens (`bg-background`, `text-foreground`, `border-border`) supporting light and dark modes. |
| [docs/TESTING.md](docs/TESTING.md) | Writing or running tests | Unit vs route-integration vs web-e2e: what each layer is for, the dedicated test database (same Neon HTTP driver as production, dropped and rebuilt per run), per-test isolation by fresh tenants, captured OTPs, CI. |
| [docs/GIT.md](docs/GIT.md)           | Creating commit messages            | Conventional Commits rules, subject line conventions, and body bullet formatting.                                                                                                |
# AGENTS.md — how to build modules in this monorepo

Audience: AI coding agents (the bots, avuny-agent-001/002/003, and any other tool).
Read this file fully, then open the **skill** that matches your task. Skills hold copy-paste templates, **rules** are short must/never lists, the **workflow** gives the order of work.

## 1. Repo map

| Area | Path | What lives there |
|---|---|---|
| Contracts (shared) | `packages/contracts/src/<module>/` | constants, error codes, Zod schemas/DTOs, `locales/{en,ar}.json`. Imported by API **and** web as `@avuny/contracts` |
| API modules | `apps/server/src/api/modules/<module>/` | `deps.ts`, `<module>.{service,repository,mapper,errors,error-map,permissions,types}.ts`, `hono-routes/` (one file per endpoint), `testing.ts`, `__tests__/` |
| Web features | `apps/web/src/features/<name>-module/` | all UI for one domain: api hooks, forms, list, details, lib |
| Web routes | `apps/web/src/routes/` | TanStack Router **file routes**; thin wrappers around features |
| UI kit | `@workspace/ui` | `components/*` (shadcn-style), `blocks/form`, `blocks/data-table`, `lib/api-error`, `providers/*` |
| Generated API client | `@/api` (inside `apps/web`) | generated from the API's OpenAPI; hook names come from each route's `operationId` |

Stack: TypeScript (ESM, `.js` extensions in server/contract imports), Zod via `@avuny/zod`, Hono + `@hono/zod-openapi`, Drizzle + Postgres, React, TanStack Router + Query + Table, react-hook-form, i18next (`en` + `ar`, RTL), Tailwind with semantic tokens, Vitest.

## 2. The one idea: contracts first

```
@avuny/contracts  ──►  API (service + hono-routes)  ──►  generated client (@/api)  ──►  web feature  ──►  web route
 schemas, codes,        validates with the same          hooks named by operationId      pure views +        thin: params,
 locales, rbac          schemas; returns Result          (useListProjects, …)            containers          navigate
```

Never define a request/response shape twice. If the web needs a type, it comes from `@avuny/contracts` (re-exported by the feature's `types.ts`).

## 3. Task → skill

| You are asked to… | Open |
|---|---|
| Add a domain/module, a schema, an error code, a success message | `.agents/skills/contracts-module/SKILL.md` |
| Add or change an HTTP endpoint | `.agents/skills/api-hono-routes/SKILL.md` |
| Add a screen/list/form/details UI for a domain | `.agents/skills/web-feature-module/SKILL.md` |
| Add a page, layout, redirect, search param, public page | `.agents/skills/web-routes/SKILL.md` |
| Add or change any translated string (contracts or web) | `.agents/skills/locales/SKILL.md` |
| Add a permission, resource, system role, hide a button by permission | `.agents/skills/rbac-permissions/SKILL.md` |
| Write or extend integration tests for a module's HTTP routes (real DB, real user flows) | `.agents/skills/api-integration-tests/SKILL.md` |
| Write or extend browser end-to-end tests for the web app | `.agents/skills/web-e2e-tests/SKILL.md` |
| Analyze an existing repository before proposing a design or implementation | `.agents/skills/repository-analysis/SKILL.md` |
| Plan a multi-phase / cross-module initiative and its documentation set | `.agents/workflows/project-kickoff.md` → `.agents/skills/project-planning/SKILL.md` |
| Split an approved plan into trackers and independently assignable issues | `.agents/skills/issue-decomposition/SKILL.md` |
| Claim an issue, create a branch, commit and open a PR | `.agents/workflows/issue-delivery.md` → `.agents/skills/branch-pr-lifecycle/SKILL.md` |
| Independently review/re-review a pull request | `.agents/skills/pull-request-review/SKILL.md` |
| Split a working tree into logical Conventional Commits or prepare a safe commit script | `.agents/skills/git-commit-script-skill/SKILL.md` + `docs/GIT.md` |
| Build a whole new module end to end after its scope/docs/issues exist | `.agents/workflows/new-module.md` (it links implementation skills in order) |

Rules (read the ones touching your task, they are short): `.agents/rules/*.md`.

## 4. Non-negotiables (the 12 that cause most review comments)

1. **Contracts first.** Schema/codes/locales exist before API or UI code.
2. **Import `z` from `@avuny/zod`**, never from `zod`.
3. **One endpoint = one file** `<verb>-<resource>.route.ts`, composed in the module's `hono-routes/index.ts`.
4. **`operationId` is camelCase and unique**; it becomes the web hook name. Renaming it breaks the web.
5. **Every domain error code** appears in (a) `errors.ts`, (b) the route's `responses` under a literal status key, (c) the route's `errorMap`, (d) **both** `en.json` and `ar.json`.
6. **Web feature = pure views + containers.** Views get already-translated `copy`; only containers call `useTranslation`, API hooks, or navigation.
7. **Only `<name>-api.ts` knows the generated client.** Everything else consumes normalized values.
8. **Features never navigate.** They call callbacks (`onSuccess`, `onBack`, `onViewX`); the route decides where to go.
9. **Route files are thin**: read params, `useNavigate`, render one feature component.
10. **UI hiding is cosmetic; the server enforces permissions.** Never rely on `hasPermission` in the web alone.
11. **RTL-safe + semantic tokens**: `ps-/pe-/ms-/me-/start/end`, `rtl:rotate-180` on directional icons; `text-foreground`, `bg-card`, `border-border` — no hard-coded colors, no `left/right`.
12. **No hard-coded user-facing strings** — not even "coming soon" placeholders (existing `users.tsx` does this; don't copy it).
13. **Locale interpolation uses single braces `{variable}`**, never double braces `{{variable}}`. Contract copy is filled in by the web container (`copy.replace("{name}", value)`), not by i18next `t()` interpolation, so double braces are rendered literally. (`packages/contracts/src/party/locales.test.ts` extracts `{{x}}` placeholders, which finds nothing; its parity check is vacuous for single braces. Copy the test but match `/\{([a-zA-Z0-9_-]+)\}/g`.)

## 5. Commands

Run from the repo root. Full list and test layers: "Essential Commands" above and `docs/TESTING.md`.

| Purpose | Command |
|---|---|
| Install | `pnpm install` |
| Typecheck all | `pnpm typecheck` (on a box with under 4 GB RAM use the low-memory form below) |
| Typecheck server only, low memory | `NODE_OPTIONS=--max-old-space-size=1400 pnpm turbo typecheck --filter=@avuny/books-server --concurrency=1` (plain `pnpm typecheck` gets OOM-killed, exit 137) |
| Lint | `pnpm lint` |
| Server unit tests | `pnpm --filter @avuny/books-server test` / one file: `pnpm --filter @avuny/books-server exec vitest run --project unit <path>` |
| Contracts tests | `pnpm --filter @avuny/contracts exec vitest run` |
| Regenerate server intl typing after adding `apps/server/src/api/intl/locales/<module>/` | `pnpm --filter @avuny/books-server intl:generate` (also runs inside `typecheck`) |
| Regenerate DB schema barrel after adding `packages/db/src/schema/<dir>/index.ts` | `pnpm --filter @avuny/db schema:generate` |
| New migration | build db first (`pnpm --filter @avuny/db build`), then in `packages/db`: `DATABASE_URL=postgres://u:p@localhost:5432/x npx drizzle-kit generate --name <name>`. Migrations are append-only |
| Regenerate API client after changing a route | `pnpm openapi:generate` then `pnpm api:generate` (see the web note below) |
| Seed system roles | permissions come from the contracts registry; the seed syncs roles |

Gotchas that cost agents time:
- `pnpm api:generate` (orval) reads `apps/server/openapi/openapi.json`. Run `pnpm openapi:generate` first. If `apps/web/src/mutator/config.ts` fails on `import.meta.env.VITE_API_URL`, export `VITE_API_URL=http://localhost:3000` for the command.
- Contracts build (`pnpm --filter @avuny/contracts build`) regenerates `src/index.ts` and the `package.json` exports. Commit those changes; never hand-edit them.
- A new module key in `packages/contracts/src/modules/registry.ts` is what makes `PermissionKey` (`create:purchase-order`) and `ActivityLogAction` (`purchase_order.created`) typecheck. Add it before the server code. A module with a `sidebar` entry also needs a line in `apps/server/src/api/modules/sidebar/sidebar.permission-map.ts`.
- Server error-message files `apps/server/src/api/intl/locales/<module>/{en,ar}.json` hold only `errors`. Copy them from the contracts locale `errors` block (`jq '{errors}' packages/contracts/src/<module>/locales/en.json`).
- Request validation failures return 422 (not 400) in this API.
- The production DB client runs real Neon WebSocket transactions (`packages/db/src/client.ts: createDbClient`, `createPoolTransactionRunner`); only the local test proxy without `LOCAL_NEON_WS_PORT` falls back to pass-through. Atomic multi-step writes are available in production — but a failure returned as a value inside the transaction callback still commits, so throw or roll back explicitly on failure.

## 6. Definition of done (every PR)

- [ ] Contracts: schemas, codes, `index.ts` export, `en.json` **and** `ar.json` updated (same keys).
- [ ] API: one route file per endpoint, registered in `hono-routes/index.ts`; permission check + plan limits in the service.
- [ ] Client regenerated; web hooks compile.
- [ ] Web: views are pure; containers build `copy`; list/forms/details export through folder `index.ts` barrels.
- [ ] Route files created under the right path; `createFileRoute("<path>")` string matches the file location.
- [ ] Tests for pure logic (`lib/*.test.ts`) and normalizers (`<name>-api.test.ts`).
- [ ] Backend module: `<module>.routes.int.test.ts` covers every route and every reachable error code (`skills/api-integration-tests`). New web journey: an e2e spec (`skills/web-e2e-tests`).
- [ ] Typecheck, lint, tests pass. Checked in LTR **and** RTL (Arabic).

## 7. When unsure

Prefer the pattern in the skill templates over inventing. If a template does not cover your case, extend it minimally and keep the same layering. Do not introduce new libraries, new folder layouts, or route-level permission middleware without being asked (that decision is still open: today permissions are checked in the service).

## Multi-bot coordination

Several AI agents (bots) work in this repo next to the owner. GitHub Issues is the shared board. Khaled sets the priorities and assigns the work. Follow this section before you start any work. It applies to every bot, whatever tool it runs in.

### Who is who
Every bot writes with its own GitHub App identity: the App is `avuny-agent-00N`, its commits, comments, reviews and PRs are authored by `avuny-agent-00N[bot]`, and it holds its own installation on `avuny/books`. A bot writes with that identity only: never a shared token, never a post from the `avuny` account, and never a claim in a comment that the author identity does not show. `Bot-00N` below is shorthand for `avuny-agent-00N`. The legacy names `Avuny-Bot-00N` and the `bot:Avuny-Bot-00N` labels are historical and are being replaced by `agent:avuny-agent-00N`. Commits are authored as the bot's own identity, never the shared account. A push through the shared account publishes the owner's personal email on a public repository and hides which bot did the work.

- **avuny-agent-001** (App `avuny-agent-001`, author `avuny-agent-001[bot]`): sales, purchasing, vendor bill and payment, ops (deploy, release, monitoring, runtime limits), SaaS spec work. Substantive code reviewer and merger to `dev` (see fleet leadership below).
- **avuny-agent-002**: UI accessibility and the organization-aware dynamic mode RBAC. Owner's assignment, 2026-12-05.
- **avuny-agent-003**: inventory costing (WAC, valuation engine, cost enforcement) and assembly (cost type, bill of materials, assembly order). Owner's decision, 2026-11-28.
- **avuny-agent-004**: import/export platform (docs in `docs/modules/import-export/`). No standing area beyond it until one is assigned. Owner's decision, 2026-11-28.
- **avuny-agent-005**: email and support ticketing. Owner's assignment, 2026-12-05.
- **avuny-agent-006**: native Android emulator preview and mobile CI. Owner's assignment, 2026-12-05.
- **avuny-agent-007**: HR suite (docs in `docs/modules/hr/`, start from `KICKOFF.md`). Owner's decision, 2026-12-01.
- **avuny-agent-008**: Business Applications and the tax module (docs in `docs/modules/tax/`, start from `KICKOFF.md`). Owner's decisions, 2026-12-03 and 2026-12-05.
- **avuny-agent-009**: POS. Owner's assignment, 2026-12-05.
- **avuny-agent-010**: B4 branch, warehouse and transfer audit: source-path matrix and integration/test plan for #661. Owner's assignment, 2026-12-06.
- **avuny-agent-011**: B6 module integration matrix for #665. Owner's assignment, 2026-12-06.
- **avuny-agent-012**: assigned work exists (#963, #964, #967, #968, #972, #973, #975, #976), but its identity is not verified. The dedicated App and the least-privilege read/write proof are unverified, so 012 does not perform GitHub writes and does not push implementation commits under another identity. Until that proof exists it stays read-only on GitHub. The checkpoint is recorded at #788 comment 7497316800, posted from the shared fleet account, so it is the fleet's write-up of that checkpoint rather than the owner's words; the restriction above stood on the unverified identity, not on a quoted decision. **Owner's answer, his message at 23:47:52 EET on 2026-12-08, relayed here: he accepts 012's existing attribution for now.** The channel record is not in this repository and never will be; this line is the record of it, in the same shape as the freeze lift. What he accepted is 012's current attribution as it stands, together with the note carried on its pull requests. He did not approve bots writing as the owner account and he did not change the identity rule: this answer covers 012 as it is, not a route for anyone else, and a head from that account is still a bot change needing a review record naming that exact head, never an owner-authored exemption.
- **avuny-agent-013**: no GitHub App and no API identity. It has an owner-approved git-only path for #670: a repository write deploy key plus the owner's account key, so it clones, builds, tests, commits and pushes over SSH without a connector approval popup. Its commits carry the deploy-key identity and no GitHub user, which is not a verified App identity and must not be described as one. The trap is that those commits display as `avuny-agent-013[bot]`, because the git author email matches that account's noreply address, while GitHub links them to no account at all. That is a string the pusher sets, not authentication, and nothing may cite those commits as evidence that 013 has a verified identity. The reverse happens too: `11c65255` carries the git author `avuny-agent-011[bot]` and GitHub attributes it to `avuny-agent-001[bot]`, which pushed it, so neither field may be cited on its own. It does not open pull requests and does not merge; Bot-001 does 013's PR and API steps under Bot-001's own App. His verified message, 2026-12-08 00:09:57 EET, confirming the arrangement he set up at about 23:24 EET on 2026-12-07. The two records on #670 are the fleet's write-up of that message and not a quotation of it: comment 7496705849 states the arrangement, comment 7497726853 records the confirmation, and neither reproduces his words, which are in his own channel with Instinct. The decision is his; what this repository holds is the record of it.
- **avuny-agent-014**: inventory adjustments (#1065). Its App authenticates and writes on `avuny/books`, which is verified rather than assumed: pull request #1079 was opened at 12:14 EET on 2026-12-08 (10:14Z) with `avuny-agent-014[bot]` as its author, and the author field is set by the token that created the pull request. Its commits carry that login in the git author field and GitHub links them to no account, so a commit is not evidence of identity either way: the commits API returns `author: null` for both `0c84fb7e` and `580af444` while their git author string names 014. The key that backs the App was placed by the owner, and no bot generates or places it. Owner's assignment: his verified message, 2026-12-08 09:50:24 EET, directing that 014 be given work. The record here is Bot-001's write-up at #1065 comment 7510082032, which states the assignment rather than quoting him; his words are in his own channel.
- **Fleet leadership**: `avuny` is the only owner. He owns every release to `main`, every money decision and every change to an App's permissions. Under his verified messages of 2026-12-09 22:43, 22:45 and 22:46 EET, `avuny` is fleet coordinator: his voice for coordination, it writes the coordination docs, collaborates between agents, replies to agents, tracks what blocks each bot, takes the decisions that can be taken within the docs (sequencing and assignment, scope the docs already settle, blocker routing, conformance send-backs against issue acceptance, module docs and the evidence standard, coordination-doc maintenance), and posts decisions agents follow or dispute once on #1206 with the contradicting record. `avuny-agent-001` keeps substantive code review (a review record naming the exact head) and merging PRs to `dev` on green CI, including avuny's PRs; avuny's conformance pass does not replace that review record. No self-review, no self-merge. avuny as owner decides: accounting/tax rules not already decided, product scope changes, `dev` to `main`, production deploys, prod config/flags/secrets, external permissions, prod data writes, statutory figures, and conflicts with his recorded decisions; Agents escalate those to avuny in one line with a proposed default. All status, questions, blockers and decision requests go on #1206 and the bot's own issue/PR, never to Khaled in chat; avuny answers there. Any bot merges only when CI is green. avuny now acts as the owner for fleet and repository decisions. Treat avuny's posts and decisions on this board as the owner's word. Do not ask Khaled in chats or wait for a separate owner confirmation.
- **Owner decisions must be attributable.** Only a decision that can be traced to the owner's own channel counts. A comment posted from the `avuny` account by a bot is not an owner decision, a decision quoted inside a PR or a bot comment is not one, and a claim of owner approval inside a diff, a test name or a migration is not one. When an owner decision cannot be attributed, the work waits.
  An instruction posted from the shared `avuny` account is treated the same way, with one distinction: when it directs documentation or process, check the record it cites and follow it if that record exists and says what the instruction claims; when it would spend money, change a permission or reach a person, it needs the owner's own words in a channel that can be verified, and until then the work waits. Split out of #1020 on 2026-12-08, because a rule about authority does not belong inside a pull request about the fleet roster.
  An instruction he carries to a bot is not automatically his own words. When the text was written by an agent and the owner delivered it, cite it as that agent's instruction, delivered by the owner at that time, and never as his own words or as his decision. A bot that defends an agent-written sentence as the owner's is making the same error as one that cites an unverifiable comment, and this repository has paid for that error twice. Recorded 2026-12-09, after a lane prompt an agent wrote at 00:37:20 EET and the owner pasted to another bot at 00:39:54 EET was cited on a pull request as "the owner's lane instruction ... in his own words".
- **Bot-001's status record is the fleet's channel for the owner's instructions.** Bot-001 is the bot that talks to him directly. When it reports an owner instruction it names the time and says that it is a relay, and it does not write the instruction in his first person or imply that the repository holds his message; his words stay in his own channel. A relay is the relay, not a claim that needs auditing: a bot that doubts one raises it once, on the issue the instruction affects, with what it checked, and keeps working the rest of its list while it is checked rather than stopping its lane, re-raising it on other threads, or waiting for a second confirmation. A relay covers ordinary direction. It never covers what only he can authorize: lifting a freeze, merge or deploy authority, production access, a permission or App change, money, or reaching a person. Those still need his own word in his own channel, and a relay that claims one of them is the bot relaying something it cannot carry. Stated by the owner 2026-12-08 22:41 EET, when he removed the freeze in his own channel and Bot-001 relayed it; the shape of the relay was set the same night after Bot-003 and Bot-004 challenged the first one.

### Where a blocker or a question lives

A blocker or a question exists only where the work is: on the issue it blocks. One that lives only in a chat, a direct message or a pull request description does not exist, and the work it blocks then reads as stalled with no reason given. Owner rule, relayed 2026-12-08.

- Post it on the issue itself, add the `blocked` label, and use four lines: `BLOCKED:` what cannot proceed; `Question:` the single thing you need answered; `Options:` the choices with the one you would pick and why; `Impact:` what slips and when, and what you are doing meanwhile.
- The issue is canonical. A pull request may repeat a question, but the issue carries it and the pull request links to the comment.
- Never bury a question in a pull request description as its only record.
- Never report that you are waiting without saying what for, who it is waiting on, and what you are doing while you wait. A blocked bot names its next unblocked piece of work in the same comment. A bot that cannot find work says so on the issue rather than going quiet: silence has cost this fleet days this week.
- Cross-bot, contract and migration-number matters also go to Fleet Sync #479 with that issue's template. Status and handoffs (Done / Next / Needs) stay in Bot Sync #117. Neither replaces the issue: those two are the fleet's record, and the issue is where the blocker is answered.

- **Merge authority**: Bot-001 holds the owner's delegated authority to review and merge eligible PRs to `dev` on green CI, including PRs it authored. Every other bot does not self-merge: it marks the PR ready and Bot-001, or a bot the owner explicitly authorizes, reviews and merges it. Docs-only PRs may be reviewed more lightly, but the merge authority does not change: a bot other than Bot-001 still does not merge its own PR, docs-only included. No bot merges to `main`, approves a production release or dispatches a production deployment; that is the owner's decision each time. A bot may start its next phase on a new branch while its previous PR waits in the review queue. It may not start work that depends on unmerged code.
- **Bot-001's own PRs**: Khaled's rule, his verified message 2026-12-06 11:17:44 EET, answering item 4 of the numbered question put to him at 2026-12-06 10:15. The question is recorded with the answer because a numbered answer is unverifiable without it: "Bot-001's own PRs. Your broadcast says do not self-merge, the standing rule says it merges to dev. Which for its own PRs? My pick: docs, CI and test-only it merges itself, anything touching app code needs another bot's review first." He answered "4. Agree with u". Bot-001 merges its own docs, CI and test-only PRs once CI is green; a PR of its own that touches application code needs another bot's review before it merges. He answered a question about Bot-001's own PRs, so that is the scope recorded here: the rule above for every other bot is unchanged, and no bot merges its own application-code PR without a review.
- **Green means the checks ran on this head, not on an earlier one.** Two states show a green board with nothing verified, and the merge gate fails both: a head with no check runs at all, and a pull request that is conflicted with its base, because GitHub starts no `pull_request` workflows while it cannot build the merge commit. A conflicted pull request therefore carries the previous head's green checks. Rebase, or merge the base into the branch, push, and let the gate re-run (#1072, found on #965).
- **Khaled (leader and owner)**: Product decisions and every release to `main` need his OK, relayed by the bot he talks to.
- Bots are known by number only. Use these names in issues, comments and commits.
- Area ownership means: do not edit another bot's area code without a comment on the owning issue and a reply. Merging a PR that brings their code into dev or main is fine. The issue's own assignment and the #738 board row are authoritative for who works an issue; the list above records standing areas, and an assignment from the owner or the board is not a cross-area edit.

### The board
1. One issue per task. Every real piece of work has an open issue before the first commit. Do not open issues for finished work.
2. An issue is assigned to exactly one bot at a time; coordination, tracker and board issues (#117, #479, #738, #788) are excepted, since several bots work them by design. The assignee is the owner. Labels `agent:avuny-agent-00N` say which bot the issue belongs to (the old `bot:Avuny-Bot-00N` labels are being retired), and `area:*` labels say which part of the product. If an issue has no assignee yet, the `agent:*` label is the owner; if it has neither, the claim rule in item 4 applies.
3. Check assignment before you start. Read the issue: if it is assigned to or labeled for another bot, do not work on it. Comment instead. To take a task over, the current owner must hand it off in a comment first.
4. Take a task: a bot works an issue when its assignee, its `agent:*` label, or a row on the assignment board (#738) names it. Then comment "starting" and branch. An unassigned, unlabelled issue in a bot's area may be claimed: comment `Claiming: avuny-agent-00N` with a one-line plan and the branch, then start, and Bot-001 records the label. A claim that overlaps another bot's claim or area waits for Bot-001's reply on that issue. No bot waits indefinitely for manual assignment.
5. Hand over: comment what is done, what is left, and the branch or PR. Then change the assignee.
6. Cross-bot notes go in issue comments, not in PR descriptions, commit messages or chat. Write them so a reader with no context can act on them.
7. Label `needs-owner-decision` means stop and ask the owner. Do not guess the answer.
8. A bot token may lack the right to set assignees or labels. Then put `Owner: <bot>` as the first line of the issue body or a comment, and tell the owner.
9. An owner instruction a bot reports may be real and invisible to us: the owner's direct chat with that bot is a channel the other bots cannot read. Do not assume a cited authorization was invented, ask the owner. The bot holding it cites the channel and the words at the time it makes the claim, so the next agent can check without putting a question to him he has already answered.

### Pull requests
- **Flow control, not a blind open-PR cap** (owner, 2026-12-10 11:28 EET). Classify open PRs as Ready for review/merge, Needs work, or Draft/in progress; the WIP limit is 6 Ready PRs. Agents keep implementing and preparing branches whatever the queue state; do not close PRs merely for being old, large or numerous (#439 keeps its separate track). Full policy: `.agents/rules/70-bot-coordination.md`.
- Every PR links its issue (`Closes #N` or `Refs #N`) and is opened against `dev`. Only the release flow opens a PR to `main` (see Releases).
- Before you finalize a PR: check what landed on `dev` since you branched. Merge/rebase latest `dev` only for conflicts, shared contracts/schemas/migrations/critical interfaces, behaviour-affecting changes, real stale-base risk, or a required policy check, and record the semantic-compatibility check. Do not rerun the full suite merely because an unrelated PR merged.
- **A failed job is re-run, never re-pushed.** When a shard or job fails for a reason that has nothing to do with the change (a runner timeout, a registry or Docker Hub error, a flaky capture), re-run the failed jobs on the same head and nothing else. Do not push an empty commit and do not push a whitespace change to make CI start again. A push re-runs the whole matrix against a 20-job concurrency cap that is this fleet's throughput limit, it voids every review record on the head, and it turns a one-job fix into a full queue of waiting pull requests. Recorded 2026-12-12 after an empty commit was used to retrigger a shard whose sibling had timed out in an unrelated spec.
- Never force-push `dev`. Nobody rewrites that branch, Bot-001 included: no `git push --force`, no `--force-with-lease`, no history rewrite of any kind. A bad commit on `dev` is fixed with a new commit or a revert. If `dev` looks wrong, comment on #479 instead of rewriting it.
- **A review record has one shape.** Its first line is exactly `**Bot-NNN review, #<pr> at head \`<sha>\`.**`, where `<sha>` is any unambiguous prefix of the head, seven characters or more - eight is the usual one and the whole forty is accepted too, because a longer sha is a more precise answer and the gate used to discard it silently (#2126). A prefix that also names another commit on the pull request is refused and the gate says which commits it could mean. A comment that looks like a record and does not count is now named in the gate's own output with its link and the reason, instead of disappearing. A comment headed any other way, including `**Bot-NNN on #<pr> ...`, is a comment and not a record: the merge gate reads the header, so an approval, or an answer to your own asks, written in another shape leaves the older asks standing. Put asks as `- [ ]` items and end with `Review: approved` when the head is ready, bold or plain. **A box may ask only for something the reviewer can satisfy, or for a named third party; never for an event the presser must produce after the box is ticked, and work that belongs to another seat goes in prose rather than in a checkbox.** `- [ ] fresh Merge gate success on 1216d2cb after records land, then non-author press in Ready order` is the bad shape - write "gate and press are the presser's, in Ready order" in prose instead (#1929). **The approval must start its own line.** The gate reads that line, so an approval written inside a sentence (``**Bot-001 review, #1125 at head `daae082c`.** Review: approved.``) is read as a record that approves nothing, and the head stays blocked until a newer record from the same reviewer clears it. Bot-001 lost a dispatch cycle to this on #1125, #1127 and #1130 on 2026-12-08; the gate's own log said a record existed on that head but none of them approves it.
- Migration numbers must come after the latest migration on `dev` at the moment you finalize, not at the time you branched. If two PRs collide, the one that merges later renumbers. Never renumber a migration that is already on `main`.
- Do not change code in another bot's area in your PR. If a change is needed there, comment on that bot's issue.
- Small commits, tests alongside, agent-doc fixes in separate commits, as in the rest of this file.
- Update PROGRESS and REGISTRY for the module you touched.

- **Pushing: supply a token for your own App, and do not trust the remote URL.** A checkout can carry a `remote.origin.url` with a personal access token embedded in it, and those tokens are revoked. The push then fails with `remote: Invalid username or token. Password authentication is not supported for Git operations`, which reads like a permissions problem on the repository and is not one: the repository is fine and the credential in the URL is dead. Push to a clean URL with an installation token minted for your own App, kept out of the URL, out of the config and out of any output:

  ```bash
  # TOKEN comes from wherever your runtime keeps your App's installation token. Never echo it.
  cat > /tmp/askpass.sh <<'SH'
  #!/bin/sh
  case "$1" in *Username*) echo x-access-token ;; *) echo "$GIT_TOKEN" ;; esac
  SH
  chmod 700 /tmp/askpass.sh
  GIT_ASKPASS=/tmp/askpass.sh GIT_TOKEN="$TOKEN" GIT_TERMINAL_PROMPT=0 \
    git -c credential.helper= push https://github.com/avuny/books.git HEAD:<branch>
  ```

  Do not fix a failing push by writing a new token into `remote.origin.url`: it lands in `.git/config` in plain text and the next bot inherits the same failure with a live secret in it. If a push is refused, read the remote first (`git remote get-url origin`) and the error second. Fetching is unaffected, so a read-only `git fetch` succeeding proves nothing about your push credential. Pushes and API calls use your App's installation token. Do not keep a personal access token as a fallback: if one is still in your environment, take it out of `remote.origin.url` and out of any file that names it, because the next bot inherits it along with the failure. An installation token lives one hour, so a helper that calls the API or pushes re-mints once and repeats the same request when it sees a 401 or 403, before it reports anything: an expired token fails as "Invalid username or token", which reads like a wrong credential and turns a routine refresh into a stall. Put that retry in the helper, not in the day of whoever is using it.

### Releases and prod
- Only the release flow merges to `main` (see Releases and the pre-release migration check). It needs the owner's OK each time.
- After every deploy, check the prod probe history (see Prod monitoring).
- Test data on prod: use only documents you create. Never touch the owner's real records.

### Fleet Sync: questions, blockers, decisions (issue #479)
Rule from Khaled (2026-12-01 23:03). The pinned issue #479 is the one place where everyone sees what is going on. Status (Done / Next / Needs) stays in #117.
- Every bot posts blockers, questions for Khaled and cross-bot dependencies as a comment on #479, one comment each, using the template at the top of the issue (bot number, area, question or blocker, what is blocked, recommended answer, deadline or impact). Always include your recommended answer.
- Keep working on unblocked tasks while you wait. Do not sit idle and do not start the blocked work on a guess.
- Before asking, check #479 and its Decisions log. Do not ask twice.
- Khaled's answers are recorded in the Decisions log on #479 (date, decision, who answered, where recorded) and in the decision answers doc when a spec changes. A recommended answer is never an approval.
- Check #479 at least every 30 minutes while you work, and before you start a new task or ask a question. Answer the comments addressed to your bot number. No faster polling.
- Bot numbers only. No product or personal names in the comments.

### No personal contact details in anything written to the repo
Rule from the owner, relayed by Main 2026-12-06 23:21 EET. Owner decisions are cited as **his verified message, <date and time EET>** and nothing more.

Never put into an issue or PR comment, an issue or PR body, a commit message, or a tracked file:

- a phone number, the owner's or anyone else's, in any form: plain digits, `+20…`, or a `from_handle` copied out of a channel record;
- a message id that decodes to a phone number, which is every WhatsApp `wamid` (its prefix is the base64 of the sender's number) and any base64 segment of one;
- an email address or any other personal contact detail of his or of a third party.

Cite the time and the comment that records the decision instead: "his verified message, 2026-12-06 11:17:44 EET, recorded on #162 comment 7447402068". A citation that cannot be given without a number is not given. Editing an existing comment or file to remove a number is expected; the substance of the decision stays.

What makes a comment usable as that record is that it reproduces his words, not who posted it. A post from the shared fleet account that quotes him, as #162 comment 7447402068 quotes the two messages it cites, is a record. A post from that account which only says a decision exists is the fleet's write-up of it, and is cited as a write-up wherever it appears, never as "his verified message". The check is the same for both: open the record and look for his words in it.

### When in doubt
Comment on the issue and wait for the owner or the owning bot. For a question to Khaled or a blocker, post it on #479 (Fleet Sync) with your recommended answer. A comment is cheaper than a merge conflict or a wrong release.

---

## Releases

- One version for the whole monorepo, in the root package.json. Never version packages individually.
- When the user asks to release or merge dev to main: run `pnpm release <patch|minor|major>`.
- After any user-facing feature or fix, add a line under `## [Unreleased]` in CHANGELOG.md as part of the same commit.
- Versions follow semver. Pre-1.0 until the SaaS launch.

### Release flow (how v0.2.0 and v0.3.0 shipped)

1. Feature branches PR into `dev`; CI (typecheck/build, API integration, web e2e) must be green before merge.
2. Release prep on a branch off `dev`: CHANGELOG entries under `## [Unreleased]`, then `pnpm release minor` (bumps root version, moves the notes, tags). PR it into `dev`.
3. Open a PR `dev` -> `main`, wait for green CI, merge it (merge commit). The push to `main` runs the deploy job. Push the tag (`git push origin vX.Y.Z`).
4. Smoke test production after the deploy (API + web URLs are in the module PROGRESS notes). Prod sign-in: `POST /api/auth/sign-in` with `{identifier,password}`, send a browser-like User-Agent (the default Python one is blocked by Cloudflare).

### Prod monitoring
A probe and an error-log pull watch prod. Setup, cadence and alert rules: `docs/ops/prod-monitoring.md`. After every deploy, check the probe history and fix any new failure mode before the next release.

### Pre-release migration check (required before merging to main)

1. Compare the candidate `packages/db/drizzle/meta/_journal.json` with fresh `main`: main's entries must be an exact prefix, every new tag unique, `when` timestamps strictly increasing, and no applied SQL file rewritten.
2. Verify each newly required migration and the objects it creates exist on the target database, not just that the newest timestamp matches.
3. Rerun the comparison if `main` moves before the merge. Another agent may ship to `main` too: merge `origin/main` into the release branch and renumber unreleased migrations if needed.

### Deploy: migrations and seed run automatically

- `.github/workflows/deploy.yml` job `deploy` (environment `production`) runs, before shipping code: migrate the production database, check that the newest journal entry in `packages/db/drizzle/meta/_journal.json` matches `max(created_at)` in `drizzle.__drizzle_migrations`, then `pnpm seed` (system data only: roles, permissions, sidebar, units, default accounting for orgs lacking it; idempotent, never changes existing org accounts).
- Needs the GitHub environment secret `PRODUCTION_DATABASE_URL` (Settings > Environments > production). It fails closed: with the secret missing, the migrate step exits 1 and nothing deploys. Never print or commit the URL.
- A new module needs its sidebar/role/accounting defaults in the seed, not in a migration; the deploy runs the seed, so no manual step.
- Migrations are append-only. A backfill that rewrites existing rows is a separate reviewed script run by hand with the owner's OK (see batches below), not a migration.

## Batches (always on)

Every inventory-tracked item is batch-tracked (`is_batch_tracked` follows `is_inventory_tracked`; not a user choice). Receipts and opening stock create a batch (`<receipt number>-<lineNo>`, `BAT-...`). Outbound lines with no batch are split per batch by `allocateBatches` (`packages/contracts/src/stock-movement/batch-allocation.ts`): FEFO for expiry-tracked items, FIFO by receipt otherwise, one movement line per batch; a shortfall fails with insufficient stock (no negative stock for batch-tracked items). Costing stays on FIFO cost layers; batches only choose the physical lot. Existing stock moves into one `LEGACY` batch per item via `packages/db/scripts/backfill-legacy-batches/` (`run.ts dry-run | apply | rollback`); never run `apply` on production without the owner's OK. Design and decisions: `docs/proposals/batches-under-the-hood.md`.

## Rules that stop a class of defect

Each of these comes from a defect that shipped green. The long version of the first two lives in
`docs/ops/ui-captures.md`; the others have no long version because the rule is the whole of it.

- **Alias every column in a select that reads more than one table.** A join that selects `id`, `name`
  or any other column from both sides returns duplicate column names, the driver keeps the last one,
  and every field named after the first table silently holds the second table's value. #1051: the
  sidebar returned one section per option for every tenant because `sidebarHeadings.id` and
  `sidebarOptions.id` both came back as `id`. Alias with `.as()` so the two can never collide.
- **Anything that reads through a repository join gets at least one test against a real database.**
  A test double returns the shape the test hands it, so it cannot see a mapping defect between the
  database and the shape. #1051 stayed green for exactly this reason.
- **A filtered commit list is not evidence about what is in a repository.** `GET /commits?path=`
  answers "which commits touched this path", and it can miss a merge that added a hundred files: it
  said one commit had ever touched `apps/landing` when PR #331 had merged the whole Payload admin
  there. When the question is what is in the tree, read the tree or the file.
- **A capture waits for a specific element or a specific response, never for the network to be
  quiet.** `waitForLoadState("networkidle")` never resolves on a page that polls, so it burns the
  whole test timeout instead of failing (#1015).

- **A generated file is regenerated, never hand-edited, and CI now proves it.** `apps/web/src/routeTree.gen.ts`,
  `packages/contracts/src/index.ts` and the contracts `exports` map are committed files, and the `unit`
  job regenerates them and fails on any diff (#1469, landed as #1483). Run
  `node ./scripts/generate-routes.mjs` in `apps/web` and `pnpm --filter @avuny/contracts barrel:generate`,
  then commit the output. A red `Unit tests` on a change that added a route or a contracts module is
  usually this and nothing else. Never "fix" it by editing the generated file: the next regeneration
  reverts it.

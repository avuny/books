# Avuny Books

Multi-tenant accounting and inventory app. pnpm + Turborepo monorepo.

## Stack

- **Server** (`apps/server`, `@avuny/books-server`): Hono + `@hono/zod-openapi` REST API. Runs on Cloudflare Workers, or on Node.
- **Web** (`apps/web`, `@avuny/books-web`): React 19 SPA on Vite, TanStack Router and Query, Tailwind 4, Orval-generated API client. English and Arabic.
- **Packages** (`packages/*`): `contracts` (Zod schemas, types and locales shared by server and web), `db` (Drizzle ORM + PostgreSQL, imported only by the server), `ui` (shadcn-style components), `hono`, `zod`, `i18n`, `logger`, `utils`, and shared ESLint and TypeScript configs.

See [AGENTS.md](./AGENTS.md) for architecture rules and conventions, and [docs/](./docs) for feature, testing and frontend notes.

## Requirements

- Node >= 20.19
- pnpm (version pinned in `package.json`)
- Docker, for the integration and e2e test database

## Getting started

```bash
pnpm install
pnpm codegen                            # routes, barrels and schema
pnpm --filter @avuny/db db:migrate      # apply migrations to DATABASE_URL
pnpm seed                               # system data: plans, permissions, sidebar
pnpm --filter @avuny/db seed:geo        # reference data: countries, currencies, timezones, states
pnpm dev                                # runs server and web through turbo
```

The web app needs `VITE_API_URL` set to the API base URL.

The platform console (`apps/platform-web`, talking to `apps/platform-server`) runs with
`pnpm dev:platform`, which starts both apps through turbo so workspace dependencies are
built and the platform OpenAPI spec and generated client (`src/api/`, gitignored) are
produced before Vite starts. Running `pnpm --filter @avuny/platform-web dev` directly
also works once workspace dependencies are built: its `dev`/`build`/`typecheck` scripts
generate the spec and client first, so no manual generation step is needed. (`lint` stays
plain `eslint` — it ignores the generated client, and the lint-budget check runs it without
building dependencies.)

`pnpm seed` does **not** load geo reference data, and nothing else does it for you locally. Without
`seed:geo`, `countries`, `currencies` and `timezones` stay empty, and the create-organisation form
cannot be submitted: its Country combobox opens with no options and State stays disabled until a
country is chosen. `SEED_CITIES=1 pnpm --filter @avuny/db seed:geo` also loads cities, which is off
by default because it is about 150k rows.

## Common commands

| Command | What it does |
| --- | --- |
| `pnpm build` | Build everything |
| `pnpm dev:platform` | Run the platform API (:8788) and platform console (:5174), generating the API client first |
| `pnpm lint` / `pnpm typecheck` / `pnpm format` | Lint, type-check, format |
| `pnpm openapi:generate` then `pnpm api:generate` | Regenerate the OpenAPI spec, then the web API client |
| `pnpm intl:generate` | Regenerate server locale files |
| `pnpm seed` | Seed system data: plans, permissions, sidebar |
| `pnpm --filter @avuny/db seed:geo` | Seed geo reference data: countries, currencies, timezones, states (`SEED_CITIES=1` adds cities) |
| `pnpm test:int` | Server integration tests (starts the test database) |
| `pnpm test:e2e` | Playwright e2e tests (starts the test database) |
| `pnpm test:db:down` | Stop the test database |

## Adding UI components

```bash
pnpm dlx shadcn@latest add button -c apps/web
```

Components land in `packages/ui/src/components`. Import them with:

```tsx
import { Button } from "@workspace/ui/components/button";
```

## Deployment

Deploys run through the GitHub workflow in `.github/workflows/deploy.yml`. Migrations and the seed run automatically, and the deploy stops if the production database secret is missing. Manual deploys:

```bash
pnpm turbo run deploy --filter=@avuny/books-server
pnpm turbo run deploy --filter=@avuny/books-web
```

The web app sends security headers from `apps/web/public/_headers`.

## Releases

`pnpm release` runs `scripts/release.sh`. Changes are listed in [CHANGELOG.md](./CHANGELOG.md).

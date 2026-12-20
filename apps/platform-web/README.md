# @avuny/platform-web

Platform admin web app for Avuny Books. See `AGENTS.md` and `docs/modules/saas-architecture/PLATFORM-ADMIN-SPEC.md`.

```bash
pnpm dev:platform   # from the repo root: platform API on :8788 + console on http://localhost:5174
```

`dev:platform` runs both apps through turbo, so workspace dependencies are built and the
platform OpenAPI spec (`apps/platform-server/openapi/openapi.json`) and the generated
client (`src/api/`, gitignored) are produced before Vite starts — a fresh checkout needs
no manual generation step.

The direct commands work too once workspace dependencies are built, because this package's
`dev`/`build`/`typecheck` scripts generate the spec and client first (`lint` stays plain
`eslint`; it ignores the generated client):

```bash
pnpm --filter @avuny/platform-server dev   # API on :8788
pnpm --filter @avuny/platform-web dev      # http://localhost:5174
```

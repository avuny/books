# UI captures in CI

The UI review rule (2026-12-03, decision logged in #479) says a UI pull request does not merge
without inspected screenshots in English and Arabic, light and dark, desktop and mobile. This is
how those screenshots are produced without a local database, a preview deployment or a deploy
token.

## What runs

`.github/workflows/captures.yml` runs on any pull request that touches `apps/web`,
`apps/platform-web`, either API or `packages`. Each job starts the test database the e2e job
already uses, resets and seeds it, starts the real API and the app, and then runs a capture spec
that signs in, visits every screen a UI PR can change, and screenshots each one in every
combination.

Captures are not assertions, so they live outside `e2e/specs` and run from their own Playwright
config:

| App | Config | Spec | Artifact |
| --- | --- | --- | --- |
| `apps/web` (tenant app) | `apps/web/playwright.captures.config.ts` | `apps/web/e2e/captures/*.capture.ts` | `ui-captures-tenant-app` |

The artifact holds the images plus `index.md`, which lists every file with its screen, locale,
scheme and viewport. Link the artifact from the pull request and name the images you inspected;
"inspected the artifact" with no image named is not a review.

## Adding a screen

Add one entry to `SCREENS` in the capture spec. Keep the path relative to the app root, and take
`orgId` (tenant app) as the argument so the capture can be pointed at the organization it creates.

## Local use

The capture spec needs the test database, so it runs where Docker is available:

```bash
docker compose -f apps/server/docker-compose.test.yml up -d --wait
pnpm --filter "@avuny/books-server^..." build && pnpm --filter @avuny/books-server build
pnpm --filter @avuny/books-web api:generate
pnpm --filter @avuny/books-web e2e:captures
```

The images land in `apps/web/captures/`, which is git-ignored.

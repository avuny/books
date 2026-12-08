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

The back office captures three viewports - 1440, 1280 and 390 - because its admin nav is a single
row that can run out of room between the two desktop widths (#1008), so a capture at one desktop
width would not show a destination being clipped at the other.

The artifact holds the images plus `index.md`, which lists every file with its screen, locale,
scheme and viewport. Link the artifact from the pull request and name the images you inspected;
"inspected the artifact" with no image named is not a review.

## A capture that did not render fails the job

After it navigates, every capture checks two things: that the page is not the app's own not-found
page, and that the URL it landed on is the one it asked for. An entry that names a route that does
not exist, or one that a guard redirects away, fails the job with the screen and the path in the
message instead of saving a picture of an error page and reporting success.

This is not decoration. On 2026-12-07 four of the seven configured screens had no route at all
(`settings/modules` in the tenant app, `/site/settings`, `/site/versions` and `/site/pages` in the
back office), so most of the artifact was the not-found page while every run went green. A
screenshot nobody can trust is worse than no screenshot, because it reads as evidence.

When a capture fails this way, fix the entry: point it at the route that exists, or drop it if the
screen does not exist yet. Do not remove the check to make the job pass.

## Adding a screen

Add one entry to `SCREENS` in the capture spec. Keep the path relative to the app root, and take
`orgId` (tenant app) as the argument so the capture can be pointed at the organization it creates.
The route must exist: a screen that is not there yet cannot be captured, and the job will fail on it
rather than record a blank.

## Local use

The capture spec needs the test database, so it runs where Docker is available:

```bash
docker compose -f apps/server/docker-compose.test.yml up -d --wait
pnpm --filter "@avuny/books-server^..." build && pnpm --filter @avuny/books-server build
pnpm --filter @avuny/books-web api:generate
pnpm --filter @avuny/books-web e2e:captures
```

The images land in `apps/web/captures/`, which is git-ignored.

## A screen whose route is not on the branch

Each pull request captures its own branch's code. A screen that only exists on another branch
captures as `Page not found.` in that PR's artifact, and that is the correct image for that branch:
it is what the route serves there. Do not delete the screen from the list to make the artifact look
tidy, and do not read a 404 as a broken capture. The PR that adds the route gets a real screenshot
of it, because the job runs again on its own head.

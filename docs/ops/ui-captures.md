# UI captures in CI

The UI review rule (2026-12-03, decision logged in #479) says a UI pull request does not merge
without inspected screenshots in English and Arabic, light and dark, desktop and mobile. This is
how those screenshots are produced without a local database, a preview deployment or a deploy
token.

## What runs

`.github/workflows/captures.yml` does not run on every push (#1022). It runs for a pull
request that touches `apps/web`, `apps/platform-web`, either API or `packages` only when
captures are asked for - the `ui-captures` label, a labelled draft marked ready for review,
or a manual dispatch; see "Getting captures for a pull request" below. Each job starts
the test database the e2e job already uses, resets and seeds it, starts the real API and
the app, and then runs a capture spec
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

The artifact holds the `after/` images plus `after/index.md`, which lists every file with its screen, locale,
scheme and viewport. Link the artifact from the pull request and name the images you inspected;
"inspected the artifact" with no image named is not a review.

The tenant matrix is sharded (#1963). In one job the pass measured 23.9 to 41.6 minutes with
no intermediate output, so a slow job and a hung job read the same from outside: twice called
a stall on 2026-12-21. Six shards now run the same group tests in parallel, each on its own
runner and database, and a final `Tenant app screenshots` job merges the partial artifacts
into the one `ui-captures-tenant-app` artifact, writes `after/index.md` judged on the merged
set against `expectedFiles`, verifies the artifact holds only the current-head set (#1319),
uploads it, and only then fails on the recorded completeness verdict. The screens,
combinations and file names are unchanged. Each group logs its start and wall time, and each
routed-screen combination logs its own elapsed time, so the next slow screen is named in the
log instead of guessed at. The back-office job keeps its single-job shape; its capture step
is minutes, not tens of minutes.

## Getting captures for a pull request

Captures do not run on every push. They run when:

- the `ui-captures` label is added to a pull request that is ready for review, or
- a draft that already carries the label is marked ready for review (labelling a draft
  starts nothing, #1605: the ready event captures that head, so it is not captured twice),
  or a labelled pull request is reopened, or
- the workflow is dispatched on the branch: `gh workflow run captures.yml --ref <branch>`.

That is deliberate. Capture runs fired on every push across a dozen open pull
requests, is what filled the Actions queue on 2026-12-08: 19 runs waiting, the oldest stuck for
three hours, and GitHub would not let them be cancelled because they had not started queueing.

## What the reviewer checks

The gate is on the commit, not on the author's word, so nothing depends on somebody remembering a
step:

1. **The head commit being merged carries a successful `UI captures` check.** A push creates a new
   head, and a check that never ran on that head does not appear on it. Captures taken before the
   last push therefore cannot be counted, and they have to be produced again for the new head by
   re-labelling or dispatching.
2. **The artifact for that run is linked in the pull request**, and the reviewer names the images
   they looked at: screen, locale, scheme and viewport, one line each.
3. "Inspected the artifact" with no artifact linked and no image named is not a review.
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

## Current head only - there is no before set (#1319)

The artifact holds one set: `after/`, the pull request's own head, with `index.md` naming every
image. There is no base-commit `before/` pass, and that is deliberate.

The job used to capture both sides in one run. Each pass seeded its own organization, so the two
sides showed different organizations, different ids, different row timestamps and a different
signed-in user. Measured on run 48720009077 (#1310), tenant artifact 16491056926, the same screen
on both sides:

- `before/en-light-desktop-units.png` - header `E2E Org mixl7l5k13a890`, footer user
  `E2E User mixk7hys5a...`
- `after/en-light-desktop-units.png` - the same ten unit rows, header `E2E Org mxjvsc2b66a9f`,
  footer user `E2E User mxjvsv4ca9...`

A pixel comparison between those sides reports a difference on every screen, including screens
the pull request never touched, so the pair could not establish that a screen is unchanged and
claims like "no visual regression" were never something the artifact supported. #1319 removed
the base pass rather than keep an artifact that implies a comparison it cannot make. Pinning the
seed so both sides render the same organization - the change that would make a pixel diff mean
something - was priced in #1321 and is not being built: with no base pass there is no second side
to pin against, and reintroducing one costs a deterministic seed, a fixed clock in the test
server, and a third state for "the seed moved, so this pair is not comparable". If a pixel diff is
ever needed, reopen that work with the third state rather than reviving an unpinned pair. The
evidence is the inspected `after/` set on the exact head, and the reviewer names the images
opened.

Each capture job verifies before uploading that its captures tree holds only `after/`, with an
index and images, and fails otherwise; `.github/scripts/capture-after-only.test.mjs` pins that
shape so a base pass cannot creep back in unnoticed. The two jobs, tenant app and back office,
run on separate runners and each starts its own test database, so the back office's
`test:db:reset` cannot wipe rows out from under the tenant capture while it is still shooting.

## Adding a screen

A screen is declared in one place, `apps/web/e2e/captures/capture-list.ts`, and it takes two
entries there, not one (#1291):

- `SCREENS` - the slug, the `path` (relative to the app root, taking `orgId` for the tenant app so
the capture can be pointed at the organization it creates) and the `ready` selector.
- `GROUP_SCREENS` - which group test photographs it. A screen in `SCREENS` and in no group is never
photographed, and that is not theoretical: #1284 added five screens to a list the groups had
already been written against and the artifact came back forty images short.

A picture that is not a route of its own - a dialog, the same screen on a second record, a
per-role dashboard - goes in `EXTRA_CAPTURES` with its combinations, and the group test that opens
it references that key. Two coverage tests in `apps/web/scripts/capture-coverage.real.test.ts`
fail before a run when either half is missing: every routed screen in exactly one group, and every
key in `EXTRA_CAPTURES` referenced by the capture file.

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

## Waiting for a screen

A capture waits for something specific: an element that only exists once the screen has rendered, or
a response for the request that fills it. It never waits for the network to go quiet.

`waitForLoadState("networkidle")` is the trap. It resolves only when there have been no requests for
500ms, so a screen that polls - a dashboard with a timer, a job status, a live count - never goes
idle, the wait never resolves, and the run does not fail until the whole test timeout expires. That
is how a back-office capture hung for fifteen minutes on `/site/settings` and blocked a pull request
for no reason (#1015).

What to write instead:

- `await page.goto(url, { waitUntil: "load" })`, then wait for the element that proves the screen is
  up, with an explicit timeout (`READY_TIMEOUT_MS` in the capture specs).
- When a screen has a loading state, wait for that state to disappear and then *fail the run* if it
  has not, naming the failed API calls. The back-office spec does this with its `Loading…` gate, and
  that gate is why a broken endpoint now fails in seconds with the endpoint named.
- A capture that needs a specific row or record should seed it through the API first, then wait for
  the element that shows it, rather than photographing whatever the page happens to be holding.

The test timeouts in both `playwright.captures.config.ts` files are ten minutes, which is a backstop
for a slow CI runner, not a budget for a single wait. A wait that needs more than a minute is a
screen that is broken, and the capture should say so.

## Journeys: when a picture is not the evidence

A capture shows one screen in one state. Some changes are about what a flow says as it goes, and no
single image can carry that: #1147 was a confirmation that named a hash moving from X to X on a
draft identical to what was live, and the capture job happily photographed that sentence for weeks
because a screenshot does not read.

`playwright.journey.config.ts` is for those. It drives the same app on the same throw-away test
database as the back-office captures, but it asserts what the screen says at each step instead of
only rendering it, and it writes what it saw into `journeys/index.md` beside a screenshot per step.
The captures job runs it after the capture pass and uploads the record as `ui-journeys-back-office`.

The rule that makes a journey worth having: **every step's wording is asserted.** A journey that
only screenshots each step is a capture with more pictures, and it goes stale the same way.

```bash
docker compose -f apps/server/docker-compose.test.yml up -d --wait
pnpm --filter "@avuny/books-server^..." build && pnpm --filter @avuny/books-server build
pnpm --filter @avuny/platform-server build
pnpm --filter @avuny/books-server test:db:reset && pnpm --filter @avuny/books-server seed:test
pnpm --filter @avuny/platform-web api:generate
pnpm --filter @avuny/platform-web e2e:journeys
```

A job that starts a second app has to generate that app's client too. Every `webServer` entry in a
Playwright config names the web package it starts, and the job running that config must run the
package's `api:generate` before its first Playwright run: the back-office job drives the customer
app for the onboarding journey, and when it generated only the platform client the tenant web could
not compile (`Failed to resolve import "@/api/index"`), so the journey sat on a blank sign-up
screen until its budget expired (#1812). `.github/scripts/capture-api-clients.test.mjs` enforces
this for the capture jobs, so a config that starts a new app fails a unit test naming the missing
step instead of a fifteen-minute journey timeout. The same applies locally: a journey run with
`JOURNEY_TENANT=1` needs `pnpm --filter @avuny/books-web api:generate` beside the platform one.

The record lands in `apps/platform-web/journeys/`, which is git-ignored. In CI the workflow sets
`JOURNEY_OUT_DIR=journeys/after`, so the artifact holds `after/index.md` beside its images.

A journey runs on the test database and nowhere else. Running one against a deployed environment is
a write to real data, so it is not something a bot does on its own initiative.

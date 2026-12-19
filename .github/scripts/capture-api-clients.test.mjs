import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

/**
 * Guard for #1812: a capture job that starts a web app must generate that app's API client first.
 *
 * The back-office job drives the customer app for the #1092 onboarding journey
 * (`playwright.journey.config.ts` starts the tenant web beside the platform web), but the job only
 * ran the platform `api:generate`. The tenant web imports its generated client (`@/api`), so vite
 * answered "Failed to resolve import @/api" and the journey sat on a blank sign-up screen until
 * the fifteen-minute test budget expired - a failure that says nothing about its cause. #1767
 * added the missing step; this test is what stops the next second-app job from repeating it:
 * every `webServer` vite entry in a Playwright config a capture job runs names a web package, and
 * that job must contain the package's `api:generate` step before its first Playwright run.
 */

// The web package a Playwright invocation runs from, and the app directory its config lives in.
const APP_DIRS = {
  "@avuny/books-web": "apps/web",
  "@avuny/platform-web": "apps/platform-web",
}

const workflow = readFileSync(
  new URL("../workflows/captures.yml", import.meta.url),
  "utf8"
)
// Split into job blocks: two-space-indented keys under `jobs:` (same split as
// playwright-runner.test.mjs).
const jobs = workflow.split(/\n(?=  [a-z][a-z0-9-]*:\n)/)

for (const job of jobs) {
  // Every Playwright config this job runs, e.g.
  // `pnpm --filter @avuny/platform-web exec playwright test -c playwright.journey.config.ts`.
  const invocations = [
    ...job.matchAll(
      /pnpm --filter (\S+) exec playwright test -c (\S+\.config\.ts)/g
    ),
  ]
  if (invocations.length === 0) continue
  const name = job.match(/^\s*([a-z][a-z0-9-]*):/)?.[1] ?? "(unknown)"

  // The web packages those configs start: a `webServer` entry that runs vite for a package means
  // that package's generated API client has to exist before the first page loads.
  const started = new Set()
  for (const [, runner, config] of invocations) {
    const dir = APP_DIRS[runner]
    assert.ok(
      dir,
      `captures.yml job ${name} runs Playwright from unknown package ${runner}`
    )
    const source = readFileSync(
      new URL(`../../${dir}/${config}`, import.meta.url),
      "utf8"
    )
    for (const [, pkg] of source.matchAll(/pnpm --filter (\S+) exec vite/g)) {
      started.add(pkg)
    }
  }

  for (const pkg of started) {
    test(`captures.yml job ${name} generates the ${pkg} API client it starts (#1812)`, () => {
      const generate = `pnpm --filter ${pkg} api:generate`
      const firstRun = job.indexOf("exec playwright test")
      const generatedAt = job.indexOf(generate)
      assert.notEqual(
        generatedAt,
        -1,
        `job ${name} starts ${pkg} through a Playwright webServer but never runs \`${generate}\`; ` +
          `the app cannot compile without its generated client (#1812)`
      )
      assert.ok(
        generatedAt < firstRun,
        `job ${name} runs \`${generate}\` only after its first Playwright run; ` +
          `the client must exist before the app it starts serves a page (#1812)`
      )
    })
  }
}

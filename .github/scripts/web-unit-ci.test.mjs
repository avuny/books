import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

/**
 * Guard for #1181: the tenant web app's unit tests must run in CI.
 *
 * `apps/web` defines `test: vitest run`, but for a long time no job invoked it — the web job is
 * Playwright e2e and typecheck/build only compile the test files, so a `.test.ts` under
 * `apps/web/src` read as coverage while proving nothing. This reads the workflow the same way
 * merge-gate.test.mjs does: no copy of the steps to drift from the real ones.
 *
 * The generated client (`src/api`, gitignored) must be generated before the tests run, or every
 * test importing a feature API file fails to resolve `@/api`; the order is part of the guard.
 */
const workflow = readFileSync(
  new URL("../workflows/tests.yml", import.meta.url),
  "utf8"
)

/** The `unit` job's text, from its key to the next top-level job key. */
function unitJob() {
  const start = workflow.indexOf("\n  unit:\n")
  assert.notEqual(start, -1, "tests.yml has no unit job")
  const rest = workflow.slice(start + 1)
  const next = rest.slice(1).search(/\n  [a-z][a-z0-9-]*:\n/)
  return next === -1 ? rest : rest.slice(0, next + 1)
}

test("the unit job generates the web API client, then runs the web unit tests", () => {
  const job = unitJob()
  // Full-line matches: a prefix match would let a future
  // `books-web test:int`/`test:db` step satisfy this guard without
  // running the unit suite.
  const generate = job.search(
    /^\s*- run: pnpm --filter @avuny\/books-web api:generate\s*$/m
  )
  const run = job.search(
    /^\s*- run: pnpm --filter @avuny\/books-web test\s*$/m
  )
  assert.notEqual(generate, -1, "unit job never generates the web API client")
  assert.notEqual(run, -1, "unit job never runs the web unit tests (#1181)")
  assert.ok(generate < run, "api:generate must run before the web unit tests")
})

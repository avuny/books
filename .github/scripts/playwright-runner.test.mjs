import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

/**
 * Guard for #1260: every job that runs `playwright install`/`install-deps` must stay pinned to
 * ubuntu-24.04. On the ubuntu-26.04 runner image the font packages Playwright asks apt for
 * (fonts-unifont, xfonts-cyrillic, fonts-freefont-ttf, ...) have no installation candidate, so
 * provisioning exits 100 before any spec runs and the job reads as a test failure. `ubuntu-latest`
 * hands out whichever image GitHub picks, which is how the flake appeared shard-by-shard.
 */
for (const file of ["tests.yml", "captures.yml"]) {
  const workflow = readFileSync(new URL(`../workflows/${file}`, import.meta.url), "utf8")
  // Split into job blocks: two-space-indented keys under `jobs:`.
  const jobs = workflow.split(/\n(?=  [a-z][a-z0-9-]*:\n)/)
  for (const job of jobs) {
    if (!job.includes("playwright install")) continue
    const name = job.match(/^\s*([a-z][a-z0-9-]*):/)?.[1] ?? "(unknown)"
    test(`${file} job ${name} pins ubuntu-24.04 for playwright install-deps (#1260)`, () => {
      assert.match(job, /^    runs-on: ubuntu-24\.04$/m)
    })
  }
}

/**
 * Guard for #1605: the cache-hit `install-deps` step in the Web e2e job must stay
 * guarded on a library actually being missing. Unguarded, apt set the tail shard's
 * wall in the R1/R2 ready-matrix samples (4.5/5.2 minutes on 1 of 12 shards against
 * 0.2-0.6 for the rest). The cache-miss `install --with-deps` path stays unguarded.
 */
test("tests.yml guards cache-hit playwright install-deps on missing libraries (#1605)", () => {
  const workflow = readFileSync(new URL("../workflows/tests.yml", import.meta.url), "utf8")
  assert.match(workflow, /skipping playwright install-deps \(#1605\)/)
  assert.match(workflow, /ldd "\$chrome"[^\n]*grep -q "not found"/)
  assert.match(
    workflow,
    /if: steps\.pw-cache\.outputs\.cache-hit != 'true'\n\s+run: pnpm --filter @avuny\/books-web exec playwright install --with-deps chromium/,
  )
})

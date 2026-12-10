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

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

/**
 * Guard for #1319: a capture artifact holds only the current-head `after/` set.
 *
 * The jobs used to capture a base-commit `before/` set beside the head set, but each pass
 * seeded its own organization, so the two sides differed on every screen for reasons
 * unrelated to the change and no comparison between them could show a screen unchanged.
 * #1394 made a missing before set fail the job; #1319 removes the base pass outright, and
 * this test replaces that guard: neither job may grow a base pass back, and each job must
 * verify before uploading that its captures tree holds only `after/`, with an index and
 * images, so the artifact cannot silently hold a second set or no set at all.
 */

const workflow = readFileSync(
  new URL("../workflows/captures.yml", import.meta.url),
  "utf8"
)
// Split into job blocks: two-space-indented keys under `jobs:` (same split as
// capture-api-clients.test.mjs).
const jobs = workflow.split(/\n(?=  [a-z][a-z0-9-]*:\n)/)

const EXPECTED = {
  "tenant-app": "apps/web",
  "back-office": "apps/platform-web",
}

test("captures.yml has both capture jobs (#1319)", () => {
  for (const name of Object.keys(EXPECTED)) {
    assert.ok(
      jobs.some((job) => job.trimStart().startsWith(`${name}:`)),
      `captures.yml has no ${name} job, so the after-only guard below would pass vacuously (#1319)`
    )
  }
})

for (const job of jobs) {
  const name = job.match(/^\s*([a-z][a-z0-9-]*):/)?.[1] ?? "(unknown)"
  const app = EXPECTED[name]
  if (!app) continue

  test(`captures.yml job ${name} uploads only the current-head set (#1319)`, () => {
    // No base pass, in any of the shapes it used to take.
    for (const fragment of [
      "Capture the base for comparison",
      "id: base-capture",
      "captures/before",
      "MISSING.md",
      "Fail when the before set is missing",
    ]) {
      assert.ok(
        !job.includes(fragment),
        `job ${name} still contains \`${fragment}\`, so a base-commit before set is back (#1319)`
      )
    }

    // The one pass writes the current-head set, under the naming reviewers already use.
    assert.ok(
      job.includes("CAPTURE_OUT_DIR: captures/after"),
      `job ${name} does not capture into captures/after, so the artifact naming changed (#1319)`
    )

    // The verification exists, rejects anything beside after/ and a missing after set,
    // and runs before the screenshots upload it guards.
    const verifyAt = job.indexOf(
      "Verify the artifact holds only the current-head set"
    )
    assert.notEqual(
      verifyAt,
      -1,
      `job ${name} never verifies its artifact is after-only, so a second set could upload unnoticed (#1319)`
    )
    const verify = job.slice(verifyAt)
    for (const fragment of [
      `find ${app}/captures -mindepth 1 -maxdepth 1 ! -name after`,
      `${app}/captures/after/index.md`,
      `${app}/captures/after/*.png`,
      "exit 1",
    ]) {
      assert.ok(
        verify.includes(fragment),
        `job ${name} after-only verification is missing \`${fragment}\` (#1319)`
      )
    }

    const uploadAt = job.lastIndexOf("uses: actions/upload-artifact@v4")
    assert.ok(
      uploadAt !== -1 && verifyAt < uploadAt,
      `job ${name} verifies after its artifact upload, so the check cannot stop a wrong set shipping (#1319)`
    )
    assert.ok(
      job.includes(`path: ${app}/captures/`),
      `job ${name} does not upload ${app}/captures/, so the verified tree is not the uploaded tree (#1319)`
    )
  })
}

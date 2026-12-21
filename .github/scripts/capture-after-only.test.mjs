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
 * this test replaces that guard: no job may grow a base pass back, and each artifact is
 * verified after-only before it uploads, so it cannot silently hold a second set or no
 * set at all.
 *
 * The tenant set is sharded (#1963): four shard jobs each upload a partial holding only
 * their slice of `after/`, and the `tenant-app` merge job - the check name reviewers read -
 * merges them, verifies the merged tree is after-only before uploading the one artifact,
 * and only then fails on the completeness verdict. The guard pins that wiring too, so the
 * sharding cannot quietly drop the verification or the verdict.
 */

const workflow = readFileSync(
  new URL("../workflows/captures.yml", import.meta.url),
  "utf8"
)
// Split into job blocks: two-space-indented keys under `jobs:` (same split as
// capture-api-clients.test.mjs).
const jobs = workflow.split(/\n(?=  [a-z][a-z0-9-]*:\n)/)
const byName = new Map(
  jobs.map((job) => [job.match(/^\s*([a-z][a-z0-9-]*):/)?.[1], job])
)

const EXPECTED_JOBS = ["tenant-shards", "tenant-app", "back-office"]

test("captures.yml has the shard, merge and back-office jobs (#1319, #1963)", () => {
  for (const name of EXPECTED_JOBS) {
    assert.ok(
      byName.has(name),
      `captures.yml has no ${name} job, so the after-only guard below would pass vacuously (#1319)`
    )
  }
})

for (const name of EXPECTED_JOBS) {
  test(`captures.yml job ${name} has no base pass (#1319)`, () => {
    const job = byName.get(name) ?? ""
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
  })
}

function assertAfterOnlyVerify(job, name, app) {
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
}

test("tenant shards capture only into captures/after and upload partials (#1963)", () => {
  const job = byName.get("tenant-shards") ?? ""
  assert.ok(
    job.includes("CAPTURE_OUT_DIR: captures/after"),
    "tenant-shards does not capture into captures/after, so the artifact naming changed (#1319)"
  )
  assert.ok(
    job.includes(
      '--grep "$(node .github/scripts/capture-shard-plan.mjs --for-shard ${{ matrix.shard }})"'
    ),
    "tenant-shards does not take its groups from the weighted shard plan, so one runner again holds the whole pass (#1963)"
  )
  assert.ok(
    job.includes("name: ui-captures-tenant-after-shard-${{ matrix.shard }}"),
    "tenant-shards does not upload per-shard partials for the merge job (#1963)"
  )
  const verifyAt = job.indexOf(
    "Verify the shard partial holds only the current-head set"
  )
  assert.notEqual(
    verifyAt,
    -1,
    "tenant-shards never verifies its partial is after-only (#1319)"
  )
  assert.ok(
    job
      .slice(verifyAt)
      .includes("find apps/web/captures -mindepth 1 -maxdepth 1 ! -name after"),
    "tenant-shards partial verification does not reject a second set beside after/ (#1319)"
  )
  assert.ok(
    verifyAt < job.lastIndexOf("uses: actions/upload-artifact@v4"),
    "tenant-shards verifies after its partial upload (#1319)"
  )
})

test("the tenant merge job carries the check name, the verification and the verdict (#1963)", () => {
  const job = byName.get("tenant-app") ?? ""
  assert.ok(
    job.includes("name: Tenant app screenshots"),
    "tenant-app no longer carries the check name reviewers and the gate read (#1963)"
  )
  assert.ok(
    job.includes("needs: [tenant-shards]"),
    "tenant-app does not wait for the shards it merges (#1963)"
  )
  assert.ok(
    job.includes("capture-merge.mjs"),
    "tenant-app does not run the merge that writes the index on the merged set (#1963)"
  )
  assertAfterOnlyVerify(job, "tenant-app", "apps/web")
  assert.ok(
    job.includes("name: ui-captures-tenant-app"),
    "tenant-app does not upload the one artifact reviewers open (#1963)"
  )
  const uploadAt = job.lastIndexOf("uses: actions/upload-artifact@v4")
  const verdictAt = job.indexOf("Fail when the merged set is incomplete")
  assert.ok(
    verdictAt > uploadAt,
    "tenant-app runs its completeness verdict before the upload, so failing could cost the images (#1963)"
  )
})

test("back-office uploads only the current-head set (#1319)", () => {
  const job = byName.get("back-office") ?? ""
  assert.ok(
    job.includes("CAPTURE_OUT_DIR: captures/after"),
    "back-office does not capture into captures/after, so the artifact naming changed (#1319)"
  )
  assertAfterOnlyVerify(job, "back-office", "apps/platform-web")
})

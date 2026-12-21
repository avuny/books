import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

/**
 * Guard for #1394: a capture job whose base pass produced no before set must not conclude green.
 *
 * The base step is `continue-on-error` so a broken before set cannot cost the after set, and a
 * `MISSING.md` note in the artifact said so - but the check still reported success on a
 * comparison it never made, and nobody opens the artifact of a green check. The seed half was
 * #1412 (the base worktree seeds the reference data it reads); this pins the verdict half: every
 * job that captures a base ends, after its uploads, with a step that fails the job when a
 * pull-request run produced no before images. A manual dispatch captures no base and a base
 * commit predating the capture config is exempt through the base step's output; neither may be
 * failed, and no other missing-before case may pass.
 */

const workflow = readFileSync(
  new URL("../workflows/captures.yml", import.meta.url),
  "utf8"
)
// Split into job blocks: two-space-indented keys under `jobs:` (same split as
// capture-api-clients.test.mjs).
const jobs = workflow.split(/\n(?=  [a-z][a-z0-9-]*:\n)/)

for (const job of jobs) {
  if (!job.includes("Capture the base for comparison")) continue
  const name = job.match(/^\s*([a-z][a-z0-9-]*):/)?.[1] ?? "(unknown)"

  test(`captures.yml job ${name} fails when the before set is missing (#1394)`, () => {
    // The base step names itself and reports the one legitimate no-before case.
    assert.match(
      job,
      /Capture the base for comparison\n\s+id: base-capture/,
      `job ${name} base step carries no id, so the verdict cannot read its outcome (#1394)`
    )
    assert.ok(
      job.includes('echo "no-base-config=true" >> "$GITHUB_OUTPUT"'),
      `job ${name} never reports a base without a capture config, so the verdict would fail ` +
        `a pull request whose base predates captures (#1394)`
    )

    // The verdict exists, judges only pull-request runs whose base step ran, exempts the
    // no-config base, and fails on a missing index or missing images.
    const verdictAt = job.indexOf("Fail when the before set is missing")
    assert.notEqual(
      verdictAt,
      -1,
      `job ${name} has no missing-before verdict, so an empty before set concludes green (#1394)`
    )
    const verdict = job.slice(verdictAt)
    for (const fragment of [
      "github.event_name == 'pull_request'",
      "steps.base-capture.outcome != 'skipped'",
      "steps.base-capture.outputs.no-base-config != 'true'",
      "captures/before/index.md",
      "captures/before/*.png",
      "exit 1",
    ]) {
      assert.ok(
        verdict.includes(fragment),
        `job ${name} verdict is missing \`${fragment}\` (#1394)`
      )
    }

    // The verdict runs after the screenshots upload, so failing the job cannot cost the
    // after set the reviewer needs.
    const uploadAt = job.lastIndexOf("uses: actions/upload-artifact@v4")
    assert.ok(
      uploadAt !== -1 && verdictAt > uploadAt,
      `job ${name} verdict runs before its artifact upload, so a missing before set would ` +
        `also lose the after set (#1394)`
    )
  })
}

#!/usr/bin/env node
/**
 * The tier decisions the Change tier job makes, in one place (#1344 follow-up, #1605).
 *
 * The matrix has two shapes and they must not be confused:
 *
 * 1. The merging head carries the full matrix. A ready pull request on dev or main, a push to
 *    main, a merge group and a dispatch run every expensive job, browser shards included. The
 *    merge gate still requires every named check successful on that head, and a skipped check is
 *    still only acceptable on the docs tier.
 * 2. Iteration runs the same expensive set without the browser shards. A draft pull request and a
 *    push to dev run unit, typecheck, the schema job, platform integration and the full
 *    integration matrix; only a documentation diff and a test-only diff drop below that.
 *    Undrafting fires `ready_for_review` on the same head, so the browser shards still land on
 *    the head that merges, and the nightly dispatch still runs the full matrix on dev once a day.
 *
 * Why the iteration tier is no longer an "affected" tier (2026-12-24). It used to run only the
 * expensive jobs a diff's paths could plausibly break, so a web or mobile change ran unit tests
 * and typecheck and no integration at all, and a single-module change ran that module's files on
 * one shard. A web change that calls a server endpoint therefore had nothing in the tier that
 * could catch a mismatch between the two surfaces: unit tests and typecheck cannot see it, and
 * the browser suite only runs on the ready head. The same hole was visible live on 2026-12-24,
 * where #2108 (a workflow change carrying one test file) and #2118 (a web component) each ran the
 * reduced set on dev while #2117 (route typing) and #2122 (a gate script) ran the full one - the
 * difference was the path prefix, not the risk. Measured that day on this repository, the full
 * expensive set costs about 47 more runner-minutes than the reduced set on the same head and 1 to
 * 2 minutes of wall clock, because unit tests dominate the wall clock and the integration shards
 * run beside them.
 *
 * So the rule is about the kind of file rather than the area of the tree: a change to the product
 * runs the product's tests, and a change to a document or to a test file does not. Classification
 * still fails safe: a path nobody classified takes the full tier.
 */
import { readFileSync } from "node:fs"
import { fileURLToPath, pathToFileURL } from "node:url"
import { dirname, join } from "node:path"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const docsOnly = /^(docs\/|.*\.md$)/
/** An assertion about the product, not the product: a test file alone never raises the tier. */
const testOnly = /(^|\/)(__tests__|__mocks__)\/|\.(test|spec)\.[cm]?[jt]sx?$/

const FULL = { schema: true, platform: true, integration: "full", integrationFiles: [], integrationExclusive: true }
const NONE = { schema: false, platform: false, integration: "none", integrationFiles: [], integrationExclusive: false }

/**
 * The affected tier for a diff: `full` when the diff can change the product, `none` when it
 * cannot. Only two kinds of diff cannot: a documentation diff and a diff of nothing but test
 * files. The tier exists to exercise the product, and neither of those can change it.
 *
 * Everything else runs the full expensive set - application source, shared packages, contracts,
 * locales, workflows, scripts, root config, and any path nobody classified.
 */
export function affected(files) {
  for (const file of files) {
    if (docsOnly.test(file)) continue
    if (testOnly.test(file)) continue
    return { ...FULL }
  }
  return { ...NONE }
}

export function decide({ event, isDraft, baseRef, refName, files }) {
  const changed = files.filter((f) => f.length > 0)
  const finish = (tier, parts, e2e) => ({
    tier,
    ...parts,
    expensive: parts.schema || parts.platform || parts.integration !== "none",
    // The integration matrix is dynamic because the `matrix` context is not available in a
    // job-level `if`: the full tier expands to all four shards, and `none` never expands
    // because the job condition skips it.
    integrationShards: parts.integration === "full" ? [1, 2, 3, 4] : [1],
    e2e,
  })
  if (event === "pull_request") {
    if (changed.length > 0 && changed.every((f) => docsOnly.test(f))) {
      return finish("docs", NONE, false)
    }
    if (isDraft) return finish("draft", affected(changed), false)
    if (baseRef === "dev" || baseRef === "main") return finish("full", FULL, true)
    // A ready pull request on another base is a stack: full expensive tier, no browser
    // suite, as before.
    return finish("full", FULL, false)
  }
  if (event === "push" && refName === "dev") {
    // The post-merge smoke run. With a diff it runs the affected tier, which is now the full
    // expensive set unless the diff is documentation or test files only; without a diff (a
    // force push, a first push, an unreadable before-sha) it keeps the old fixed smoke set, which
    // is the same set.
    if (changed.length === 0) return finish("dev", FULL, false)
    if (changed.every((f) => docsOnly.test(f))) return finish("dev", NONE, false)
    return finish("dev", affected(changed), false)
  }
  // Push to main, merge group, dispatch: the full matrix, browser suite included.
  return finish("full", FULL, true)
}

/**
 * The scenarios the rule has to keep. A ready head on dev is the one that must never fall to
 * a light tier: that is the head the merge gate reads, and a light ready head is a merge with
 * no full-matrix evidence behind it. The draft and dev scenarios pin both halves of the rule
 * that replaced the affected tier: a source change runs the expensive jobs whatever its path,
 * and only a documentation or test-only diff drops below them.
 */
const SCENARIOS = [
  ["a ready head on dev", { event: "pull_request", isDraft: false, baseRef: "dev", refName: "x", files: ["apps/web/src/a.tsx"] }, { tier: "full", schema: true, platform: true, integration: "full", e2e: true, integrationExclusive: true }],
  ["a ready head on main", { event: "pull_request", isDraft: false, baseRef: "main", refName: "x", files: ["a.ts"] }, { tier: "full", schema: true, platform: true, integration: "full", e2e: true, integrationExclusive: true }],
  ["a ready head on another base", { event: "pull_request", isDraft: false, baseRef: "release", refName: "x", files: ["a.ts"] }, { tier: "full", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  ["a docs-only ready head", { event: "pull_request", isDraft: false, baseRef: "dev", refName: "x", files: ["docs/a.md", "b.md"] }, { tier: "docs", schema: false, platform: false, integration: "none", e2e: false, integrationExclusive: false }],
  // A web component alone: under the old rule it ran unit and typecheck and no integration, so
  // nothing could catch a mismatch with the server it calls. This is the case the rule is for.
  ["a web-component draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["apps/web/src/app/expenses/settlement-source-picker.tsx"] }, { tier: "draft", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  ["a web-only draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["apps/web/src/a.tsx", "packages/ui/src/b.tsx"] }, { tier: "draft", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  ["a single-module draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["apps/server/src/api/modules/party/party.service.ts"] }, { tier: "draft", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  ["a contracts-module draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["packages/contracts/src/party/schemas.ts", "apps/web/src/a.tsx"] }, { tier: "draft", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  ["a locale-only draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["packages/contracts/src/party/locales/en.json"] }, { tier: "draft", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  ["a platform draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["apps/platform-server/src/a.ts"] }, { tier: "draft", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  ["a database draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["packages/db/src/schema/party.ts"] }, { tier: "draft", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  ["a shared-package draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["packages/utils/src/a.ts"] }, { tier: "draft", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  ["a workflow draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: [".github/workflows/tests.yml"] }, { tier: "draft", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  // A test file beside a source file must not dilute the source file.
  ["a draft changing a source file and its test", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["apps/web/src/a.test.tsx", "apps/web/src/a.tsx"] }, { tier: "draft", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  // Test-only diffs stay reduced: the tier's job is to exercise the product, not the test file.
  ["a test-only draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["apps/web/src/a.test.tsx", "apps/server/src/api/modules/party/party.int.test.ts"] }, { tier: "draft", schema: false, platform: false, integration: "none", e2e: false, integrationExclusive: false }],
  ["a test-helper draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["apps/server/src/api/modules/party/__tests__/helpers.ts"] }, { tier: "draft", schema: false, platform: false, integration: "none", e2e: false, integrationExclusive: false }],
  ["a docs-only draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["docs/a.md"] }, { tier: "docs", schema: false, platform: false, integration: "none", e2e: false, integrationExclusive: false }],
  ["a push to main", { event: "push", isDraft: false, baseRef: "", refName: "main", files: [] }, { tier: "full", schema: true, platform: true, integration: "full", e2e: true, integrationExclusive: true }],
  // #2118, merged 2026-12-24, ran this shape reduced and its push had no integration at all.
  ["a web-only push to dev", { event: "push", isDraft: false, baseRef: "", refName: "dev", files: ["apps/web/src/app/admin/organization-tax-section.tsx", "apps/web/src/app/admin/organization-tax-section.test.tsx"] }, { tier: "dev", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  ["a module push to dev", { event: "push", isDraft: false, baseRef: "", refName: "dev", files: ["apps/server/src/api/modules/party/party.service.ts"] }, { tier: "dev", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  ["a test-only push to dev", { event: "push", isDraft: false, baseRef: "", refName: "dev", files: ["apps/server/src/api/modules/party/party.int.test.ts"] }, { tier: "dev", schema: false, platform: false, integration: "none", e2e: false, integrationExclusive: false }],
  ["a docs-only push to dev", { event: "push", isDraft: false, baseRef: "", refName: "dev", files: ["docs/a.md"] }, { tier: "dev", schema: false, platform: false, integration: "none", e2e: false, integrationExclusive: false }],
  ["a push to dev with no diff", { event: "push", isDraft: false, baseRef: "", refName: "dev", files: [] }, { tier: "dev", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  ["a merge group", { event: "merge_group", isDraft: false, baseRef: "", refName: "gh-readonly-queue/main/pr-1", files: [] }, { tier: "full", schema: true, platform: true, integration: "full", e2e: true, integrationExclusive: true }],
  ["a dispatch", { event: "workflow_dispatch", isDraft: false, baseRef: "", refName: "dev", files: [] }, { tier: "full", schema: true, platform: true, integration: "full", e2e: true, integrationExclusive: true }],
]

const WORKFLOWS = join(ROOT, ".github", "workflows")

/**
 * The decision above only reaches the jobs if the workflows still ask for it, so the wiring
 * is checked too: the event that re-runs a head when it is marked ready, each expensive job
 * reading its own output instead of a second copy of the rule, and the merge gate refusing
 * to evaluate comments that cannot carry a review record.
 */
export function check(
  testsYaml = readFileSync(join(WORKFLOWS, "tests.yml"), "utf8"),
  gateYaml = readFileSync(join(WORKFLOWS, "merge-gate.yml"), "utf8"),
  scenarios = SCENARIOS,
) {
  const failures = []
  for (const [label, input, want] of scenarios) {
    const got = decide(input)
    for (const key of ["tier", "schema", "platform", "integration", "e2e", "integrationExclusive"]) {
      if (got[key] !== want[key]) {
        failures.push(`${label}: got ${key}=${got[key]}, want ${key}=${want[key]}`)
      }
    }
    if (want.integration === "subset" && got.integrationFiles.length === 0) {
      failures.push(`${label}: subset tier with no integration files named`)
    }
    if (want.integration !== "subset" && got.integrationFiles.length > 0) {
      failures.push(`${label}: integration files named outside the subset tier`)
    }
    const wantShards = want.integration === "full" ? "1,2,3,4" : "1"
    if (got.integrationShards.join(",") !== wantShards) {
      failures.push(`${label}: got integration shards ${got.integrationShards}, want ${wantShards}`)
    }
  }
  const pullRequest = testsYaml.slice(testsYaml.indexOf("  pull_request:"), testsYaml.indexOf("  merge_group:"))
  if (!pullRequest.includes("ready_for_review")) {
    failures.push("tests.yml: pull_request types no longer include ready_for_review, so undrafting runs nothing and a ready head keeps its draft-time skips")
  }
  for (const [job, output] of [
    ["schema-drift", "schema"],
    ["platform-integration", "platform"],
    ["integration-exclusive", "integration_exclusive"],
    ["e2e", "e2e"],
  ]) {
    const at = testsYaml.indexOf(`\n  ${job}:`)
    const body = at === -1 ? "" : testsYaml.slice(at, at + 4000)
    if (!body.includes(`needs.changes.outputs.${output} == 'true'`)) {
      failures.push(`tests.yml: the ${job} job no longer reads the ${output} output from the Change tier job`)
    }
  }
  const integrationAt = testsYaml.indexOf("\n  integration:")
  const integrationBody = integrationAt === -1 ? "" : testsYaml.slice(integrationAt, integrationAt + 4000)
  if (!integrationBody.includes("needs.changes.outputs.integration")) {
    failures.push("tests.yml: the integration job no longer reads the integration output from the Change tier job")
  }
  if (!integrationBody.includes("fromJSON(needs.changes.outputs.integration_shards)")) {
    failures.push("tests.yml: the integration matrix no longer comes from the tier decision, so a subset run expands to every shard")
  }
  const integrationIf = integrationBody.match(/\n    if: ([^\n]+)/)?.[1] ?? ""
  if (integrationIf.includes("matrix.")) {
    failures.push("tests.yml: the integration job condition reads the matrix context, which GitHub does not provide there and rejects the whole workflow")
  }
  if (!/id: tier[\s\S]{0,2000}node scripts\/ci-tier\.mjs/.test(testsYaml)) {
    failures.push("tests.yml: the Change tier job no longer runs scripts/ci-tier.mjs")
  }
  if (!gateYaml.includes("github.event.issue.pull_request") || !gateYaml.includes("review")) {
    failures.push("merge-gate.yml: the issue_comment filter is gone, so every fleet comment starts a gate evaluation again")
  }
  return failures
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (invokedDirectly) {
  if (process.argv.includes("--check")) {
    const failures = check()
    for (const failure of failures) console.error(failure)
    if (failures.length > 0) process.exit(1)
    console.log(`ci tier: ${SCENARIOS.length} scenarios and the workflow wiring hold`)
  } else {
    const raw = await new Promise((resolve) => {
      let data = ""
      process.stdin.setEncoding("utf8")
      process.stdin.on("data", (chunk) => (data += chunk))
      process.stdin.on("end", () => resolve(data))
    })
    const files = raw.split("\n").map((line) => line.trim()).filter((line) => line.length > 0)
    const got = decide({
      event: process.env.EVENT_NAME ?? "",
      isDraft: (process.env.IS_DRAFT ?? "") === "true",
      baseRef: process.env.BASE_REF ?? "",
      refName: process.env.REF_NAME ?? "",
      files,
    })
    process.stdout.write(
      `tier=${got.tier}\nexpensive=${got.expensive}\nschema=${got.schema}\nplatform=${got.platform}\n` +
        `integration=${got.integration}\nintegration_files=${got.integrationFiles.join(",")}\n` +
        `integration_shards=${JSON.stringify(got.integrationShards)}\n` +
        `integration_exclusive=${got.integrationExclusive}\ne2e=${got.e2e}\n`,
    )
  }
}

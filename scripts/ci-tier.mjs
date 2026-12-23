#!/usr/bin/env node
/**
 * The tier decisions the Change tier job makes, in one place (#1344 follow-up, #1605).
 *
 * The matrix has two shapes and they must not be confused:
 *
 * 1. The merging head carries the full matrix. A ready pull request on dev or main, a push to
 *    main, a merge group and a dispatch run every expensive job, exactly as before this file
 *    learned about affected areas. The merge gate still requires every named check successful
 *    on that head, and a skipped check is still only acceptable on the docs tier.
 * 2. Iteration runs the affected tier. A draft pull request and a push to dev run only the
 *    expensive jobs the diff can plausibly break: a web-only draft runs unit and typecheck, a
 *    single-module draft runs that module's integration files on one shard, a platform draft
 *    runs the platform integration job, a database draft runs the schema job and the full
 *    integration suite. Undrafting fires `ready_for_review` on the same head, so the full
 *    matrix still lands on the head that merges, and the nightly dispatch still runs the full
 *    matrix on dev once a day.
 *
 * Why: measured 2026-12-15, a draft head ran unit, schema, four integration shards and platform
 * integration, then undrafting re-ran all of those on the identical head to add the browser
 * shards, while every dev push ran a fixed seven-job smoke set repeating suites the merged
 * pull request had just run. Median job queue wait was 20 minutes against a 7 minute median
 * job run, so duplicate and low-value jobs are the wall time.
 *
 * Classification fails safe: an unknown path, a shared package, a workflow or root config
 * change, or a contracts module with no matching server module takes the full tier. A path
 * only earns the light tier by being named below.
 *
 * Reads the changed-file list on stdin (one path per line, empty when the event has no diff
 * to classify) and writes GitHub-output lines on stdout. Kept out of the workflow YAML so the
 * rule can be tested by running it rather than by matching strings.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { fileURLToPath, pathToFileURL } from "node:url"
import { dirname, join, relative, sep } from "node:path"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const docsOnly = /^(docs\/|.*\.md$)/

/** Integration test files for one server module, in the shape vitest filters take. */
function integrationFilesForModule(module) {
  const dir = join(ROOT, "apps/server/src/api/modules", module)
  if (!existsSync(dir)) return null
  const found = []
  const walk = (at) => {
    for (const name of readdirSync(at)) {
      const path = join(at, name)
      if (statSync(path).isDirectory()) walk(path)
      else if (name.endsWith(".int.test.ts")) {
        found.push(relative(join(ROOT, "apps/server"), path).split(sep).join("/"))
      }
    }
  }
  walk(dir)
  return found.sort()
}

/**
 * The integration files that must run alone, from the shard plan that already names them.
 * Read here rather than copied, so the tier decision and the shard assignment cannot disagree
 * about which files are exclusive (#1605).
 */
function exclusiveIntegrationFiles() {
  const plan = JSON.parse(readFileSync(join(ROOT, "apps/server/int-shard-plan.json"), "utf8"))
  return new Set(Array.isArray(plan.exclusive) ? plan.exclusive : [])
}

/**
 * The affected tier for a diff: which expensive jobs it can plausibly break. `integration` is
 * `full`, `subset` (the named modules' files, one shard) or `none`. `integrationExclusive`
 * says whether the run-alone files get their own job: always on the full tier, and on the
 * subset tier only when a touched module actually owns one, so a subset run that touches no
 * exclusive file does not pay a whole extra job's setup for nothing.
 */
export function affected(files) {
  let schema = false
  let platform = false
  let full = false
  const modules = new Set()
  const takeFull = () => {
    full = true
    schema = true
    platform = true
  }
  for (const file of files) {
    if (docsOnly.test(file)) continue
    // Surfaces whose proof is unit tests and typecheck while iterating. The browser suite
    // and the full matrix still run on the ready head.
    if (
      /^apps\/(web|landing|mobile|platform-web)\//.test(file) ||
      /^packages\/(ui|sync|i18n|eslint-config|typescript-config)\//.test(file)
    ) {
      continue
    }
    if (/^apps\/platform-server\//.test(file)) {
      platform = true
      continue
    }
    if (/^packages\/db\//.test(file)) {
      // A schema or migration change can break every suite that reads a database.
      takeFull()
      continue
    }
    const serverModule = file.match(/^apps\/server\/src\/api\/modules\/([^/]+)\//)
    if (serverModule) {
      if (serverModule[1] === "shared") takeFull()
      else modules.add(serverModule[1])
      continue
    }
    const contractsModule = file.match(/^packages\/contracts\/src\/([^/]+)\//)
    if (contractsModule) {
      const module = contractsModule[1]
      if (/\/locales\//.test(file)) continue
      if (module === "platform-admin") {
        platform = true
        continue
      }
      if (module === "business-application" || module === "app-catalog") {
        platform = true
        modules.add("business-applications")
        continue
      }
      if (integrationFilesForModule(module) === null) takeFull()
      else modules.add(module)
      continue
    }
    // Anything else - shared packages, server code outside a module, workflows, scripts,
    // root config, a path nobody classified - takes the full tier.
    takeFull()
  }
  if (full) {
    return { schema, platform, integration: "full", integrationFiles: [], integrationExclusive: true }
  }
  const integrationFiles = [...new Set([...modules].flatMap((module) => integrationFilesForModule(module) ?? []))].sort()
  const exclusive = exclusiveIntegrationFiles()
  return {
    schema,
    platform,
    integration: integrationFiles.length > 0 ? "subset" : "none",
    integrationFiles,
    integrationExclusive: integrationFiles.some((file) => exclusive.has(file)),
  }
}

const FULL = { schema: true, platform: true, integration: "full", integrationFiles: [], integrationExclusive: true }
const NONE = { schema: false, platform: false, integration: "none", integrationFiles: [], integrationExclusive: false }

export function decide({ event, isDraft, baseRef, refName, files }) {
  const changed = files.filter((f) => f.length > 0)
  const finish = (tier, parts, e2e) => ({
    tier,
    ...parts,
    expensive: parts.schema || parts.platform || parts.integration !== "none",
    // The integration matrix is dynamic because the `matrix` context is not available in a
    // job-level `if`: full tier expands to all four shards, the affected tier to shard 1
    // alone, and `none` never expands because the job condition skips it.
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
    // The post-merge smoke run. With a diff it runs the affected tier; without one (a force
    // push, a first push, an unreadable before-sha) it keeps the old fixed smoke set, which
    // is the full expensive tier without the browser suite.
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
 * no full-matrix evidence behind it. The draft and dev scenarios are the queue saving, and
 * each names the jobs it still runs so a widening light tier fails here first.
 */
const SCENARIOS = [
  ["a ready head on dev", { event: "pull_request", isDraft: false, baseRef: "dev", refName: "x", files: ["apps/web/src/a.tsx"] }, { tier: "full", schema: true, platform: true, integration: "full", e2e: true, integrationExclusive: true }],
  ["a ready head on main", { event: "pull_request", isDraft: false, baseRef: "main", refName: "x", files: ["a.ts"] }, { tier: "full", schema: true, platform: true, integration: "full", e2e: true, integrationExclusive: true }],
  ["a ready head on another base", { event: "pull_request", isDraft: false, baseRef: "release", refName: "x", files: ["a.ts"] }, { tier: "full", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  ["a docs-only ready head", { event: "pull_request", isDraft: false, baseRef: "dev", refName: "x", files: ["docs/a.md", "b.md"] }, { tier: "docs", schema: false, platform: false, integration: "none", e2e: false, integrationExclusive: false }],
  ["a web-only draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["apps/web/src/a.tsx", "packages/ui/src/b.tsx"] }, { tier: "draft", schema: false, platform: false, integration: "none", e2e: false, integrationExclusive: false }],
  ["a single-module draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["apps/server/src/api/modules/party/party.service.ts"] }, { tier: "draft", schema: false, platform: false, integration: "subset", e2e: false, integrationExclusive: false }],
  ["an exclusive-owning module draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["apps/server/src/api/modules/organization/organization.service.ts"] }, { tier: "draft", schema: false, platform: false, integration: "subset", e2e: false, integrationExclusive: true }],
  ["a contracts-module draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["packages/contracts/src/party/schemas.ts", "apps/web/src/a.tsx"] }, { tier: "draft", schema: false, platform: false, integration: "subset", e2e: false, integrationExclusive: false }],
  ["a locale-only draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["packages/contracts/src/party/locales/en.json"] }, { tier: "draft", schema: false, platform: false, integration: "none", e2e: false, integrationExclusive: false }],
  ["a platform draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["apps/platform-server/src/a.ts"] }, { tier: "draft", schema: false, platform: true, integration: "none", e2e: false, integrationExclusive: false }],
  ["a database draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["packages/db/src/schema/party.ts"] }, { tier: "draft", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  ["a shared-package draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["packages/utils/src/a.ts"] }, { tier: "draft", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  ["a workflow draft", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: [".github/workflows/tests.yml"] }, { tier: "draft", schema: true, platform: true, integration: "full", e2e: false, integrationExclusive: true }],
  ["a push to main", { event: "push", isDraft: false, baseRef: "", refName: "main", files: [] }, { tier: "full", schema: true, platform: true, integration: "full", e2e: true, integrationExclusive: true }],
  ["a web-only push to dev", { event: "push", isDraft: false, baseRef: "", refName: "dev", files: ["apps/web/src/a.tsx"] }, { tier: "dev", schema: false, platform: false, integration: "none", e2e: false, integrationExclusive: false }],
  ["a module push to dev", { event: "push", isDraft: false, baseRef: "", refName: "dev", files: ["apps/server/src/api/modules/party/party.service.ts"] }, { tier: "dev", schema: false, platform: false, integration: "subset", e2e: false, integrationExclusive: false }],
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

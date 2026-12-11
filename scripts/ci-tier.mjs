#!/usr/bin/env node
/**
 * The two decisions the Change tier job makes, in one place (#1344 follow-up, 2026-12-11).
 *
 * 1. `expensive`: is this a code change, or a documentation-only one that may skip the database
 *    and browser suites? Push, merge-group and dispatch events are always code.
 * 2. `e2e`: does the six-shard browser suite have to run on this event? The browser suite is the
 *    expensive half of the matrix and the reason two pull requests fill the twenty-job cap, so on
 *    a pull request it runs once the author has asked for review, and only for a base of dev or
 *    main. A push to main is always full. A push to dev keeps the shape it already had - no
 *    browser suite, `nightly-dev.yml` covers it - and a draft keeps the light tier until it is
 *    marked ready.
 *
 * The property that must survive: the head that merges carries a complete run. Undrafting fires a
 * `ready_for_review` pull_request event on the same head, so the shards land on the head that will
 * merge, and the merge gate reads the newest run per check name, so the ready run supersedes the
 * draft-time skips. `tests.yml` must keep `ready_for_review` in its pull_request types, or no ready
 * head ever gets the shards again; `--check` below fails if that wiring is removed.
 *
 * Reads the changed-file list on stdin (one path per line, empty for a non-pull_request event) and
 * writes GitHub-output lines on stdout. Kept out of the workflow YAML so the rule can be tested by
 * running it rather than by matching strings.
 */
import { readFileSync } from "node:fs"
import { fileURLToPath, pathToFileURL } from "node:url"
import { dirname, join } from "node:path"

const docsOnly = /^(docs\/|.*\.md$)/

export function decide({ event, isDraft, baseRef, refName, files }) {
  if (event !== "pull_request") {
    const e2e = event === "push" ? refName === "main" : true
    return { expensive: true, e2e }
  }
  const changed = files.filter((f) => f.length > 0)
  const expensive = !(changed.length > 0 && changed.every((f) => docsOnly.test(f)))
  const e2e = expensive && !isDraft && (baseRef === "dev" || baseRef === "main")
  return { expensive, e2e }
}

/**
 * The scenarios the rule has to keep. A ready head on dev is the one that must never fall to the
 * light tier: that is the head the merge gate reads, and a light ready head is a merge with no
 * browser evidence behind it.
 */
const SCENARIOS = [
  ["a draft on dev", { event: "pull_request", isDraft: true, baseRef: "dev", refName: "x", files: ["a.ts"] }, { expensive: true, e2e: false }],
  ["a ready head on dev", { event: "pull_request", isDraft: false, baseRef: "dev", refName: "x", files: ["a.ts"] }, { expensive: true, e2e: true }],
  ["a ready head on main", { event: "pull_request", isDraft: false, baseRef: "main", refName: "x", files: ["a.ts"] }, { expensive: true, e2e: true }],
  ["a ready head on another base", { event: "pull_request", isDraft: false, baseRef: "release", refName: "x", files: ["a.ts"] }, { expensive: true, e2e: false }],
  ["a docs-only ready head", { event: "pull_request", isDraft: false, baseRef: "dev", refName: "x", files: ["docs/a.md", "b.md"] }, { expensive: false, e2e: false }],
  ["a push to main", { event: "push", isDraft: false, baseRef: "", refName: "main", files: [] }, { expensive: true, e2e: true }],
  ["a push to dev", { event: "push", isDraft: false, baseRef: "", refName: "dev", files: [] }, { expensive: true, e2e: false }],
  ["a merge group", { event: "merge_group", isDraft: false, baseRef: "", refName: "gh-readonly-queue/main/pr-1", files: [] }, { expensive: true, e2e: true }],
  ["a dispatch", { event: "workflow_dispatch", isDraft: false, baseRef: "", refName: "dev", files: [] }, { expensive: true, e2e: true }],
]

const WORKFLOW = join(dirname(fileURLToPath(import.meta.url)), "..", ".github", "workflows", "tests.yml")

/**
 * The decision above only reaches the browser suite if the workflow still asks for it, so the
 * wiring is checked too: the event that re-runs a head when it is marked ready, and the job that
 * reads this decision instead of keeping a second copy of the rule.
 */
export function check(yaml = readFileSync(WORKFLOW, "utf8"), scenarios = SCENARIOS) {
  const failures = []
  for (const [label, input, want] of scenarios) {
    const got = decide(input)
    if (got.expensive !== want.expensive || got.e2e !== want.e2e) {
      failures.push(`${label}: got expensive=${got.expensive} e2e=${got.e2e}, want expensive=${want.expensive} e2e=${want.e2e}`)
    }
  }
  const pullRequest = yaml.slice(yaml.indexOf("  pull_request:"), yaml.indexOf("  merge_group:"))
  if (!pullRequest.includes("ready_for_review")) {
    failures.push("tests.yml: pull_request types no longer include ready_for_review, so undrafting runs nothing and a ready head keeps its draft-time skips")
  }
  if (!/needs\.changes\.outputs\.e2e == 'true'/.test(yaml)) {
    failures.push("tests.yml: the e2e job no longer reads the e2e output from the Change tier job")
  }
  if (!/id: tier[\s\S]{0,1500}node scripts\/ci-tier\.mjs/.test(yaml)) {
    failures.push("tests.yml: the Change tier job no longer runs scripts/ci-tier.mjs")
  }
  return failures
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (invokedDirectly) {
  if (process.argv.includes("--check")) {
    const failures = check()
    for (const failure of failures) console.error(failure)
    if (failures.length > 0) process.exit(1)
    console.log(`ci tier: ${SCENARIOS.length} scenarios and the tests.yml wiring hold`)
  } else {
    const raw = await new Promise((resolve) => {
      let data = ""
      process.stdin.setEncoding("utf8")
      process.stdin.on("data", (chunk) => (data += chunk))
      process.stdin.on("end", () => resolve(data))
    })
    const files = raw.split("\n").map((line) => line.trim()).filter((line) => line.length > 0)
    const { expensive, e2e } = decide({
      event: process.env.EVENT_NAME ?? "",
      isDraft: (process.env.IS_DRAFT ?? "") === "true",
      baseRef: process.env.BASE_REF ?? "",
      refName: process.env.REF_NAME ?? "",
      files,
    })
    process.stdout.write(`expensive=${expensive}\ne2e=${e2e}\n`)
  }
}

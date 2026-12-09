#!/usr/bin/env node
// Assign the server integration test files to shards by measured duration (#284).
//
// Vitest's own `--shard=N/M` cuts the ordered file list into chunks of equal count. That is fair by
// count and unfair by time: the files here cost between 0.2 s and 226 s, so a split by count leaves
// one shard several minutes ahead of the rest and the job waits for the slowest one.
//
// This script keeps a committed table of per-file durations and hands each shard its own file list,
// longest-first into the emptiest shard, so the shards cost the same.
//
// The last shard is the stateful shard: the six suites in PINNED mutate system-wide plan/feature
// state and always land there, and the workflow runs that shard serially (--no-file-parallelism).
// The remaining files are balanced across the other shards, so a duration change can never
// co-schedule a global-state suite with a document-creating one again (#1153).
//
//   node scripts/int-shard-plan.mjs --check          fail if the table does not match the files on disk
//   node scripts/int-shard-plan.mjs --files 2        print shard 2's test paths, one per line
//   node scripts/int-shard-plan.mjs --table          print the assignment as a table
//   node scripts/int-shard-plan.mjs --write <report.json>...   merge durations from vitest JSON reports
//
// The --check mode is the guard that matters: a new integration file that nobody measured fails the
// job instead of silently never running.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { basename, join, relative, sep } from "node:path"

// The vitest project root: file paths are printed relative to it, which is the same shape the
// positional filters on the command line take.
const ROOT = "apps/server"
const SPECS_DIR = join(ROOT, "src")
const PLAN_FILE = "apps/server/int-shard-plan.json"
const SUFFIX = ".int.test.ts"

// Suites that mutate system-wide plan/feature state (the plan catalogue, plan versions,
// subscriptions, feature switches). They share the catalogue every organization resolves its
// plan against, so they must never be co-scheduled with document-creating suites: a duration
// change once moved them into shard 4 next to supplier-credit-note, and the plan.seed flag swap
// left a window with no default plan in which a new organization's first purchase order was
// refused (PURCHASE_ORDER_LIMIT_REACHED, #1153). They always land in the last shard, which the
// workflow runs serially with --no-file-parallelism.
const PINNED = [
  "src/api/plan.seed.int.test.ts",
  "src/api/plan-version.int.test.ts",
  "src/api/subscription-admin.int.test.ts",
  "src/api/entitlement.recompute.int.test.ts",
  "src/api/feature-switch.int.test.ts",
  "src/api/modules/organization-feature/organization-feature.routes.int.test.ts",
]

const fail = (message) => {
  console.error(message)
  process.exit(1)
}

const readPlan = () => {
  if (!existsSync(PLAN_FILE)) fail(`No shard plan at ${PLAN_FILE}. Run --write with a report first.`)
  const plan = JSON.parse(readFileSync(PLAN_FILE, "utf8"))
  if (!Number.isInteger(plan.shards) || plan.shards < 1) fail(`${PLAN_FILE}: "shards" must be a positive integer`)
  if (!plan.durations || typeof plan.durations !== "object") fail(`${PLAN_FILE}: "durations" must be an object`)
  return plan
}

const walk = (dir, into) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, into)
    else if (name.endsWith(SUFFIX)) into.push(relative(ROOT, path).split(sep).join("/"))
  }
  return into
}

const specsOnDisk = () => walk(SPECS_DIR, []).sort()

// Longest first into the emptiest shard. Ties break on the file name and then the shard index, so
// the same table always produces the same assignment: a shard's file list must not churn between
// runs for no reason. The pinned global-state suites always land in the last shard (the stateful
// shard, run serially); the rest are balanced across the remaining shards.
const assign = (durations, shards) => {
  const loads = Array.from({ length: shards }, () => 0)
  const plan = Array.from({ length: shards }, () => [])
  for (const file of PINNED) {
    if (!(file in durations)) continue
    plan[shards - 1].push(file)
    loads[shards - 1] += durations[file]
  }
  const files = Object.entries(durations)
    .filter(([file]) => !PINNED.includes(file))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  for (const [file, seconds] of files) {
    let target = 0
    for (let i = 1; i < shards - 1; i += 1) if (loads[i] < loads[target]) target = i
    plan[target].push(file)
    loads[target] += seconds
  }
  return { plan, loads }
}

// A vitest JSON report names a file by its absolute path, so both sides are keyed by the path under
// the package root.
const normalize = (path) => {
  const at = path.split(sep).join("/").indexOf(`${ROOT}/`)
  const under = at === -1 ? path : path.split(sep).join("/").slice(at + ROOT.length + 1)
  return under.split(sep).join("/")
}

const mode = process.argv[2]
const plan = mode === "--write" ? null : readPlan()

if (mode === "--check") {
  const disk = specsOnDisk()
  const measured = Object.keys(plan.durations).sort()
  const unmeasured = disk.filter((f) => !(f in plan.durations))
  const stale = measured.filter((f) => !disk.includes(f))
  const missingPinned = PINNED.filter((f) => !disk.includes(f))
  const unmeasuredPinned = PINNED.filter((f) => !(f in plan.durations))
  if (unmeasured.length || stale.length || missingPinned.length || unmeasuredPinned.length) {
    const lines = []
    if (unmeasured.length) lines.push(`Test files with no measured duration:\n  ${unmeasured.join("\n  ")}`)
    if (stale.length) lines.push(`Measured files that no longer exist:\n  ${stale.join("\n  ")}`)
    if (missingPinned.length) lines.push(`Pinned global-state files missing from disk:\n  ${missingPinned.join("\n  ")}`)
    if (unmeasuredPinned.length) lines.push(`Pinned global-state files with no measured duration:\n  ${unmeasuredPinned.join("\n  ")}`)
    lines.push("", `Refresh ${PLAN_FILE} with: node scripts/int-shard-plan.mjs --write <vitest-report.json> ...`)
    fail(lines.join("\n"))
  }
  const { loads } = assign(plan.durations, plan.shards)
  console.log(
    `Shard plan covers ${disk.length} files across ${plan.shards} shards: ` +
      loads.map((s) => `${(s / 60).toFixed(1)}m`).join(" / "),
  )
  process.exit(0)
}

if (mode === "--files") {
  const shard = Number(process.argv[3])
  if (!Number.isInteger(shard) || shard < 1 || shard > plan.shards) fail(`--files needs a shard between 1 and ${plan.shards}`)
  const { plan: assigned } = assign(plan.durations, plan.shards)
  const files = assigned[shard - 1]
  if (!files.length) fail(`Shard ${shard} has no files; the plan is wrong.`)
  console.log(files.join("\n"))
  process.exit(0)
}

if (mode === "--table") {
  const { plan: assigned, loads } = assign(plan.durations, plan.shards)
  for (let i = 0; i < assigned.length; i += 1) {
    console.log(`\nShard ${i + 1}: ${assigned[i].length} files, ${(loads[i] / 60).toFixed(2)} min of tests`)
    for (const file of assigned[i]) console.log(`  ${plan.durations[file].toFixed(1).padStart(7)}s  ${file}`)
  }
  console.log(`\nTotal: ${(loads.reduce((a, b) => a + b, 0) / 60).toFixed(2)} min across ${plan.shards} shards`)
  process.exit(0)
}

if (mode === "--write") {
  const reports = process.argv.slice(3)
  if (!reports.length) fail("--write needs one or more vitest JSON report paths")
  const durations = new Map()
  for (const path of reports) {
    if (!existsSync(path)) fail(`No report at ${path}`)
    const report = JSON.parse(readFileSync(path, "utf8"))
    for (const result of report.testResults ?? []) {
      const file = normalize(result.name ?? "")
      if (!file.endsWith(SUFFIX)) continue
      const assertions = (result.assertionResults ?? []).reduce((sum, a) => sum + (a.duration ?? 0), 0)
      const seconds = assertions > 0 ? assertions / 1000 : ((result.endTime ?? 0) - (result.startTime ?? 0)) / 1000
      durations.set(file, (durations.get(file) ?? 0) + seconds)
    }
  }
  const disk = specsOnDisk()
  const kept = {}
  for (const file of disk) {
    if (!durations.has(file)) fail(`Report has no duration for ${file}; it did not run in these reports.`)
    kept[file] = Number(durations.get(file).toFixed(1))
  }
  // A refresh must not silently drop the stateful shard: keep the shard count the committed plan
  // already carries (5 once the pinned suites have their own shard).
  const shards = existsSync(PLAN_FILE)
    ? JSON.parse(readFileSync(PLAN_FILE, "utf8")).shards ?? 4
    : 4
  const next = {
    shards,
    note:
      "Per-file integration durations in seconds, from vitest JSON reports. " +
      "Refresh with scripts/int-shard-plan.mjs --write.",
    durations: kept,
  }
  writeFileSync(PLAN_FILE, `${JSON.stringify(next, null, 2)}\n`)
  const { loads } = assign(kept, shards)
  console.log(`Wrote ${PLAN_FILE}: ${Object.keys(kept).length} files, shards ${loads.map((s) => (s / 60).toFixed(1) + "m").join(" / ")}`)
  process.exit(0)
}

fail(`Usage: ${basename(process.argv[1])} --check | --files <shard> | --table | --write <report.json>...`)

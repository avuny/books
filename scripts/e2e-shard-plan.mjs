#!/usr/bin/env node
// Assign the e2e specs to shards by measured duration instead of by name (#644).
//
// Playwright's `--shard=N/M` cuts the ordered test list into contiguous chunks of equal test count.
// That is fair by count and unfair by time: the alphabet's first half carries the screenshot
// matrices, so one shard ends up with twice the work of another and the whole job waits for it.
// Measured on run 47696451100 (62 spec files, 68.3 minutes of test time) the four shards held
// 18.2, 27.2, 10.3 and 12.5 minutes of tests, and the job's wall time was the slowest shard plus
// the fixed setup.
//
// This script keeps a committed table of per-spec durations and hands each shard its own file list,
// longest-first into the emptiest shard, so the shards cost the same.
//
//   node scripts/e2e-shard-plan.mjs --check          fail if the table does not match the specs on disk
//   node scripts/e2e-shard-plan.mjs --files 2        print shard 2's spec paths, one per line
//   node scripts/e2e-shard-plan.mjs --table          print the assignment as a table
//   node scripts/e2e-shard-plan.mjs --write <report.json>...   merge durations from Playwright JSON reports
//
// The --check mode is the guard that matters: a new spec file that nobody measured fails the job
// instead of silently never running.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { basename, join } from "node:path"

const SPECS_DIR = "apps/web/e2e/specs"
const PLAN_FILE = "apps/web/e2e/shard-plan.json"
const SUFFIX = ".e2e.ts"

// The JSON reporter writes a spec's file as its path under the config's testDir, which is not always
// the same shape as the path on disk, so both sides are keyed by the spec's file name.
const normalize = (path) => `e2e/specs/${basename(path)}`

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

const specsOnDisk = () =>
  readdirSync(SPECS_DIR)
    .filter((name) => name.endsWith(SUFFIX))
    .map((name) => `e2e/specs/${name}`)
    .sort()

// Longest first into the emptiest shard. Ties break on the file name and then the shard index, so
// the same table always produces the same assignment: a shard's file list must not churn between
// runs for no reason.
const assign = (durations, shards) => {
  const loads = Array.from({ length: shards }, () => 0)
  const plan = Array.from({ length: shards }, () => [])
  const files = Object.entries(durations).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  for (const [file, seconds] of files) {
    let target = 0
    for (let i = 1; i < shards; i += 1) if (loads[i] < loads[target]) target = i
    plan[target].push(file)
    loads[target] += seconds
  }
  return { plan, loads }
}

const walkReport = (suite, parentFile, into) => {
  const suiteFile = suite.file ?? parentFile
  for (const spec of suite.specs ?? []) {
    const file = spec.file ?? suiteFile
    // A retried test keeps every attempt; the last one is what the test really costs.
    const last = (spec.tests ?? []).map((t) => (t.results ?? []).at(-1)).filter(Boolean)
    const seconds = last.reduce((sum, r) => sum + (r.duration ?? 0), 0) / 1000
    if (file) into.set(normalize(file), (into.get(normalize(file)) ?? 0) + seconds)
  }
  for (const child of suite.suites ?? []) walkReport(child, suiteFile, into)
}

const mode = process.argv[2]
const plan = mode === "--write" ? null : readPlan()

if (mode === "--check") {
  const disk = specsOnDisk()
  const measured = Object.keys(plan.durations).sort()
  const unmeasured = disk.filter((f) => !(f in plan.durations))
  const stale = measured.filter((f) => !disk.includes(f))
  if (unmeasured.length || stale.length) {
    const lines = []
    if (unmeasured.length) lines.push(`Spec files with no measured duration:\n  ${unmeasured.join("\n  ")}`)
    if (stale.length) lines.push(`Measured files that no longer exist:\n  ${stale.join("\n  ")}`)
    lines.push("", `Refresh ${PLAN_FILE} with: node scripts/e2e-shard-plan.mjs --write <playwright-report/results.json> ...`)
    fail(lines.join("\n"))
  }
  const { loads } = assign(plan.durations, plan.shards)
  console.log(
    `Shard plan covers ${disk.length} specs across ${plan.shards} shards: ` +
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
  if (!reports.length) fail("--write needs one or more Playwright JSON report paths")
  const durations = new Map()
  for (const path of reports) {
    if (!existsSync(path)) fail(`No report at ${path}`)
    const report = JSON.parse(readFileSync(path, "utf8"))
    for (const suite of report.suites ?? []) walkReport(suite, undefined, durations)
  }
  const disk = specsOnDisk()
  const kept = {}
  for (const file of disk) {
    if (!durations.has(file)) fail(`Report has no duration for ${file}; it did not run in these reports.`)
    kept[file] = Number(durations.get(file).toFixed(1))
  }
  const shards = plan?.shards ?? 4
  const next = { shards, note: "Per-spec e2e durations, seconds, from the Playwright JSON reports. Refresh with scripts/e2e-shard-plan.mjs --write.", durations: kept }
  writeFileSync(PLAN_FILE, `${JSON.stringify(next, null, 2)}\n`)
  const { loads } = assign(kept, shards)
  console.log(`Wrote ${PLAN_FILE}: ${Object.keys(kept).length} specs, shards ${loads.map((s) => (s / 60).toFixed(1) + "m").join(" / ")}`)
  process.exit(0)
}

fail(`Usage: ${basename(process.argv[1])} --check | --files <shard> | --table | --write <report.json>...`)

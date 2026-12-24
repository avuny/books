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
//   node scripts/int-shard-plan.mjs --check          fail if the table does not match the files on disk
//   node scripts/int-shard-plan.mjs --files 2        print shard 2's test paths, one per line
//   node scripts/int-shard-plan.mjs --exclusive      print the files that must run alone, one per line
//   node scripts/int-shard-plan.mjs --table          print the assignment as a table
//   node scripts/int-shard-plan.mjs --write <report.json>...   merge durations from vitest JSON reports
//
// The --check mode is the guard that matters: a new integration file that nobody measured fails the
// job instead of silently never running.
//
// A file can also be listed under "exclusive". It is measured and checked like the rest but assigned
// to no shard: the workflow runs it in its own vitest process, ahead of shard 1's files, where no
// other file is running. That is for files that mutate a committed global the product reads while it
// creates an organization, so a file creating one inside that window comes out with no plan and
// fails for a reason that has nothing to do with it (#1249). Isolation is per job: each shard has its
// own database, so nothing in another shard can see the window.
//
// Being on that list is a judgment, and a judgment is easy to forget when a new file starts writing
// the same global: #1513 was one file added after the fact, and #2039 was three writers of the
// platform-wide new-organization defaults row sharing shard 4, which made the one that asserts on
// that row fail in both directions (a trial where it expected none, and none where it expected a
// trial). So `--check` now reads the files: anything that references the new-organization defaults
// row and is not exclusive fails the job.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { basename, join, relative, sep } from "node:path"

// The vitest project root: file paths are printed relative to it, which is the same shape the
// positional filters on the command line take.
const ROOT = "apps/server"
const SPECS_DIR = join(ROOT, "src")
const PLAN_FILE = "apps/server/int-shard-plan.json"
const SUFFIX = ".int.test.ts"

const fail = (message) => {
  console.error(message)
  process.exit(1)
}

const readPlan = () => {
  if (!existsSync(PLAN_FILE)) fail(`No shard plan at ${PLAN_FILE}. Run --write with a report first.`)
  const plan = JSON.parse(readFileSync(PLAN_FILE, "utf8"))
  if (!Number.isInteger(plan.shards) || plan.shards < 1) fail(`${PLAN_FILE}: "shards" must be a positive integer`)
  if (!plan.durations || typeof plan.durations !== "object") fail(`${PLAN_FILE}: "durations" must be an object`)
  const exclusive = plan.exclusive ?? []
  if (!Array.isArray(exclusive) || exclusive.some((file) => typeof file !== "string"))
    fail(`${PLAN_FILE}: "exclusive" must be an array of test paths`)
  return { ...plan, exclusive }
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

// The platform-wide new-organization defaults row (#1089): one row, read by the creation path, written
// by the admin screen and by any test that needs an organization on a plan other than the shipped one.
// A file that touches it must be exclusive, because it either observes another file's row or removes
// the one another file is about to read (#2039). Matched as the imported constant or the stored key,
// so a file writing the row directly is caught too.
const GLOBAL_DEFAULTS_ROW = /NEW_ORG_DEFAULTS_SETTING_KEY|["']org\.defaults["']/

const writersOfGlobalDefaults = (files) =>
  files.filter((file) => GLOBAL_DEFAULTS_ROW.test(readFileSync(join(ROOT, file), "utf8")))

// Longest first into the emptiest shard. Ties break on the file name and then the shard index, so
// the same table always produces the same assignment: a shard's file list must not churn between
// runs for no reason.
const assign = (durations, shards, exclusive = []) => {
  const alone = new Set(exclusive)
  const loads = Array.from({ length: shards }, () => 0)
  const plan = Array.from({ length: shards }, () => [])
  const files = Object.entries(durations)
    .filter(([file]) => !alone.has(file))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  for (const [file, seconds] of files) {
    let target = 0
    for (let i = 1; i < shards; i += 1) if (loads[i] < loads[target]) target = i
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
  const unlistedAlone = plan.exclusive.filter((f) => !(f in plan.durations))
  const goneAlone = plan.exclusive.filter((f) => !disk.includes(f))
  const globalWriters = writersOfGlobalDefaults(disk)
  const unisolatedWriters = globalWriters.filter((f) => !plan.exclusive.includes(f))
  if (
    unmeasured.length ||
    stale.length ||
    unlistedAlone.length ||
    goneAlone.length ||
    unisolatedWriters.length
  ) {
    const lines = []
    if (unmeasured.length) lines.push(`Test files with no measured duration:\n  ${unmeasured.join("\n  ")}`)
    if (stale.length) lines.push(`Measured files that no longer exist:\n  ${stale.join("\n  ")}`)
    if (unlistedAlone.length) lines.push(`Exclusive files with no measured duration:\n  ${unlistedAlone.join("\n  ")}`)
    if (goneAlone.length) lines.push(`Exclusive files that no longer exist:\n  ${goneAlone.join("\n  ")}`)
    if (unisolatedWriters.length)
      lines.push(
        "Integration files that write the platform-wide new-organization defaults row but are not " +
          `exclusive:\n  ${unisolatedWriters.join("\n  ")}`,
        "A file creating an organization while one of these runs comes out on the other file's plan, " +
          "or on the shipped default when the row is removed mid-test (#2039, #1513, #1249).",
        `Add them to "exclusive" in ${PLAN_FILE}.`,
      )
    lines.push("", `Refresh ${PLAN_FILE} with: node scripts/int-shard-plan.mjs --write <vitest-report.json> ...`)
    fail(lines.join("\n"))
  }
  const { loads } = assign(plan.durations, plan.shards, plan.exclusive)
  console.log(
    `Shard plan covers ${disk.length} files across ${plan.shards} shards: ` +
      loads.map((s) => `${(s / 60).toFixed(1)}m`).join(" / ") +
      (plan.exclusive.length ? `, plus ${plan.exclusive.length} run alone` : "") +
      `, ${globalWriters.length} of them exclusive for the global org.defaults row`,
  )
  process.exit(0)
}

if (mode === "--files") {
  const shard = Number(process.argv[3])
  if (!Number.isInteger(shard) || shard < 1 || shard > plan.shards) fail(`--files needs a shard between 1 and ${plan.shards}`)
  const { plan: assigned } = assign(plan.durations, plan.shards, plan.exclusive)
  const files = assigned[shard - 1]
  if (!files.length) fail(`Shard ${shard} has no files; the plan is wrong.`)
  console.log(files.join("\n"))
  process.exit(0)
}

if (mode === "--exclusive") {
  if (plan.exclusive.length) console.log(plan.exclusive.join("\n"))
  process.exit(0)
}

if (mode === "--table") {
  const { plan: assigned, loads } = assign(plan.durations, plan.shards, plan.exclusive)
  for (let i = 0; i < assigned.length; i += 1) {
    console.log(`\nShard ${i + 1}: ${assigned[i].length} files, ${(loads[i] / 60).toFixed(2)} min of tests`)
    for (const file of assigned[i]) console.log(`  ${plan.durations[file].toFixed(1).padStart(7)}s  ${file}`)
  }
  if (plan.exclusive.length) {
    console.log(`\nRun alone in their own process, on shard 1, before its files:`)
    for (const file of plan.exclusive) console.log(`  ${plan.durations[file].toFixed(1).padStart(7)}s  ${file}`)
  }
  console.log(`\nTotal: ${(loads.reduce((a, b) => a + b, 0) / 60).toFixed(2)} min across ${plan.shards} shards`)
  process.exit(0)
}

if (mode === "--write") {
  // The note is how a reader dates the table, so it is passed in rather than overwritten with a
  // generic sentence: the run id is the whole reason a stale number can be spotted (#1440).
  const argv = process.argv.slice(3)
  const noteArg = argv.find((a) => a.startsWith("--note="))
  const reports = argv.filter((a) => !a.startsWith("--note="))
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
  const shards = plan?.shards ?? 4
  // The durations are rebuilt from the report, the exclusive list is not: it is a judgment about
  // what a file does, not something a run measures, so it carries over untouched.
  const existing = existsSync(PLAN_FILE) ? JSON.parse(readFileSync(PLAN_FILE, "utf8")) : {}
  const exclusive = Array.isArray(existing.exclusive) ? existing.exclusive : []
  const next = {
    shards,
    note:
      noteArg?.slice("--note=".length) ??
      "Per-file integration durations in seconds, from vitest JSON reports. " +
        "Refresh with scripts/int-shard-plan.mjs --write <report.json>... --note=<where they came from>.",
    ...(exclusive.length ? { exclusive } : {}),
    durations: kept,
  }
  writeFileSync(PLAN_FILE, `${JSON.stringify(next, null, 2)}\n`)
  const { loads } = assign(kept, shards)
  console.log(`Wrote ${PLAN_FILE}: ${Object.keys(kept).length} files, shards ${loads.map((s) => (s / 60).toFixed(1) + "m").join(" / ")}`)
  process.exit(0)
}

fail(`Usage: ${basename(process.argv[1])} --check | --files <shard> | --exclusive | --table | --write <report.json>...`)

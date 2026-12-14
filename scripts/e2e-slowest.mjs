#!/usr/bin/env node
// Where the e2e suite's time goes, read from the Playwright JSON reporter (#644).
// Usage: node scripts/e2e-slowest.mjs apps/web/playwright-report/results.json
//
// The suite's own logs only print "N passed (12.0m)", which says nothing about which spec owns the
// minutes. This walks the JSON report and prints the slowest files and tests, and writes the same
// text to the job summary so a shard's cost is visible without downloading the HTML report.
import { appendFileSync, existsSync, readFileSync } from "node:fs"

const file = process.argv[2] ?? "apps/web/playwright-report/results.json"
if (!existsSync(file)) {
  console.log(`No JSON report at ${file}; nothing to summarise.`)
  process.exit(0)
}

const report = JSON.parse(readFileSync(file, "utf8"))
const tests = []

const walk = (suite, parentFile) => {
  const suiteFile = suite.file ?? parentFile
  for (const spec of suite.specs ?? []) {
    // A retried test keeps every attempt; only the last one says how long the test really takes.
    const duration = (spec.tests ?? []).reduce((sum, t) => sum + ((t.results ?? []).at(-1)?.duration ?? 0), 0)
    const failed = (spec.tests ?? []).some((t) => (t.results ?? []).at(-1)?.status === "failed")
    tests.push({ title: spec.title, file: spec.file ?? suiteFile ?? "", line: spec.line ?? 0, duration, failed })
  }
  for (const child of suite.suites ?? []) walk(child, suiteFile)
}
for (const suite of report.suites ?? []) walk(suite, undefined)

const secs = (ms) => (ms / 1000).toFixed(1)
const total = tests.reduce((sum, t) => sum + t.duration, 0)

const byFile = new Map()
for (const t of tests) byFile.set(t.file, (byFile.get(t.file) ?? 0) + t.duration)
const files = [...byFile.entries()].sort((a, b) => b[1] - a[1])

const lines = [`e2e duration summary: ${tests.length} tests, ${secs(total)}s of test time in this shard`, ""]
lines.push("Slowest files:")
for (const [f, ms] of files.slice(0, 10)) lines.push(`  ${secs(ms).padStart(8)}s  ${f}`)
lines.push("", "Slowest tests:")
for (const t of [...tests].sort((a, b) => b.duration - a.duration).slice(0, 15))
  lines.push(`  ${secs(t.duration).padStart(8)}s  ${t.file}:${t.line} > ${t.title}`)
const failed = tests.filter((t) => t.failed).length
if (failed) lines.push("", `Failed tests in this shard: ${failed}`)

const text = lines.join("\n")
console.log(text)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, "```\n" + text + "\n```\n")

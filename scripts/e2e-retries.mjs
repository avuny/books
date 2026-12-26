#!/usr/bin/env node
// A retried test is a red the suite survived, and until now it left no trace (#931).
//
// Playwright's console output prints "1 flaky" and moves on. The retried test's first-attempt error
// survives only inside the JSON report artifact: on 7 Dec the data-import-failures spec failed its
// first attempt on the closing `GET /api/unit/organizations/{orgId}/units` (`support/data-import.ts`),
// passed on the retry, and the shard reported green - so the one occurrence that mattered was never
// read by anyone.
//
// This reads that report and names every test with more than one attempt: the test, its project,
// its shard, and its first-attempt error, as an annotation on the job plus a summary line in the
// step summary.
//
// It asserts nothing, on purpose. A retry is evidence - of an unstable test or an unstable product
// path - and #931 exists to make it visible, not to turn a green shard red on evidence nobody has
// triaged. A check that fails on the thing it is reporting is a gate defect, not a red.
//
// Usage: node scripts/e2e-retries.mjs apps/web/playwright-report/results.json [<shard>/<total>]
// Exit:  always 0. See the paragraph above: this reports, it does not decide.
import { appendFileSync, existsSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"

const file = process.argv[2] ?? "apps/web/playwright-report/results.json"
const shard = process.argv[3] ?? ""
const where = shard ? `shard ${shard}` : "shard unknown"

const oneLine = (text, limit = 400) =>
  String(text ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit)

// GitHub reads `::warning` as an annotation, and it ends the command at a raw newline: a multi-line
// error message would otherwise be swallowed silently, which is the failure mode this step exists to
// end.
//
// The command has two halves with different rules, and they are not interchangeable. The property
// section ends at the first `::` and splits on commas, so a comma in `title=` must be escaped. The
// message after that is data: GitHub decodes only `%25`, `%0D` and `%0A` there, so a `%2C` in the
// message would render literally instead of as the comma it stood for (#2211, caught on #2215).
const escapeData = (text) =>
  String(text ?? "")
    .replace(/%/g, "%25")
    .replace(/\r/g, "%0D")
    .replace(/\n/g, "%0A")

const escapeProperty = (text) => escapeData(text).replace(/,/g, "%2C")

// The report writes each spec's file relative to the project's `rootDir`, which is an absolute
// runner path. An annotation needs a repository path or it does not link to the line it is about.
const repoPath = (report, file) => {
  if (!file || file.startsWith("/")) return file
  const root = report.config?.rootDir
  const workspace = process.env.GITHUB_WORKSPACE
  if (!root || !workspace) return file
  const absolute = join(root, file)
  return absolute.startsWith(workspace + "/") ? relative(workspace, absolute) : absolute
}

const firstError = (test) => {
  const attempt = (test.results ?? [])[0]
  return oneLine(attempt?.error?.message ?? attempt?.errors?.[0]?.message ?? "")
}

const collect = (report) => {
  const retried = []
  let total = 0
  const walk = (suite, parentFile) => {
    const suiteFile = suite.file ?? parentFile
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        total += 1
        const attempts = (test.results ?? []).length
        if (attempts < 2) continue
        const last = (test.results ?? []).at(-1)
        retried.push({
          title: spec.title,
          file: repoPath(report, spec.file ?? suiteFile ?? ""),
          line: spec.line ?? 0,
          project: test.projectName ?? test.projectId ?? "unknown project",
          attempts,
          finalStatus: last?.status ?? "unknown",
          testStatus: test.status ?? "unknown",
          error: firstError(test),
        })
      }
    }
    for (const child of suite.suites ?? []) walk(child, suiteFile)
  }
  for (const suite of report.suites ?? []) walk(suite, undefined)
  return { retried, total }
}

const report = () => {
  if (!existsSync(file)) return { lines: [`e2e retry report (${where}): no JSON report at ${file}; nothing to report.`] }
  let parsed
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"))
  } catch (error) {
    return { lines: [`e2e retry report (${where}): could not read ${file} (${oneLine(error?.message, 200)}); nothing to report.`] }
  }
  const { retried, total } = collect(parsed)
  const lines = [`e2e retry report (${where}): ${total} test(s), ${retried.length} retried`]
  // Playwright's `stats.flaky` counts the tests that failed and then passed on a retry, which is
  // exactly the set this walk should have found. A retried test whose last attempt failed is
  // `unexpected` there, not flaky, so the comparison is against the passed-on-retry subset - that
  // keeps a genuine difference meaningful instead of firing on every retried failure (#2211).
  const flakyInStats = parsed.stats?.flaky
  const flakyInWalk = retried.filter((t) => t.finalStatus === "passed").length
  if (typeof flakyInStats === "number" && flakyInStats !== flakyInWalk) {
    lines.push(
      "",
      `The report's own stats count ${flakyInStats} flaky test(s) and this walk found ${flakyInWalk}, so`,
      "this step is reading a report shape it does not fully understand. Nothing here fails the job, but",
      "the retries below may be incomplete - fix the walk in scripts/e2e-retries.mjs (#931, #2211).",
    )
  }
  if (retried.length === 0) {
    lines.push("", "No test in this report was retried, so no first-attempt failure is hidden behind this shard's green.")
    return { lines, retried }
  }
  lines.push(
    "",
    `Retried tests (${retried.length}) - this shard is green only because a retry covered these:`,
  )
  for (const t of retried) {
    lines.push(
      `  ${t.project}  ${t.file}:${t.line} > ${t.title}`,
      `    attempts: ${t.attempts}, last attempt: ${t.finalStatus} (test status: ${t.testStatus})`,
      `    first attempt: ${t.error || "(the report carries no error message for the first attempt)"}`,
    )
  }
  lines.push(
    "",
    "Nothing here fails the job: a retry is evidence for triage, not a verdict. Name the cause before",
    "the next run, and fix it at the source rather than re-running until it is green (#931).",
  )
  return { lines, retried }
}

const { lines, retried } = report()
const text = lines.join("\n")
console.log(text)

for (const t of retried ?? []) {
  const title = escapeProperty(`retried on ${t.project} (${where}): ${t.title}`)
  const message = escapeData(`first attempt: ${t.error || "no error message in the report"}`)
  console.log(`::warning file=${t.file},line=${t.line},title=${title}::${message}`)
}

if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, "```\n" + text + "\n```\n")

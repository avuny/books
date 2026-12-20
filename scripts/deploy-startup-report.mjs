#!/usr/bin/env node
/**
 * Record what the Worker upload said about startup, and how many times Cloudflare refused it,
 * on the deploy run itself (#1872).
 *
 * Why this exists. On 2026-12-19 the v0.10.0 deploy (run 50529393902, commit 8afa9714) was refused
 * twice at the API Worker upload with Cloudflare's `10021 Script startup exceeded CPU time limit`,
 * and then accepted on a job-level re-run of the same bytes, printing `Worker Startup Time: 683 ms`
 * (job 155917361221). The workflow's in-step retry (#1645) had already failed the same way.
 *
 * The number that decides whether a release can go out was in a job log that expires, and the fact
 * that a run was refused once and then passed left no trace in the run at all. Answering "is the
 * margin thinner than last week" meant downloading logs by hand, which is exactly what I had to do
 * to write #1871 and this issue.
 *
 * What this is NOT. It is not a gate and it must never become one. wrangler's `Worker Startup Time`
 * is not necessarily the measurement Cloudflare's validation takes: today it printed 683 ms on the
 * attempt that SUCCEEDED, while the ceiling figure recorded in #1871 is 363 ms of 400. Two different
 * numbers, two different measurements. So this writes a history and annotates a warning, and it
 * exits 0 whatever it finds - a missing log, an unparseable log, a number over the warning line.
 * The durable signal stays the upload rejection itself, which the deploy step already handles.
 *
 * Usage:
 *   node ./scripts/deploy-startup-report.mjs --worker api --log "$log" [--commit "$GITHUB_SHA"]
 *                                            [--warn-above-ms 600] [--summary-out FILE]
 *
 * Writes a markdown table to $GITHUB_STEP_SUMMARY when that is set (or to --summary-out), and to
 * stdout otherwise. Prints a `::warning::` annotation when the startup figure crosses the warning
 * line or when the log carries a 10021 refusal.
 */

import { appendFileSync, readFileSync } from "node:fs"

/** The wrangler lines we care about, as they actually appear in a deploy log. */
const STARTUP = /Worker Startup Time:\s*([\d.]+)\s*ms/
const UPLOADED = /Uploaded (\S+) \(([\d.]+) sec\)/
const VERSION_ID = /Current Version ID:\s*(\S+)/
// Count refusals the way the deploy step itself decides to retry: by the code. A single refusal
// prints the code once but describes it over two lines, so counting matching lines would report a
// refusal as two. If a future wrangler words it without the code, the phrase still counts once.
const REFUSAL_CODE = /\b10021\b/g
const REFUSAL_PHRASE = /exceeded startup limits|Script startup exceeded CPU time limit/
// A refusal line is the code in an error context, or the code written as a code (`[code: 10021]`).
// Matching the bare number anywhere would count a line that merely mentions it.
const REFUSAL_CONTEXT = /error|fail|exceed|refus|limit|\[code:\s*10021\]/i

/**
 * Pull the facts out of one deploy log.
 *
 * Deliberately tolerant: a log that is empty, truncated, or from a wrangler version that words
 * things differently yields nulls and zeros rather than an exception, because the caller is a
 * release step and this must not be able to break it.
 */
export function parseWranglerLog(text) {
  const lines = String(text ?? "").split("\n")
  let startupMs = null
  const uploads = []
  const versionIds = []
  let refusals = 0
  let phrasedRefusals = 0

  for (const line of lines) {
    const startup = line.match(STARTUP)
    if (startup) {
      // A retried step prints this once per attempt. The last one is the attempt that shipped,
      // and keeping the last is what makes the summary describe the deployed version.
      startupMs = Number(startup[1])
      continue
    }
    const uploaded = line.match(UPLOADED)
    if (uploaded) {
      uploads.push({ name: uploaded[1], seconds: Number(uploaded[2]) })
      continue
    }
    const version = line.match(VERSION_ID)
    if (version) {
      versionIds.push(version[1])
      continue
    }
    const codes = line.match(REFUSAL_CODE)
    if (codes && REFUSAL_CONTEXT.test(line)) refusals += codes.length
    else if (REFUSAL_PHRASE.test(line)) phrasedRefusals += 1
  }

  // A refusal worded without the code is still a refusal, but never double-count the two lines of
  // one refusal that does carry it.
  if (refusals === 0 && phrasedRefusals > 0) refusals = 1

  return { startupMs, uploads, versionIds, refusals }
}

/**
 * The markdown table for the run summary. One row per fact, plus the two caveats that make the
 * numbers readable months later: where the figure came from, and that it is not the gate.
 */
export function renderSummary({ worker, commit, parsed, warnAboveMs }) {
  const { startupMs, uploads, versionIds, refusals } = parsed
  const rows = []
  rows.push(`| Worker | ${worker ?? "unknown"} |`)
  rows.push(`| Commit | ${commit ? `\`${commit}\`` : "not given"} |`)
  rows.push(`| Worker Startup Time | ${startupMs === null ? "not printed by this log" : `${startupMs} ms`} |`)
  rows.push(`| Uploads in this log | ${uploads.length ? uploads.map((u) => `${u.name} (${u.seconds} sec)`).join(", ") : "none"} |`)
  rows.push(`| Version IDs | ${versionIds.length ? versionIds.map((v) => `\`${v}\``).join(", ") : "none"} |`)
  rows.push(`| 10021 refusals | ${refusals} |`)

  const notes = [
    "",
    `_Startup figure read from wrangler's own output. It is not the measurement Cloudflare's validation takes_` +
      `_ (see #1871: 363 ms of a 400 ms limit, against 683 ms printed on a successful attempt), so this row is a_` +
      `_ history and a leading indicator, never a gate. Warning line: ${warnAboveMs} ms._`,
  ]

  return [`### Worker startup — ${worker ?? "unknown"}`, "", "| | |", "| --- | --- |", ...rows, ...notes, ""].join("\n")
}

/** One line for the run annotations, or null when there is nothing worth saying. */
export function warningFor({ worker, parsed, warnAboveMs }) {
  const { startupMs, refusals } = parsed
  if (refusals > 0) {
    return `Cloudflare refused the ${worker} Worker upload with 10021 ${refusals} time(s) in this log. The deploy ${startupMs === null ? "printed no startup figure" : `reported ${startupMs} ms of startup`} (#1872, #1871).`
  }
  if (startupMs !== null && startupMs > warnAboveMs) {
    return `${worker} Worker startup printed ${startupMs} ms, above the ${warnAboveMs} ms warning line (#1872, #1871). Not a failure - a thin margin worth looking at.`
  }
  return null
}

function parseArgs(argv) {
  const args = { worker: "unknown", log: null, commit: null, warnAboveMs: 600, summaryOut: null }
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i]
    const value = argv[i + 1]
    if (flag === "--worker") args.worker = value
    else if (flag === "--log") args.log = value
    else if (flag === "--commit") args.commit = value
    else if (flag === "--warn-above-ms") args.warnAboveMs = Number(value)
    else if (flag === "--summary-out") args.summaryOut = value
  }
  return args
}

function main() {
  const args = parseArgs(process.argv.slice(2))

  let text = ""
  if (args.log) {
    try {
      text = readFileSync(args.log, "utf8")
    } catch {
      text = ""
    }
  }

  const parsed = parseWranglerLog(text)
  const summary = renderSummary({ worker: args.worker, commit: args.commit, parsed, warnAboveMs: args.warnAboveMs })

  const target = args.summaryOut ?? process.env.GITHUB_STEP_SUMMARY
  if (target) {
    try {
      appendFileSync(target, summary)
    } catch {
      process.stdout.write(summary)
    }
  } else {
    process.stdout.write(summary)
  }

  const warning = warningFor({ worker: args.worker, parsed, warnAboveMs: args.warnAboveMs })
  if (warning) process.stdout.write(`::warning::${warning}\n`)

  // Never a gate (#1872): whatever this read, the deploy step's own status is the verdict.
  process.exit(0)
}

if (import.meta.url === `file://${process.argv[1]}`) main()

#!/usr/bin/env node
/**
 * Rollout result: expected versus active Worker version ids, next to the migration journal (#1907).
 *
 * Why this exists. On 2026-12-19 a deploy run applied its migrations, had its API Worker upload
 * refused, and still showed a green smoke row because the previous Worker kept serving. Nothing in
 * the run compared what it meant to ship with what Cloudflare was actually serving, so answering
 * "which version is live?" took a separate read-only workflow. This makes that comparison part of
 * every deploy run and fails the job when active != expected.
 *
 * Read-only by construction: the only Cloudflare call is
 * `GET /accounts/{account_id}/workers/scripts/{script}/deployments`. No rollback, no promotion,
 * no production write. It does not replace the smoke checks; it answers a different question.
 *
 * Usage:
 *   node ./scripts/deploy-rollout-result.mjs \
 *     --worker hono-worker-api --log "$RUNNER_TEMP/deploy-api.log" \
 *     --worker avuny-books-web --log "$RUNNER_TEMP/deploy-web.log" \
 *     [--journal packages/db/drizzle/meta/_journal.json] \
 *     [--attempts 12] [--interval-ms 5000]
 *
 * Expected ids come from each wrangler deploy log's last `Current Version ID:` line, so on the
 * API step's 10021 retry the second upload's id is the expected one. A missing log or a log with
 * no version id is a mismatch (expected: not captured), never a pass: that is exactly the refused
 * upload this exists to name. The token comes from the environment only.
 */
import { appendFileSync, readFileSync } from "node:fs"

const API_BASE = "https://api.cloudflare.com/client/v4"
const VERSION_ID = /Current Version ID:\s*(\S+)/g
export const DEFAULT_JOURNAL = "packages/db/drizzle/meta/_journal.json"

/** Last version id a wrangler deploy log reports, or null. Last wins: a retry supersedes. */
export function expectedVersionId(logText) {
  let last = null
  for (const match of String(logText ?? "").matchAll(VERSION_ID)) last = match[1]
  return last
}

/**
 * The version id serving 100% in the newest deployment, or null.
 *
 * Only the newest deployment counts. Scanning older deployments for a 100% version would report
 * a superseded version as active during a split rollout, which is the opposite of the truth.
 * Accepts both `result.deployments` and a bare `result` array, and `version_id` or `id` on a
 * version entry, so a Cloudflare shape tweak degrades to a named mismatch rather than a crash.
 */
export function activeVersionId(payload) {
  const result = payload?.result ?? payload
  const deployments = Array.isArray(result) ? result : Array.isArray(result?.deployments) ? result.deployments : []
  const newest = deployments[0]
  const versions = Array.isArray(newest?.versions) ? newest.versions : []
  const full = versions.find((version) => Number(version?.percentage) === 100)
  const id = full?.version_id ?? full?.id
  return typeof id === "string" && id.length > 0 ? id : null
}

/** Last entry of the drizzle migration journal, or null when it cannot be read. */
export function lastJournalEntry(journalText) {
  try {
    const entries = JSON.parse(journalText)?.entries
    if (!Array.isArray(entries) || entries.length === 0) return null
    const last = entries[entries.length - 1]
    return { tag: typeof last?.tag === "string" ? last.tag : "unknown", when: Number(last?.when) || null }
  } catch {
    return null
  }
}

/** Rows plus the verdict. A row matches only when both ids exist and are equal. */
export function evaluate(rows) {
  const evaluated = rows.map((row) => ({
    ...row,
    match: Boolean(row.expected && row.active && row.expected === row.active),
  }))
  return { rows: evaluated, ok: evaluated.length > 0 && evaluated.every((row) => row.match) }
}

/** The one block printed on the run: table, journal line, verdict. */
export function renderResult({ rows, journal, attempts }) {
  const lines = [
    "### Rollout result — expected vs active Worker versions (#1907)",
    "",
    "| worker | expected version id | active version id | match |",
    "| --- | --- | --- | --- |",
  ]
  for (const row of rows) {
    lines.push(
      `| \`${row.worker}\` | ${row.expected ? `\`${row.expected}\`` : "not captured (no version id in the deploy log)"} | ` +
        `${row.active ? `\`${row.active}\`` : "none at 100% (or unreadable)"} | ${row.match ? "yes" : "**no**"} |`
    )
  }
  lines.push("")
  lines.push(
    journal
      ? `Last migration journal entry: \`${journal.tag}\`${journal.when ? ` (${new Date(journal.when).toISOString()})` : ""} — the migrate step verified it applied before the Workers deployed, so an old Worker above is serving against this schema.`
      : "Last migration journal entry: could not be read."
  )
  const ok = rows.length > 0 && rows.every((row) => row.match)
  lines.push(
    ok
      ? `\nRollout ok: every Worker is serving the version this run uploaded (checked over ${attempts} attempt(s)).`
      : `\nRollout mismatch after ${attempts} attempt(s): at least one Worker is not serving the version this run uploaded. Read-only check — nothing was rolled back or promoted.`
  )
  lines.push("")
  return lines.join("\n")
}

/** Reads one Worker's active version id. Throws on HTTP/API failure; the poll decides retry. */
export async function fetchActiveVersionId({ accountId, token, worker, fetchImpl = fetch, apiBase = API_BASE }) {
  const url = `${apiBase}/accounts/${encodeURIComponent(accountId)}/workers/scripts/${encodeURIComponent(worker)}/deployments`
  const res = await fetchImpl(url, { headers: { Authorization: `Bearer ${token}` } })
  const text = await res.text()
  if (!res.ok) throw new Error(`cannot read deployments of Worker ${worker} (HTTP ${res.status})`)
  let body
  try {
    body = JSON.parse(text)
  } catch {
    throw new Error(`Cloudflare returned a body that is not JSON for Worker ${worker}`)
  }
  if (body?.success === false) {
    const detail = Array.isArray(body.errors) && body.errors.length ? `: ${body.errors.map((e) => e?.message ?? "unknown").join("; ")}` : ""
    throw new Error(`Cloudflare refused the deployments request for Worker ${worker}${detail}`)
  }
  return activeVersionId(body)
}

/**
 * Bounded poll: Cloudflare propagation can lag a few seconds, so re-read until every row matches
 * or the attempts run out. A fetch error is a non-matching attempt, not an early exit, and the
 * last error per Worker is kept for the report.
 */
export async function pollRollout({ workers, fetchActive, attempts = 12, intervalMs = 5000, sleep }) {
  const wait = sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
  let rows = workers.map((worker) => ({ ...worker, active: null, error: null }))
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    rows = []
    for (const worker of workers) {
      try {
        rows.push({ ...worker, active: await fetchActive(worker.worker), error: null })
      } catch (error) {
        rows.push({ ...worker, active: null, error: error.message })
      }
    }
    const { rows: evaluated, ok } = evaluate(rows)
    if (ok || attempt === attempts) return { rows: evaluated, ok, attemptsUsed: attempt }
    await wait(intervalMs)
  }
  return { rows: evaluate(rows).rows, ok: false, attemptsUsed: attempts }
}

function parseArgs(argv) {
  const args = {
    workers: [],
    journal: DEFAULT_JOURNAL,
    attempts: 12,
    intervalMs: 5000,
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
    token: process.env.CLOUDFLARE_API_TOKEN,
  }
  let pending = null
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i]
    const value = argv[i + 1]
    if (flag === "--worker" && value) { pending = { worker: value, log: null }; args.workers.push(pending); i += 1 }
    else if (flag === "--log" && value) {
      if (!pending) throw new Error("--log must follow a --worker")
      pending.log = value; i += 1
    } else if (flag === "--journal" && value) { args.journal = value; i += 1 }
    else if (flag === "--attempts" && value) { args.attempts = Number(value); i += 1 }
    else if (flag === "--interval-ms" && value) { args.intervalMs = Number(value); i += 1 }
    else throw new Error(`unknown argument: ${flag}`)
  }
  if (args.workers.length === 0) throw new Error("at least one --worker/--log pair is required; an empty check must not pass")
  if (!Number.isInteger(args.attempts) || args.attempts < 1) throw new Error("--attempts must be a positive integer")
  if (!Number.isFinite(args.intervalMs) || args.intervalMs < 0) throw new Error("--interval-ms must be a non-negative number")
  return args
}

async function main(argv) {
  const args = parseArgs(argv)
  if (!args.accountId) throw new Error("CLOUDFLARE_ACCOUNT_ID is not set")
  if (!args.token) throw new Error("CLOUDFLARE_API_TOKEN is not set")

  const workers = args.workers.map(({ worker, log }) => {
    let text = ""
    if (log) {
      try { text = readFileSync(log, "utf8") } catch { text = "" }
    }
    return { worker, expected: expectedVersionId(text) }
  })

  let journal = null
  try { journal = lastJournalEntry(readFileSync(args.journal, "utf8")) } catch { journal = null }

  const { rows, ok, attemptsUsed } = await pollRollout({
    workers,
    attempts: args.attempts,
    intervalMs: args.intervalMs,
    fetchActive: (worker) => fetchActiveVersionId({ accountId: args.accountId, token: args.token, worker }),
  })

  const report = renderResult({ rows, journal, attempts: attemptsUsed })
  process.stdout.write(report)
  if (process.env.GITHUB_STEP_SUMMARY) {
    try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, report) } catch { /* stdout already carries it */ }
  }
  for (const row of rows) {
    if (row.error) process.stdout.write(`::error::${row.error}\n`)
    else if (!row.match) {
      process.stdout.write(
        `::error::Worker ${row.worker} active version ${row.active ?? "none at 100%"} does not match expected ${row.expected ?? "not captured"} (#1907)\n`
      )
    }
  }
  return ok ? 0 : 1
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((error) => {
      console.error(`::error::${error.message}`)
      process.exit(1)
    })
}

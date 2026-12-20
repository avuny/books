#!/usr/bin/env node
/**
 * Deploy boot guard: a version that fails its health check does not keep serving (#1543).
 *
 * The 2026-12-14 outage: a broken Worker version was promoted, the deploy step failed, the
 * smoke job was skipped, and production served 500s for hours. #1586 made the smoke job run
 * on failure (detection) and #1907 reports expected vs active versions (evidence), but
 * neither undoes a promotion. This closes criterion 1 of #1543, the Actions path:
 *
 *   snapshot  BEFORE anything deploys: record each Worker's active (100%) version id to a
 *             JSON file in $RUNNER_TEMP. Fails closed: if the previous id cannot be read,
 *             the deploy stops before promotion, because a rollback target guessed later
 *             is worse than no deploy.
 *   guard     AFTER the Worker deploy steps, under `always()` in the deploy job, where the
 *             previous ids, the new ids (from the deploy logs) and the health URLs are all
 *             known in one place. For each Worker: poll its health URL; healthy passes.
 *             Unhealthy rolls back ONLY when every fact lines up — a previous id was
 *             recorded, the new id differs from it, and Cloudflare says the new id is the
 *             one serving at 100%. The rollback is one deployment-create call putting the
 *             previous id back at 100%, then the active id and health are re-verified.
 *             Any other shape (previous unknown, active is not the new version, rollback
 *             refused, previous version still unhealthy) fails loud with both ids in the
 *             log and rolls nothing back blind.
 *
 * A guard that rolled back, or could not, exits non-zero: the run must say production was
 * put back (or could not be), never render as a clean deploy. A healthy pass exits zero.
 * When no new version id was captured (upload refused before promotion) and health is
 * green, the guard passes — the failed deploy step already reddened the run, and the
 * previous version demonstrably still serves.
 *
 * Scope is the Actions path only. A secret saved from the Cloudflare dashboard runs no
 * workflow, so nothing here sees it; that is criterion 2 of #1543 and its alert-only vs
 * auto-revert default is the owner's decision, not this script's.
 *
 * Usage:
 *   node ./scripts/deploy-boot-guard.mjs snapshot --out "$RUNNER_TEMP/deploy-previous-versions.json" \
 *     --worker hono-worker-api --worker avuny-books-web
 *   node ./scripts/deploy-boot-guard.mjs guard --snapshot "$RUNNER_TEMP/deploy-previous-versions.json" \
 *     --worker hono-worker-api --log "$RUNNER_TEMP/deploy-api.log" --health-url "$API_URL/api/health" \
 *     --worker avuny-books-web --log "$RUNNER_TEMP/deploy-web.log" --health-url "$WEB_URL/"
 *
 * The token comes from the environment only. Rollback needs Workers Scripts Write, which
 * the deploy token already holds (it uploads versions); no new credential.
 */
import { appendFileSync, readFileSync, writeFileSync } from "node:fs"
import { expectedVersionId, fetchActiveVersionId } from "./deploy-rollout-result.mjs"

const API_BASE = "https://api.cloudflare.com/client/v4"

/** Pure decision: what the guard may do for one Worker, from facts alone. */
export function decide({ previous, expected, active, healthy }) {
  if (healthy) return { action: "pass", reason: "health check green" }
  if (!expected) return { action: "fail", reason: "health check red and no new version id was captured; nothing to roll back from, previous version may not be serving" }
  if (!previous) return { action: "fail", reason: "health check red and no previous version id was recorded; refusing to guess a rollback target" }
  if (expected === previous) return { action: "fail", reason: "health check red but the deployed version is the previous version; rolling back to itself changes nothing" }
  if (active !== expected) return { action: "fail", reason: `health check red but the active version is ${active ?? "none at 100%"}, not the version this run deployed; refusing to roll back a version this run did not promote` }
  return { action: "rollback", reason: "health check red and the version this run deployed is serving; restoring the previous version" }
}

/** Poll a health URL until HTTP 200 or the attempts run out. Returns the last status seen. */
export async function pollHealth({ url, fetchImpl = fetch, attempts = 6, intervalMs = 5000, sleep }) {
  const wait = sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
  let status = null
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const res = await fetchImpl(url, { redirect: "manual" })
      status = res.status
      if (status === 200) return { healthy: true, status, attemptsUsed: attempt }
    } catch {
      status = null
    }
    if (attempt < attempts) await wait(intervalMs)
  }
  return { healthy: false, status, attemptsUsed: attempts }
}

/**
 * Put `versionId` back at 100% for one Worker: POST deployments with the percentage
 * strategy (Cloudflare API, Create Worker Deployment). Throws on HTTP/API failure.
 */
export async function rollbackToVersion({ accountId, token, worker, versionId, fetchImpl = fetch, apiBase = API_BASE }) {
  const url = `${apiBase}/accounts/${encodeURIComponent(accountId)}/workers/scripts/${encodeURIComponent(worker)}/deployments`
  const res = await fetchImpl(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ strategy: "percentage", versions: [{ version_id: versionId, percentage: 100 }] }),
  })
  const text = await res.text()
  let body = null
  try { body = JSON.parse(text) } catch { /* handled below */ }
  if (!res.ok || body?.success === false) {
    const detail = Array.isArray(body?.errors) && body.errors.length
      ? `: ${body.errors.map((e) => e?.message ?? "unknown").join("; ")}`
      : ""
    throw new Error(`rollback of Worker ${worker} to version ${versionId} was refused (HTTP ${res.status})${detail}`)
  }
  return body?.result ?? null
}

/** Snapshot mode: previous active id per Worker, or throw — fail closed before promotion. */
export async function snapshotPrevious({ workers, fetchActive }) {
  const previous = {}
  for (const worker of workers) {
    const active = await fetchActive(worker)
    if (!active) throw new Error(`no version serving at 100% for Worker ${worker}; refusing to deploy without a recorded rollback target (#1543)`)
    previous[worker] = active
  }
  return previous
}

/**
 * Guard mode for every Worker. Dependencies are injected so the decision paths are unit
 * tested with fakes; nothing here runs against production from a test.
 * Returns { ok, rows } — ok only when every Worker passed healthy with no rollback.
 */
export async function runGuard({ workers, fetchActive, checkHealth, rollback, attempts = 6, intervalMs = 5000, sleep }) {
  const rows = []
  for (const { worker, previous, expected, healthUrl } of workers) {
    const health = await checkHealth(healthUrl)
    let active = null
    let activeError = null
    if (!health.healthy && expected && previous && expected !== previous) {
      try { active = await fetchActive(worker) } catch (error) { activeError = error.message }
    }
    const decision = activeError
      ? { action: "fail", reason: `health check red and the active version could not be read (${activeError}); refusing to roll back blind` }
      : decide({ previous, expected, active, healthy: health.healthy })
    const row = { worker, previous, expected, active, healthStatus: health.status, ...decision, restored: null }
    if (decision.action === "rollback") {
      try {
        await rollback(worker, previous)
        // Re-verify: the previous id must actually be serving and healthy, or the run
        // says so instead of claiming a restore that did not happen.
        let restoredActive = null
        const wait = sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
        for (let attempt = 1; attempt <= attempts; attempt += 1) {
          try { restoredActive = await fetchActive(worker) } catch { restoredActive = null }
          if (restoredActive === previous) break
          if (attempt < attempts) await wait(intervalMs)
        }
        const restoredHealth = restoredActive === previous ? await checkHealth(healthUrl) : { healthy: false, status: null }
        row.restored = { active: restoredActive, healthy: restoredHealth.healthy, healthStatus: restoredHealth.status }
        row.action = restoredActive === previous && restoredHealth.healthy ? "rolled-back" : "rollback-unverified"
        row.reason = row.action === "rolled-back"
          ? `rolled back to previous version ${previous}; it is serving at 100% and health is green`
          : `rollback to ${previous} was accepted but verification failed (active: ${restoredActive ?? "none at 100%"}, health: ${restoredHealth.status ?? "unreachable"}); production needs a human now`
      } catch (error) {
        row.action = "rollback-failed"
        row.reason = error.message
      }
    }
    rows.push(row)
  }
  return { ok: rows.length > 0 && rows.every((row) => row.action === "pass"), rows }
}

/** The block printed on the run: both ids per Worker and what the guard did. */
export function renderGuard(rows) {
  const lines = [
    "### Deploy boot guard — health check and rollback (#1543)",
    "",
    "| worker | previous version id | deployed version id | health | action |",
    "| --- | --- | --- | --- | --- |",
  ]
  for (const row of rows) {
    lines.push(
      `| \`${row.worker}\` | ${row.previous ? `\`${row.previous}\`` : "not recorded"} | ` +
        `${row.expected ? `\`${row.expected}\`` : "not captured"} | ${row.healthStatus ?? "unreachable"} | ${row.action} |`
    )
  }
  lines.push("")
  for (const row of rows) lines.push(`- \`${row.worker}\`: ${row.reason}`)
  lines.push("")
  return lines.join("\n")
}

function parseArgs(argv) {
  const [mode, ...rest] = argv
  if (mode !== "snapshot" && mode !== "guard") throw new Error("first argument must be snapshot or guard")
  const args = {
    mode,
    workers: [],
    out: null,
    snapshot: null,
    attempts: 6,
    intervalMs: 5000,
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
    token: process.env.CLOUDFLARE_API_TOKEN,
  }
  let pending = null
  for (let i = 0; i < rest.length; i += 1) {
    const flag = rest[i]
    const value = rest[i + 1]
    if (flag === "--worker" && value) { pending = { worker: value, log: null, healthUrl: null }; args.workers.push(pending); i += 1 }
    else if (flag === "--log" && value) {
      if (!pending) throw new Error("--log must follow a --worker")
      pending.log = value; i += 1
    } else if (flag === "--health-url" && value) {
      if (!pending) throw new Error("--health-url must follow a --worker")
      pending.healthUrl = value; i += 1
    } else if (flag === "--out" && value) { args.out = value; i += 1 }
    else if (flag === "--snapshot" && value) { args.snapshot = value; i += 1 }
    else if (flag === "--attempts" && value) { args.attempts = Number(value); i += 1 }
    else if (flag === "--interval-ms" && value) { args.intervalMs = Number(value); i += 1 }
    else throw new Error(`unknown argument: ${flag}`)
  }
  if (args.workers.length === 0) throw new Error("at least one --worker is required; an empty guard must not pass")
  if (mode === "snapshot" && !args.out) throw new Error("snapshot requires --out")
  if (mode === "guard") {
    if (!args.snapshot) throw new Error("guard requires --snapshot")
    for (const { worker, log, healthUrl } of args.workers) {
      if (!log || !healthUrl) throw new Error(`guard requires --log and --health-url for Worker ${worker}`)
    }
  }
  if (!Number.isInteger(args.attempts) || args.attempts < 1) throw new Error("--attempts must be a positive integer")
  if (!Number.isFinite(args.intervalMs) || args.intervalMs < 0) throw new Error("--interval-ms must be a non-negative number")
  return args
}

async function main(argv) {
  const args = parseArgs(argv)
  if (!args.accountId) throw new Error("CLOUDFLARE_ACCOUNT_ID is not set")
  if (!args.token) throw new Error("CLOUDFLARE_API_TOKEN is not set")
  const fetchActive = (worker) => fetchActiveVersionId({ accountId: args.accountId, token: args.token, worker })

  if (args.mode === "snapshot") {
    const previous = await snapshotPrevious({ workers: args.workers.map(({ worker }) => worker), fetchActive })
    writeFileSync(args.out, `${JSON.stringify(previous, null, 2)}\n`)
    for (const [worker, id] of Object.entries(previous)) {
      process.stdout.write(`Previous version recorded for ${worker}: ${id} (#1543)\n`)
    }
    return 0
  }

  let snapshot = {}
  try { snapshot = JSON.parse(readFileSync(args.snapshot, "utf8")) } catch { snapshot = {} }
  const workers = args.workers.map(({ worker, log, healthUrl }) => {
    let text = ""
    try { text = readFileSync(log, "utf8") } catch { text = "" }
    return { worker, previous: snapshot[worker] ?? null, expected: expectedVersionId(text), healthUrl }
  })
  const { ok, rows } = await runGuard({
    workers,
    fetchActive,
    attempts: args.attempts,
    intervalMs: args.intervalMs,
    checkHealth: (url) => pollHealth({ url, attempts: args.attempts, intervalMs: args.intervalMs }),
    rollback: (worker, versionId) => rollbackToVersion({ accountId: args.accountId, token: args.token, worker, versionId }),
  })
  const report = renderGuard(rows)
  process.stdout.write(report)
  if (process.env.GITHUB_STEP_SUMMARY) {
    try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, report) } catch { /* stdout already carries it */ }
  }
  for (const row of rows) {
    if (row.action !== "pass") {
      process.stdout.write(`::error::Worker ${row.worker} boot guard: ${row.action} — ${row.reason} (previous ${row.previous ?? "not recorded"}, deployed ${row.expected ?? "not captured"}) (#1543)\n`)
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

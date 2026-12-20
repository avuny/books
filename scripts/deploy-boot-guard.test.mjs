import assert from "node:assert/strict"
import test from "node:test"

import { decide, pollHealth, renderGuard, rollbackToVersion, runGuard, snapshotPrevious } from "./deploy-boot-guard.mjs"

const PREV = "11111111-1111-4111-8111-111111111111"
const NEW = "22222222-2222-4222-8222-222222222222"
const OTHER = "33333333-3333-4333-8333-333333333333"
const noSleep = async () => {}

test("decide: healthy passes whatever the ids are", () => {
  assert.equal(decide({ previous: PREV, expected: NEW, active: NEW, healthy: true }).action, "pass")
  assert.equal(decide({ previous: null, expected: null, active: null, healthy: true }).action, "pass")
})

test("decide: unhealthy with the new version serving rolls back to the recorded previous", () => {
  const d = decide({ previous: PREV, expected: NEW, active: NEW, healthy: false })
  assert.equal(d.action, "rollback")
})

test("decide: unhealthy never rolls back blind", () => {
  // No new id captured: nothing this run promoted can be named.
  assert.equal(decide({ previous: PREV, expected: null, active: PREV, healthy: false }).action, "fail")
  // No previous recorded: a guessed target is worse than a loud failure.
  assert.equal(decide({ previous: null, expected: NEW, active: NEW, healthy: false }).action, "fail")
  // Same id: rolling back to itself changes nothing.
  assert.equal(decide({ previous: NEW, expected: NEW, active: NEW, healthy: false }).action, "fail")
  // Active is someone else's version: this run did not promote what is serving.
  assert.equal(decide({ previous: PREV, expected: NEW, active: OTHER, healthy: false }).action, "fail")
  assert.equal(decide({ previous: PREV, expected: NEW, active: null, healthy: false }).action, "fail")
})

test("snapshotPrevious records the active id per Worker and fails closed on a missing one", async () => {
  const ok = await snapshotPrevious({ workers: ["api", "web"], fetchActive: async (w) => (w === "api" ? PREV : NEW) })
  assert.deepEqual(ok, { api: PREV, web: NEW })
  await assert.rejects(
    snapshotPrevious({ workers: ["api"], fetchActive: async () => null }),
    /refusing to deploy without a recorded rollback target/
  )
})

test("pollHealth returns on the first 200 and reports the last status otherwise", async () => {
  let calls = 0
  const flaky = async () => ({ status: ++calls < 3 ? 500 : 200 })
  assert.deepEqual(await pollHealth({ url: "https://x/health", fetchImpl: flaky, attempts: 6, sleep: noSleep }),
    { healthy: true, status: 200, attemptsUsed: 3 })
  const down = async () => ({ status: 503 })
  assert.deepEqual(await pollHealth({ url: "https://x/health", fetchImpl: down, attempts: 2, sleep: noSleep }),
    { healthy: false, status: 503, attemptsUsed: 2 })
  const unreachable = async () => { throw new Error("boom") }
  assert.equal((await pollHealth({ url: "https://x/health", fetchImpl: unreachable, attempts: 1, sleep: noSleep })).status, null)
})

test("rollbackToVersion posts the percentage deployment for the previous id", async () => {
  let seen = null
  const fetchImpl = async (url, init) => {
    seen = { url, init }
    return { ok: true, status: 200, text: async () => JSON.stringify({ success: true, result: { id: "dep-1" } }) }
  }
  await rollbackToVersion({ accountId: "acct", token: "tok", worker: "hono-worker-api", versionId: PREV, fetchImpl })
  assert.equal(seen.url, "https://api.cloudflare.com/client/v4/accounts/acct/workers/scripts/hono-worker-api/deployments")
  assert.equal(seen.init.method, "POST")
  assert.deepEqual(JSON.parse(seen.init.body), { strategy: "percentage", versions: [{ version_id: PREV, percentage: 100 }] })
})

test("rollbackToVersion throws with the Cloudflare detail on refusal", async () => {
  const fetchImpl = async () => ({
    ok: false,
    status: 403,
    text: async () => JSON.stringify({ success: false, errors: [{ message: "not allowed" }] }),
  })
  await assert.rejects(
    rollbackToVersion({ accountId: "acct", token: "tok", worker: "api", versionId: PREV, fetchImpl }),
    /refused \(HTTP 403\): not allowed/
  )
})

function guardDeps({ health, active, rollbackImpl }) {
  const calls = { rollback: [] }
  return {
    calls,
    deps: {
      fetchActive: async () => (typeof active === "function" ? active() : active),
      checkHealth: async () => (typeof health === "function" ? health() : health),
      rollback: async (worker, versionId) => { calls.rollback.push([worker, versionId]); if (rollbackImpl) await rollbackImpl(worker, versionId) },
      attempts: 2,
      intervalMs: 0,
      sleep: noSleep,
    },
  }
}

const workerRow = { worker: "hono-worker-api", previous: PREV, expected: NEW, healthUrl: "https://api/health" }

test("runGuard: healthy deploy passes and never rolls back", async () => {
  const { calls, deps } = guardDeps({ health: { healthy: true, status: 200 }, active: NEW })
  const { ok, rows } = await runGuard({ workers: [workerRow], ...deps })
  assert.equal(ok, true)
  assert.equal(rows[0].action, "pass")
  assert.deepEqual(calls.rollback, [])
})

test("runGuard: unhealthy new version is rolled back, re-verified, and still fails the run", async () => {
  let healthCalls = 0
  let activeId = NEW
  const { calls, deps } = guardDeps({
    health: () => (++healthCalls === 1 ? { healthy: false, status: 500 } : { healthy: true, status: 200 }),
    active: () => activeId,
    rollbackImpl: async () => { activeId = PREV },
  })
  const { ok, rows } = await runGuard({ workers: [workerRow], ...deps })
  assert.equal(ok, false)
  assert.equal(rows[0].action, "rolled-back")
  assert.deepEqual(calls.rollback, [["hono-worker-api", PREV]])
  assert.match(rows[0].reason, new RegExp(`previous version ${PREV}`))
})

test("runGuard: rollback accepted but previous version not serving is unverified, not claimed", async () => {
  const { deps } = guardDeps({ health: { healthy: false, status: 500 }, active: NEW })
  const { ok, rows } = await runGuard({ workers: [workerRow], ...deps })
  assert.equal(ok, false)
  assert.equal(rows[0].action, "rollback-unverified")
})

test("runGuard: refused rollback fails loud with the refusal", async () => {
  const { deps } = guardDeps({
    health: { healthy: false, status: 500 },
    active: NEW,
    rollbackImpl: async () => { throw new Error("rollback refused (HTTP 403)") },
  })
  const { rows } = await runGuard({ workers: [workerRow], ...deps })
  assert.equal(rows[0].action, "rollback-failed")
  assert.match(rows[0].reason, /403/)
})

test("runGuard: unhealthy with another version serving rolls nothing back", async () => {
  const { calls, deps } = guardDeps({ health: { healthy: false, status: 500 }, active: OTHER })
  const { ok, rows } = await runGuard({ workers: [workerRow], ...deps })
  assert.equal(ok, false)
  assert.equal(rows[0].action, "fail")
  assert.deepEqual(calls.rollback, [])
})

test("runGuard: unreadable active version refuses a blind rollback", async () => {
  const { calls, deps } = guardDeps({ health: { healthy: false, status: 500 }, active: NEW })
  deps.fetchActive = async () => { throw new Error("HTTP 500") }
  const { rows } = await runGuard({ workers: [workerRow], ...deps })
  assert.equal(rows[0].action, "fail")
  assert.match(rows[0].reason, /refusing to roll back blind/)
  assert.deepEqual(calls.rollback, [])
})

test("renderGuard names both ids and the action per Worker", () => {
  const text = renderGuard([{ worker: "api", previous: PREV, expected: NEW, healthStatus: 500, action: "rolled-back", reason: "done" }])
  assert.match(text, new RegExp(PREV))
  assert.match(text, new RegExp(NEW))
  assert.match(text, /rolled-back/)
})

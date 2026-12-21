import assert from "node:assert/strict"
import test from "node:test"

import {
  activeVersionId,
  evaluate,
  expectedVersionId,
  fetchActiveVersionId,
  lastJournalEntry,
  pollRollout,
  renderResult,
} from "./deploy-rollout-result.mjs"

const API_ID = "6369ff2f-1e3e-49c2-a888-eef50d669ce7"
const OLD_ID = "524b45fa-9bff-44aa-8ce8-881fbf85b554"

test("expected id is the last version id in the log, so a retry supersedes", () => {
  const log = [
    `Current Version ID: ${OLD_ID}`,
    "A request to the Cloudflare API failed. [code: 10021]",
    `Current Version ID: ${API_ID}`,
  ].join("\n")
  assert.equal(expectedVersionId(log), API_ID)
})

test("a refused upload with no version id yields null, never a pass", () => {
  assert.equal(expectedVersionId("error [code: 10021] Script startup exceeded CPU time limit"), null)
  assert.equal(expectedVersionId(""), null)
  assert.equal(expectedVersionId(null), null)
})

test("active id is the 100% version of the newest deployment only", () => {
  const payload = {
    success: true,
    result: {
      deployments: [
        { id: "d2", versions: [{ version_id: API_ID, percentage: 100 }] },
        { id: "d1", versions: [{ version_id: OLD_ID, percentage: 100 }] },
      ],
    },
  }
  assert.equal(activeVersionId(payload), API_ID)
})

test("a split newest deployment has no active id, even if an older one was at 100%", () => {
  const payload = {
    result: {
      deployments: [
        { versions: [{ version_id: API_ID, percentage: 50 }, { version_id: OLD_ID, percentage: 50 }] },
        { versions: [{ version_id: OLD_ID, percentage: 100 }] },
      ],
    },
  }
  assert.equal(activeVersionId(payload), null)
  assert.equal(activeVersionId({ result: { deployments: [] } }), null)
  assert.equal(activeVersionId(null), null)
})

test("evaluate matches only when both ids exist and are equal", () => {
  const { rows, ok } = evaluate([
    { worker: "hono-worker-api", expected: API_ID, active: API_ID },
    { worker: "avuny-books-web", expected: null, active: OLD_ID },
    { worker: "avuny-platform-api", expected: API_ID, active: OLD_ID },
  ])
  assert.deepEqual(rows.map((row) => row.match), [true, false, false])
  assert.equal(ok, false)
  assert.equal(evaluate([]).ok, false)
})

test("last journal entry reads tag and timestamp, tolerates junk", () => {
  const journal = JSON.stringify({ entries: [{ tag: "0001_first", when: 1 }, { tag: "0099_last", when: 1766000000000 }] })
  assert.deepEqual(lastJournalEntry(journal), { tag: "0099_last", when: 1766000000000 })
  assert.equal(lastJournalEntry("not json"), null)
  assert.equal(lastJournalEntry(JSON.stringify({ entries: [] })), null)
})

test("render names old Worker, new schema in one block", () => {
  const { rows } = evaluate([{ worker: "hono-worker-api", expected: API_ID, active: OLD_ID }])
  const report = renderResult({ rows, journal: { tag: "0099_last", when: 1766000000000 }, attempts: 12 })
  assert.match(report, /\| `hono-worker-api` \|/)
  assert.match(report, /\*\*no\*\*/)
  assert.match(report, /0099_last/)
  assert.match(report, /Rollout mismatch/)
})

test("poll re-reads through propagation lag and stops on match", async () => {
  let calls = 0
  const { rows, ok, attemptsUsed } = await pollRollout({
    workers: [{ worker: "hono-worker-api", expected: API_ID }],
    attempts: 5,
    intervalMs: 0,
    sleep: async () => {},
    fetchActive: async () => (++calls < 3 ? OLD_ID : API_ID),
  })
  assert.equal(ok, true)
  assert.equal(attemptsUsed, 3)
  assert.equal(rows[0].match, true)
})

test("poll exhausts attempts on a persistent mismatch and on fetch errors", async () => {
  const mismatch = await pollRollout({
    workers: [{ worker: "hono-worker-api", expected: API_ID }],
    attempts: 3,
    intervalMs: 0,
    sleep: async () => {},
    fetchActive: async () => OLD_ID,
  })
  assert.equal(mismatch.ok, false)
  assert.equal(mismatch.attemptsUsed, 3)

  const unreadable = await pollRollout({
    workers: [{ worker: "hono-worker-api", expected: API_ID }],
    attempts: 2,
    intervalMs: 0,
    sleep: async () => {},
    fetchActive: async () => { throw new Error("HTTP 403") },
  })
  assert.equal(unreadable.ok, false)
  assert.equal(unreadable.rows[0].error, "HTTP 403")
})

test("fetchActiveVersionId reads the deployments endpoint and fails loud on HTTP errors", async () => {
  let seenUrl = null
  const id = await fetchActiveVersionId({
    accountId: "acct",
    token: "secret-token",
    worker: "hono-worker-api",
    fetchImpl: async (url, init) => {
      seenUrl = url
      assert.equal(init.headers.Authorization, "Bearer secret-token")
      return {
        ok: true,
        text: async () => JSON.stringify({ success: true, result: { deployments: [{ versions: [{ version_id: API_ID, percentage: 100 }] }] } }),
      }
    },
  })
  assert.equal(id, API_ID)
  assert.equal(seenUrl, "https://api.cloudflare.com/client/v4/accounts/acct/workers/scripts/hono-worker-api/deployments")

  await assert.rejects(
    fetchActiveVersionId({
      accountId: "acct",
      token: "secret-token",
      worker: "hono-worker-api",
      fetchImpl: async () => ({ ok: false, status: 403, text: async () => "{}" }),
    }),
    /HTTP 403/
  )
})

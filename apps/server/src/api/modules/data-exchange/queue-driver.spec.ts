import { describe, expect, it } from "vitest"
import { backoffSeconds, handleAdvanceMessage, parseAdvanceMessage, pickStalled, QUEUE_LIMITS, runDailyRetention, runQueueSweep, type AdvanceMessage, type CronDeps } from "./queue-driver.js"

const msg: AdvanceMessage = { kind: "import", orgId: "11111111-1111-4111-8111-111111111111", jobId: "22222222-2222-4222-8222-222222222222", actorId: "33333333-3333-4333-8333-333333333333", steps: 0 }
const dep = (o: "more" | "done" | "transient-failure" | "permanent-failure" | "throw") => ({
  advance: async () => {
    if (o === "throw") throw new Error("db down")
    return o
  },
})

describe("parseAdvanceMessage", () => {
  it("accepts a well formed message and rejects anything else", () => {
    expect(parseAdvanceMessage(msg)).toEqual(msg)
    for (const bad of [null, "x", {}, { ...msg, kind: "other" }, { ...msg, jobId: "../etc" }, { ...msg, steps: -1 }, { ...msg, steps: 1.5 }, { ...msg, actorId: 5 }]) {
      expect(parseAdvanceMessage(bad)).toBeNull()
    }
  })
})

describe("handleAdvanceMessage", () => {
  it("acks finished work and continues with the next step when more is left", async () => {
    expect(await handleAdvanceMessage(msg, 1, dep("done"))).toEqual({ action: "ack" })
    expect(await handleAdvanceMessage(msg, 1, dep("more"))).toEqual({ action: "ack", next: { ...msg, steps: 1 } })
  })
  it("retries transient failures with backoff and dead-letters when attempts run out", async () => {
    expect(await handleAdvanceMessage(msg, 1, dep("transient-failure"))).toEqual({ action: "retry", delaySeconds: 10 })
    expect(await handleAdvanceMessage(msg, 3, dep("throw"))).toEqual({ action: "retry", delaySeconds: 40 })
    expect(await handleAdvanceMessage(msg, QUEUE_LIMITS.maxAttempts, dep("transient-failure"))).toMatchObject({ action: "dead" })
  })
  it("dead-letters permanent failures, malformed bodies and runaway jobs", async () => {
    expect(await handleAdvanceMessage(msg, 1, dep("permanent-failure"))).toMatchObject({ action: "dead" })
    expect(await handleAdvanceMessage({ nope: 1 }, 1, dep("done"))).toMatchObject({ action: "dead", reason: "malformed message" })
    expect(await handleAdvanceMessage({ ...msg, steps: QUEUE_LIMITS.maxSteps }, 1, dep("more"))).toMatchObject({ action: "dead", reason: "step limit reached" })
  })
  it("caps the backoff", () => {
    expect(backoffSeconds(1)).toBe(10)
    expect(backoffSeconds(20)).toBe(QUEUE_LIMITS.backoffMaxSeconds)
  })
})

const NOW = new Date("2026-11-30T12:00:00Z")
const ago = (s: number) => new Date(NOW.getTime() - s * 1000)
const job = (id: string, last: Date | null) => ({ kind: "import" as const, orgId: msg.orgId, jobId: id, actorId: msg.actorId, lastAdvanceAt: last })

describe("sweep and retention", () => {
  it("restarts only jobs nobody is advancing", async () => {
    const jobs = [job("aaaaaaaa-1", ago(10)), job("aaaaaaaa-2", ago(600)), job("aaaaaaaa-3", null)]
    expect(pickStalled(jobs, NOW).map((j) => j.jobId)).toEqual(["aaaaaaaa-2", "aaaaaaaa-3"])
    const sent: AdvanceMessage[] = []
    const deps = { listRunningJobs: async () => jobs, enqueue: async (m: AdvanceMessage) => void sent.push(m) } as unknown as CronDeps
    expect(await runQueueSweep(NOW, deps)).toEqual({ enqueued: 2, deferred: 0 })
    expect(sent.every((m) => m.steps === 0)).toBe(true)
  })
  it("runs every retention part even when one fails, and reports the failure", async () => {
    const deps = {
      runImportRetention: async () => {
        throw new Error("x")
      },
      runExportRetention: async () => ({ chunksDeleted: 3 }),
      deleteStoredFiles: async () => 7,
    } as unknown as CronDeps
    expect(await runDailyRetention(NOW, deps)).toEqual({ imports: null, exports: { chunksDeleted: 3 }, storedFilesDeleted: 7, attachments: null, failed: ["imports"] })
    expect(await runDailyRetention(NOW, { ...deps, runImportRetention: async () => ({ expired: 1, rowsDeleted: 2 }), deleteStoredFiles: undefined } as CronDeps)).toMatchObject({ storedFilesDeleted: null, failed: [] })
  })
  it("runs the attachment retention and reports its failure without stopping the rest", async () => {
    const base = {
      runImportRetention: async () => ({ expired: 0, rowsDeleted: 0 }),
      runExportRetention: async () => ({ chunksDeleted: 0 }),
    }
    const ok = await runDailyRetention(NOW, { ...base, runAttachmentRetention: async () => ({ deletedFiles: 2, closedOrgFiles: 5 }) } as unknown as CronDeps)
    expect(ok).toMatchObject({ attachments: { deletedFiles: 2, closedOrgFiles: 5 }, failed: [] })
    const bad = await runDailyRetention(NOW, {
      ...base,
      runAttachmentRetention: async () => {
        throw new Error("x")
      },
    } as unknown as CronDeps)
    expect(bad).toMatchObject({ attachments: null, failed: ["attachments"], exports: { chunksDeleted: 0 } })
  })
})

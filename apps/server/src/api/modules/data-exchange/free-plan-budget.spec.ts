import { describe, expect, it } from "vitest"
import { FREE_PLAN, LOST_MESSAGE_AFTER_SECONDS, queueMessagesLeft, rowsForCpuBudget, SubrequestBudget } from "./free-plan-budget.js"
import { runQueueSweep, type AdvanceMessage } from "./queue-driver.js"

describe("rowsForCpuBudget", () => {
  it("uses a share of the 10 ms limit and respects the cap", () => {
    expect(rowsForCpuBudget(0.017, 1000)).toBe(117) // 2 ms / 0.017 ms
    expect(rowsForCpuBudget(0.017, 50)).toBe(50)
  })
  it("never returns less than one row and tolerates bad input", () => {
    expect(rowsForCpuBudget(5, 100)).toBe(1)
    expect(rowsForCpuBudget(0, 100)).toBe(1)
    expect(rowsForCpuBudget(Number.NaN, 100)).toBe(1)
  })
})

describe("SubrequestBudget", () => {
  it("stops before the limit minus the reserve", () => {
    const b = new SubrequestBudget()
    let n = 0
    while (b.spend()) n++
    expect(n).toBe(FREE_PLAN.subrequestsPerInvocation - 10)
    expect(b.remaining).toBe(0)
    expect(b.spend()).toBe(false)
  })
  it("refuses a spend that does not fit whole", () => {
    const b = new SubrequestBudget(5)
    expect(b.spend(4)).toBe(true)
    expect(b.spend(2)).toBe(false)
    expect(b.spend(1)).toBe(true)
  })
})

describe("queueMessagesLeft", () => {
  it("keeps 30 percent of the 10,000 daily operations in reserve", () => {
    expect(queueMessagesLeft(0)).toBe(2333)
    expect(queueMessagesLeft(7000)).toBe(0)
    expect(queueMessagesLeft(99_999)).toBe(0)
    expect(queueMessagesLeft(-5)).toBe(2333)
  })
  it("treats a message as lost a little before the 24 hour retention", () => {
    expect(LOST_MESSAGE_AFTER_SECONDS).toBeLessThan(FREE_PLAN.queueRetentionHours * 3600)
  })
})

describe("runQueueSweep with a daily budget", () => {
  const now = new Date("2026-12-01T00:00:00Z")
  const job = (id: string, ageMin: number | null) => ({
    kind: "import" as const,
    orgId: "org-00000001",
    jobId: id,
    actorId: "user-0000001",
    lastAdvanceAt: ageMin === null ? null : new Date(now.getTime() - ageMin * 60_000),
  })
  const run = async (left: number | undefined, jobs = [job("job-00000001", 10), job("job-00000002", 600), job("job-00000003", 5)]) => {
    const sent: AdvanceMessage[] = []
    const r = await runQueueSweep(now, {
      listRunningJobs: async () => jobs,
      enqueue: async (m) => void sent.push(m),
      runImportRetention: async () => ({ expired: 0, rowsDeleted: 0 }),
      runExportRetention: async () => ({ chunksDeleted: 0 }),
      messagesLeftToday: left === undefined ? undefined : async () => left,
    })
    return { r, sent }
  }
  it("enqueues every stalled job when no budget is given", async () => {
    const { r } = await run(undefined)
    expect(r).toEqual({ enqueued: 3, deferred: 0 })
  })
  it("enqueues the longest waiting jobs first and defers the rest to the next sweep", async () => {
    const { r, sent } = await run(2)
    expect(r).toEqual({ enqueued: 2, deferred: 1 })
    expect(sent.map((m) => m.jobId)).toEqual(["job-00000002", "job-00000001"])
  })
  it("enqueues nothing when the day's budget is spent", async () => {
    const { r, sent } = await run(0)
    expect(r).toEqual({ enqueued: 0, deferred: 3 })
    expect(sent).toEqual([])
  })
  it("restarts a job whose message expired from the queue, because the database row is the truth", async () => {
    const { sent } = await run(10, [job("job-00000009", 25 * 60)])
    expect(sent.map((m) => m.jobId)).toEqual(["job-00000009"])
  })
})

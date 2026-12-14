import { describe, expect, it, vi } from "vitest"
import { RETENTION_CRON, SWEEP_CRON, handleQueueBatch, handleScheduled, toAdvanceOutcome, type QueueMessageLike } from "./queue-worker.js"
import type { AdvanceMessage } from "./queue-driver.js"

const body: AdvanceMessage = { kind: "import", orgId: "org-00001", jobId: "job-00001", actorId: "usr-00001", steps: 0 }
const msg = (b: unknown = body, attempts = 1) => {
  const m = { body: b, attempts, ack: vi.fn(), retry: vi.fn() }
  return m satisfies QueueMessageLike
}
const setup = (outcome: "more" | "done" | "transient-failure" | "permanent-failure" | "throw") => {
  const queue = { send: vi.fn(async () => {}) }
  const dlq = { send: vi.fn(async () => {}) }
  const advance = vi.fn(async () => {
    if (outcome === "throw") throw new Error("db down")
    return outcome
  })
  return { queue, dlq, advance, deps: { advance, queue, dlq } }
}

describe("handleQueueBatch", () => {
  it("acks finished work and sends nothing", async () => {
    const t = setup("done")
    const m = msg()
    await handleQueueBatch([m], t.deps)
    expect(m.ack).toHaveBeenCalled()
    expect(t.queue.send).not.toHaveBeenCalled()
  })
  it("enqueues the next step with steps + 1, then acks", async () => {
    const t = setup("more")
    const m = msg()
    await handleQueueBatch([m], t.deps)
    expect(t.queue.send).toHaveBeenCalledWith({ ...body, steps: 1 })
    expect(m.ack).toHaveBeenCalled()
  })
  it("retries the message when the next step cannot be sent", async () => {
    const t = setup("more")
    t.queue.send.mockRejectedValueOnce(new Error("queue down"))
    const m = msg()
    await handleQueueBatch([m], t.deps)
    expect(m.ack).not.toHaveBeenCalled()
    expect(m.retry).toHaveBeenCalledWith({ delaySeconds: 30 })
  })
  it("retries a transient failure with backoff, and a thrown error counts as transient", async () => {
    for (const o of ["transient-failure", "throw"] as const) {
      const t = setup(o)
      const m = msg(body, 2)
      await handleQueueBatch([m], t.deps)
      expect(m.retry).toHaveBeenCalledWith({ delaySeconds: 20 })
      expect(m.ack).not.toHaveBeenCalled()
    }
  })
  it("sends a permanent failure, exhausted attempts and malformed bodies to the dead letter queue and acks", async () => {
    const cases: [unknown, number, ReturnType<typeof setup>][] = [
      [body, 1, setup("permanent-failure")],
      [body, 5, setup("transient-failure")],
      [{ nonsense: true }, 1, setup("done")],
    ]
    for (const [b, attempts, t] of cases) {
      const m = msg(b, attempts)
      await handleQueueBatch([m], t.deps)
      expect(t.dlq.send).toHaveBeenCalledTimes(1)
      expect(m.ack).toHaveBeenCalled()
    }
  })
  it("a malformed body never reaches the advance", async () => {
    const t = setup("done")
    await handleQueueBatch([msg("not an object")], t.deps)
    expect(t.advance).not.toHaveBeenCalled()
  })
  it("without a dead letter queue a dead message is logged and dropped, and a failing dead letter send retries", async () => {
    const log = vi.fn()
    const t = setup("permanent-failure")
    const m = msg()
    await handleQueueBatch([m], { advance: t.advance, queue: t.queue, log })
    expect(m.ack).toHaveBeenCalled()
    expect(log).toHaveBeenCalledWith("data-exchange.queue.dead", expect.objectContaining({ reason: "permanent failure" }))
    const t2 = setup("permanent-failure")
    t2.dlq.send.mockRejectedValueOnce(new Error("x"))
    const m2 = msg()
    await handleQueueBatch([m2], t2.deps)
    expect(m2.ack).not.toHaveBeenCalled()
    expect(m2.retry).toHaveBeenCalled()
  })
})

describe("handleScheduled", () => {
  const deps = () => ({
    listRunningJobs: vi.fn(async () => [{ kind: "import" as const, orgId: "o", jobId: "j", actorId: "a", lastAdvanceAt: null }]),
    enqueue: vi.fn(async () => {}),
    runImportRetention: vi.fn(async () => ({ expired: 1, rowsDeleted: 2 })),
    runExportRetention: vi.fn(async () => ({ chunksDeleted: 3 })),
    log: vi.fn(),
  })
  const now = new Date("2026-12-01T12:00:00Z")
  it("the 15 minute cron restarts stalled jobs only", async () => {
    const d = deps()
    expect(await handleScheduled(SWEEP_CRON, now, d)).toEqual({ enqueued: 1, deferred: 0 })
    expect(d.enqueue).toHaveBeenCalledWith({ kind: "import", orgId: "o", jobId: "j", actorId: "a", steps: 0 })
    expect(d.runImportRetention).not.toHaveBeenCalled()
  })
  it("the daily cron runs retention only", async () => {
    const d = deps()
    expect(await handleScheduled(RETENTION_CRON, now, d)).toMatchObject({ imports: { expired: 1, rowsDeleted: 2 }, exports: { chunksDeleted: 3 }, failed: [] })
    expect(d.enqueue).not.toHaveBeenCalled()
  })
  it("an unknown cron does nothing", async () => {
    const d = deps()
    expect(await handleScheduled("* * * * *", now, d)).toBeNull()
    expect(d.log).toHaveBeenCalled()
  })
})

describe("toAdvanceOutcome", () => {
  it("import: remaining rows mean more, none means done", () => {
    expect(toAdvanceOutcome("import", { success: true, data: { remaining: 5 } })).toBe("more")
    expect(toAdvanceOutcome("import", { success: true, data: { remaining: 0 } })).toBe("done")
  })
  it("export: done flag", () => {
    expect(toAdvanceOutcome("export", { success: true, data: { done: false } })).toBe("more")
    expect(toAdvanceOutcome("export", { success: true, data: { done: true } })).toBe("done")
  })
  it("a job that is no longer running is done, a missing or forbidden one is permanent, the rest transient", () => {
    expect(toAdvanceOutcome("import", { success: false, error: "IMPORT_INVALID_STATE" })).toBe("done")
    expect(toAdvanceOutcome("export", { success: false, error: "EXPORT_INVALID_STATE" })).toBe("done")
    expect(toAdvanceOutcome("import", { success: false, error: "DATA_EXCHANGE_JOB_NOT_FOUND" })).toBe("permanent-failure")
    expect(toAdvanceOutcome("import", { success: false, error: "DATA_EXCHANGE_FORBIDDEN" })).toBe("permanent-failure")
    expect(toAdvanceOutcome("import", { success: false, error: "SOMETHING_ELSE" })).toBe("transient-failure")
  })
})

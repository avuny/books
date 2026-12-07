import { describe, expect, it } from "vitest"
import type { QuickReceiptRunStep } from "@avuny/contracts"
import {
  createQuickReceiptRunEngine,
  type QuickReceiptRunPorts,
  type QuickReceiptRunRecord,
  type QuickReceiptRunStore,
  type StepOutcome,
} from "./quick-receipt-run.engine.js"

/** In-memory store: the same contract the repository has, without a database. */
const fakeStore = () => {
  const rows = new Map<string, QuickReceiptRunRecord>()
  const byKey = new Map<string, string>()
  const claims = new Set<string>()
  let seq = 0
  const store: QuickReceiptRunStore = {
    async findByKey(_orgId, key) {
      const id = byKey.get(key)
      return id ? rows.get(id) : undefined
    },
    async get(_orgId, id) {
      return rows.get(id)
    },
    async insert(_orgId, key, requestHash, purchaseOrderId, paysNow) {
      const existingId = byKey.get(key)
      if (existingId) return { run: rows.get(existingId)!, created: false }
      seq += 1
      const run: QuickReceiptRunRecord = {
        id: `run-${seq}`,
        status: "PROCESSING",
        requestHash,
        purchaseOrderId,
        step: null,
        failedStep: null,
        errorCode: null,
        purchaseReceiptId: null,
        vendorBillId: null,
        vendorPaymentId: null,
        paysNow,
      }
      rows.set(run.id, run)
      byKey.set(key, run.id)
      return { run, created: true }
    },
    async claim(_orgId, id) {
      if (claims.has(id)) return false
      claims.add(id)
      return true
    },
    async recordStep(_orgId, id, step, documentId) {
      // The real store claims with a lease and the write releases it, so a following call can claim
      // again; the fake does the same or every second advance would look like another tab's run.
      claims.delete(id)
      const run = rows.get(id)!
      const field =
        step === "RECEIPT" || step === "RECEIPT_POST"
          ? "purchaseReceiptId"
          : step === "BILL" || step === "BILL_POST"
            ? "vendorBillId"
            : "vendorPaymentId"
      rows.set(id, { ...run, step, [field]: documentId } as QuickReceiptRunRecord)
    },
    async markFailed(_orgId, id, step, errorCode) {
      claims.delete(id)
      const run = rows.get(id)!
      rows.set(id, { ...run, status: "FAILED", failedStep: step, errorCode })
    },
    async markCompleted(_orgId, id) {
      claims.delete(id)
      const run = rows.get(id)!
      rows.set(id, { ...run, status: "COMPLETED", failedStep: null, errorCode: null })
    },
    async markCompensated(_orgId, id, errorCode) {
      claims.delete(id)
      const run = rows.get(id)!
      rows.set(id, { ...run, status: "COMPENSATED", errorCode })
    },
  }
  return { store, rows, claims }
}

const fakePorts = (overrides: Partial<QuickReceiptRunPorts> = {}) => {
  const calls: string[] = []
  const ok = (step: string) => async (): Promise<StepOutcome> => {
    calls.push(step)
    return { ok: true, id: `${step.toLowerCase()}-1` }
  }
  const ports: QuickReceiptRunPorts = {
    createReceipt: ok("RECEIPT"),
    postReceipt: ok("RECEIPT_POST"),
    createBill: ok("BILL"),
    postBill: ok("BILL_POST"),
    createPayment: ok("PAYMENT"),
    postPayment: ok("PAYMENT_POST"),
    compensate: async () => {
      calls.push("COMPENSATE")
      return { ok: true, id: "compensated" }
    },
    ...overrides,
  }
  return { ports, calls }
}

const HASH = "a".repeat(64)
const KEY = "intent-0001"

const startRun = async (
  engine: ReturnType<typeof createQuickReceiptRunEngine>,
  paysNow = true
) => {
  const started = await engine.start("org-1", KEY, HASH, "po-1", paysNow)
  if (started.kind !== "STARTED") throw new Error(`expected STARTED, got ${started.kind}`)
  return started.run
}

describe("start", () => {
  it("returns the same run for the same key and request", async () => {
    const { store } = fakeStore()
    const engine = createQuickReceiptRunEngine(store, fakePorts().ports)
    const first = await engine.start("org-1", KEY, HASH, "po-1", true)
    const second = await engine.start("org-1", KEY, HASH, "po-1", true)
    expect(first.kind).toBe("STARTED")
    expect(second.kind).toBe("EXISTING")
    expect(second.kind === "EXISTING" && second.run.id).toBe(
      first.kind === "STARTED" && first.run.id
    )
  })

  it("refuses the same key with a different request", async () => {
    const { store } = fakeStore()
    const engine = createQuickReceiptRunEngine(store, fakePorts().ports)
    await engine.start("org-1", KEY, HASH, "po-1", true)
    const other = await engine.start("org-1", KEY, "b".repeat(64), "po-1", true)
    expect(other.kind).toBe("KEY_REUSED")
  })
})

describe("advance", () => {
  it("runs one step per call and completes after the last one", async () => {
    const { store } = fakeStore()
    const { ports, calls } = fakePorts()
    const engine = createQuickReceiptRunEngine(store, ports)
    const run = await startRun(engine)

    const order: QuickReceiptRunStep[] = [
      "RECEIPT",
      "RECEIPT_POST",
      "BILL",
      "BILL_POST",
      "PAYMENT",
      "PAYMENT_POST",
    ]
    for (const step of order.slice(0, -1)) {
      const result = await engine.advance("org-1", run.id)
      expect(result.kind).toBe("STEP_DONE")
      expect(result.kind === "STEP_DONE" && result.step).toBe(step)
    }
    const last = await engine.advance("org-1", run.id)
    expect(last.kind).toBe("COMPLETED")
    expect(calls).toEqual(order)
  })

  it("keeps the document ids of the finished steps", async () => {
    const { store, rows } = fakeStore()
    const engine = createQuickReceiptRunEngine(store, fakePorts().ports)
    const run = await startRun(engine)
    await engine.advance("org-1", run.id)
    await engine.advance("org-1", run.id)
    const stored = rows.get(run.id)!
    expect(stored.purchaseReceiptId).toBe("receipt-1")
    expect(stored.step).toBe("RECEIPT_POST")
  })

  it("stops after the bill when the run does not pay now", async () => {
    const { store } = fakeStore()
    const { ports, calls } = fakePorts()
    const engine = createQuickReceiptRunEngine(store, ports)
    const run = await startRun(engine, false)
    for (let i = 0; i < 3; i++) {
      expect((await engine.advance("org-1", run.id)).kind).toBe("STEP_DONE")
    }
    const last = await engine.advance("org-1", run.id)
    expect(last.kind).toBe("COMPLETED")
    expect(calls).toEqual(["RECEIPT", "RECEIPT_POST", "BILL", "BILL_POST"])
  })

  it("leaves a transient failure FAILED, reverses nothing, and resumes at the same step", async () => {
    const { store } = fakeStore()
    let attempts = 0
    const { ports, calls } = fakePorts({
      createBill: async () => {
        attempts += 1
        calls.push("BILL")
        return attempts === 1
          ? { ok: false, code: "VENDOR_BILL_NUMBER_TAKEN" }
          : { ok: true, id: "bill-1" }
      },
    })
    const engine = createQuickReceiptRunEngine(store, ports)
    const run = await startRun(engine)
    await engine.advance("org-1", run.id)
    await engine.advance("org-1", run.id)

    const failed = await engine.advance("org-1", run.id)
    expect(failed.kind).toBe("RETRYABLE")
    expect(failed.kind === "RETRYABLE" && failed.step).toBe("BILL")
    expect(calls).not.toContain("COMPENSATE")

    const resumed = await engine.advance("org-1", run.id)
    expect(resumed.kind).toBe("STEP_DONE")
    expect(resumed.kind === "STEP_DONE" && resumed.step).toBe("BILL")
    expect(calls.filter((c) => c === "BILL")).toHaveLength(2)
  })

  it("compensates a terminal failure and records the code", async () => {
    const { store, rows } = fakeStore()
    const { ports, calls } = fakePorts({
      postBill: async () => ({ ok: false, code: "VENDOR_BILL_POSTING_CLOSED" }),
    })
    const engine = createQuickReceiptRunEngine(store, ports)
    const run = await startRun(engine)
    await engine.advance("org-1", run.id)
    await engine.advance("org-1", run.id)
    await engine.advance("org-1", run.id)

    const result = await engine.advance("org-1", run.id)
    expect(result.kind).toBe("COMPENSATED")
    expect(result.kind === "COMPENSATED" && result.code).toBe("VENDOR_BILL_POSTING_CLOSED")
    expect(calls).toContain("COMPENSATE")
    expect(rows.get(run.id)!.status).toBe("COMPENSATED")
  })

  it("keeps the run FAILED when the compensation itself fails, so the undo can be retried", async () => {
    const { store, rows } = fakeStore()
    let compensations = 0
    const { ports } = fakePorts({
      postBill: async () => ({ ok: false, code: "VENDOR_BILL_POSTING_CLOSED" }),
      compensate: async () => {
        compensations += 1
        return compensations === 1
          ? { ok: false, code: "TRANSIENT" }
          : { ok: true, id: "compensated" }
      },
    })
    const engine = createQuickReceiptRunEngine(store, ports)
    const run = await startRun(engine)
    await engine.advance("org-1", run.id)
    await engine.advance("org-1", run.id)
    await engine.advance("org-1", run.id)

    const failed = await engine.advance("org-1", run.id)
    expect(failed.kind).toBe("COMPENSATION_FAILED")
    expect(rows.get(run.id)!.status).toBe("FAILED")

    const undo = await engine.undo("org-1", run.id)
    expect(undo.kind).toBe("COMPENSATED")
    expect(rows.get(run.id)!.status).toBe("COMPENSATED")
  })

  it("returns TERMINAL for a finished run and runs nothing", async () => {
    const { store } = fakeStore()
    const { ports, calls } = fakePorts()
    const engine = createQuickReceiptRunEngine(store, ports)
    const run = await startRun(engine, false)
    for (let i = 0; i < 4; i++) {
      await engine.advance("org-1", run.id)
    }
    const before = calls.length
    const again = await engine.advance("org-1", run.id)
    expect(again.kind).toBe("TERMINAL")
    expect(calls.length).toBe(before)
  })

  it("reports NOT_FOUND for an unknown run", async () => {
    const { store } = fakeStore()
    const engine = createQuickReceiptRunEngine(store, fakePorts().ports)
    expect((await engine.advance("org-1", "run-missing")).kind).toBe("NOT_FOUND")
  })

  it("reports IN_PROGRESS when another tab holds the claim", async () => {
    const { store, claims } = fakeStore()
    const engine = createQuickReceiptRunEngine(store, fakePorts().ports)
    const run = await startRun(engine)
    claims.add(run.id)
    expect((await engine.advance("org-1", run.id)).kind).toBe("IN_PROGRESS")
  })
})

describe("undo", () => {
  it("compensates a completed run and is safe to repeat", async () => {
    const { store, rows } = fakeStore()
    const { ports, calls } = fakePorts()
    const engine = createQuickReceiptRunEngine(store, ports)
    const run = await startRun(engine, false)
    for (let i = 0; i < 4; i++) {
      await engine.advance("org-1", run.id)
    }

    const undo = await engine.undo("org-1", run.id)
    expect(undo.kind).toBe("COMPENSATED")
    expect(calls.filter((c) => c === "COMPENSATE")).toHaveLength(1)

    const again = await engine.undo("org-1", run.id)
    expect(again.kind).toBe("NOTHING_TO_UNDO")
    expect(calls.filter((c) => c === "COMPENSATE")).toHaveLength(1)
    expect(rows.get(run.id)!.status).toBe("COMPENSATED")
  })

  it("does not undo a run that is still processing", async () => {
    const { store, claims } = fakeStore()
    const { ports, calls } = fakePorts()
    const engine = createQuickReceiptRunEngine(store, ports)
    const run = await startRun(engine)
    claims.add(run.id)
    expect((await engine.undo("org-1", run.id)).kind).toBe("IN_PROGRESS")
    expect(calls).not.toContain("COMPENSATE")
  })

  it("marks a run that created nothing as compensated without reversing anything", async () => {
    const { store, rows } = fakeStore()
    // A transient first step leaves the run FAILED with no step finished, so there is nothing to
    // reverse and the undo is only a bookkeeping flip.
    const { ports, calls } = fakePorts({
      createReceipt: async () => ({ ok: false, code: "TRANSIENT" }),
    })
    const engine = createQuickReceiptRunEngine(store, ports)
    const run = await startRun(engine)
    await engine.advance("org-1", run.id)

    const undo = await engine.undo("org-1", run.id)
    expect(undo.kind).toBe("NOTHING_TO_UNDO")
    expect(calls).not.toContain("COMPENSATE")
    expect(rows.get(run.id)!.status).toBe("COMPENSATED")
  })
})

import { describe, expect, it } from "vitest"
import { createPosSaleEngine, type PosSalePorts, type PosSaleRecord, type PosSaleStore, type StepOutcome } from "./pos-sale.engine.js"
import { posSaleDocumentId } from "./pos-sale.document-id.js"

class MemStore implements PosSaleStore {
  rows = new Map<string, PosSaleRecord>()
  claimed = new Set<string>()
  busy = false
  async findByKey(_o: string, k: string) {
    return this.rows.get(k)
  }
  async insert(_o: string, k: string, h: string) {
    const ex = this.rows.get(k)
    if (ex) return { sale: ex, created: false }
    const sale: PosSaleRecord = { id: "s-" + k, status: "PROCESSING", requestHash: h, salesOrderId: null, salesDeliveryId: null, salesInvoiceId: null, customerPaymentId: null, failedStep: null, errorCode: null, taxStatus: "TAX_NOT_CONFIGURED" }
    this.rows.set(k, sale)
    return { sale, created: true }
  }
  private byId(id: string) {
    return [...this.rows.values()].find((r) => r.id === id)!
  }
  private tick = 0
  /** Who holds the lease (#1672), by sale id: a write from any other token is refused, as the real store's WHERE is. */
  private owner = new Map<string, string>()
  private heldBy(id: string, token: string) {
    return this.owner.get(id) === token
  }
  private newToken() {
    this.tick += 1
    return "t-" + this.tick
  }
  async claim(_o: string, id: string) {
    if (this.busy) return null
    // The real store writes PROCESSING and clears the failed step when it takes the lease, which is what makes a
    // retry of a FAILED sale writable again. The fake has to do the same or the fence refuses a legitimate retry.
    Object.assign(this.byId(id), { status: "PROCESSING", failedStep: null })
    const token = this.newToken()
    this.owner.set(id, token)
    return token
  }
  /** A cancel takes the same lease; busy stands for a step that is posting right now. */
  async claimLease(_o: string, id: string) {
    if (this.busy) return null
    const token = this.newToken()
    this.owner.set(id, token)
    return token
  }
  async release(_o: string, id: string, token: string) {
    if (this.heldBy(id, token)) this.owner.delete(id)
  }
  async findById(_o: string, id: string) {
    const sale = [...this.rows.values()].find((r) => r.id === id)
    return sale ? { sale, resolvedRequest: null } : undefined
  }
  /** When set, the next recordStep call throws: the document committed and the recording did not. */
  failRecordOnce = false
  /** When set, the next write is refused as if a cancel had taken the row: the fence the engine must obey. */
  refuseWriteOnce = false
  /** When set, the completion write is the one refused: a cancel landing between the last document and the status. */
  refuseOnComplete = false
  private inFlight(id: string) {
    return this.byId(id).status === "PROCESSING"
  }
  private refuse(): boolean {
    if (!this.refuseWriteOnce) return false
    this.refuseWriteOnce = false
    return true
  }
  async recordStep(_o: string, id: string, step: string, doc: string, token: string) {
    if (this.failRecordOnce) {
      this.failRecordOnce = false
      throw new Error("recording lost")
    }
    if (this.refuse() || !this.inFlight(id) || !this.heldBy(id, token)) return false
    const r = this.byId(id)
    const f = { ORDER: "salesOrderId", DELIVERY: "salesDeliveryId", INVOICE: "salesInvoiceId", PAYMENT: "customerPaymentId" }[step] as keyof PosSaleRecord
    ;(r as any)[f] = doc
    return true
  }
  async markFailed(_o: string, id: string, step: any, code: string, token: string) {
    if (this.refuse() || !this.inFlight(id) || !this.heldBy(id, token)) return false
    Object.assign(this.byId(id), { status: "FAILED", failedStep: step, errorCode: code })
    return true
  }
  async markCompleted(_o: string, id: string, token: string) {
    if (this.refuseOnComplete) {
      this.refuseOnComplete = false
      return false
    }
    if (this.refuse() || !this.inFlight(id) || !this.heldBy(id, token)) return false
    Object.assign(this.byId(id), { status: "COMPLETED", failedStep: null, errorCode: null })
    return true
  }
  async markCompensated(_o: string, id: string, code: string, token: string) {
    if (this.refuse() || !this.inFlight(id) || !this.heldBy(id, token)) return false
    Object.assign(this.byId(id), { status: "COMPENSATED", failedStep: null, errorCode: code })
    return true
  }
  async markCancelled(_o: string, id: string, token: string) {
    // The real store is guarded on the row still being cancellable and on the caller still holding the lease; this
    // fake mirrors both checks.
    const r = this.byId(id)
    if (r.status !== "PROCESSING" && r.status !== "FAILED") return false
    if (!this.heldBy(id, token)) return false
    Object.assign(r, { status: "CANCELLED", failedStep: null, errorCode: null })
    return true
  }
}

function ports(script: Partial<Record<"ORDER" | "DELIVERY" | "INVOICE" | "PAYMENT", StepOutcome[] | "throw">> = {}, compensateOutcome: StepOutcome = { ok: true, id: "compensated" }) {
  const calls: string[] = []
  // What each step was told about the probe (#1689), so a test can assert the read is skipped only where it must be.
  const probes: Array<[string, boolean | undefined]> = []
  const queues = Object.fromEntries(Object.entries(script).map(([k, v]) => [k, v === "throw" ? v : [...(v as StepOutcome[])]]))
  const make = (step: string, name: string) => async (_sale: PosSaleRecord, documentId: string, opts?: { probe?: boolean }): Promise<StepOutcome> => {
    calls.push(name)
    probes.push([name, opts?.probe])
    const q = queues[step]
    if (q === "throw") throw new Error("boom")
    const next = (q as StepOutcome[] | undefined)?.shift()
    return next ?? { ok: true, id: documentId }
  }
  const p: PosSalePorts = {
    createOrder: make("ORDER", "order"),
    createDelivery: make("DELIVERY", "delivery"),
    createInvoice: make("INVOICE", "invoice"),
    recordPayment: make("PAYMENT", "payment"),
    compensate: async () => {
      calls.push("compensate")
      return compensateOutcome
    },
  }
  return { p, calls, probes }
}

const H = "a".repeat(64)

describe("pos-sale engine", () => {
  it("a repeated key with a different request is a conflict and runs nothing", async () => {
    const s = new MemStore()
    const { p, calls } = ports()
    const e = createPosSaleEngine(s, p)
    await e.run("o", "key-12345", H)
    const r = await e.run("o", "key-12345", "b".repeat(64))
    expect(r.kind).toBe("CONFLICT")
    expect(calls).toHaveLength(4)
  })

  it("runs all four steps once and completes", async () => {
    const s = new MemStore()
    const { p, calls } = ports()
    const r = await createPosSaleEngine(s, p).run("o", "key-12345", H)
    expect(r.kind).toBe("COMPLETED")
    expect(calls).toEqual(["order", "delivery", "invoice", "payment"])
  })

  it("returns the completed sale for a repeated key without repeating any step", async () => {
    const s = new MemStore()
    const { p, calls } = ports()
    const e = createPosSaleEngine(s, p)
    await e.run("o", "key-12345", H)
    const again = await e.run("o", "key-12345", H)
    expect(again.kind).toBe("COMPLETED")
    expect(calls).toHaveLength(4)
  })

  it("a transient failure keeps finished steps and resumes the same sale", async () => {
    const s = new MemStore()
    const { p, calls } = ports({ INVOICE: [{ ok: false, code: "SALES_INVOICE_NUMBER_TAKEN" }] })
    const e = createPosSaleEngine(s, p)
    const first = await e.run("o", "key-12345", H)
    expect(first).toMatchObject({ kind: "RETRYABLE", step: "INVOICE" })
    expect(calls).not.toContain("compensate")
    const second = await e.run("o", "key-12345", H)
    expect(second.kind).toBe("COMPLETED")
    expect(calls).toEqual(["order", "delivery", "invoice", "invoice", "payment"])
  })

  it("a thrown error is transient, never compensates", async () => {
    const s = new MemStore()
    const { p, calls } = ports({ PAYMENT: "throw" })
    const r = await createPosSaleEngine(s, p).run("o", "key-12345", H)
    expect(r).toMatchObject({ kind: "RETRYABLE", step: "PAYMENT", code: "TRANSIENT" })
    expect(calls).not.toContain("compensate")
    const sale = s.rows.get("key-12345")!
    // The invoice id is the one derived from the sale and the step, not a port-chosen id.
    expect(sale.salesInvoiceId).toBe(posSaleDocumentId(sale.id, "INVOICE"))
  })

  it("a terminal failure compensates once and the sale stays compensated", async () => {
    const s = new MemStore()
    const { p, calls } = ports({ DELIVERY: [{ ok: false, code: "SALES_DELIVERY_INSUFFICIENT_STOCK" }] })
    const e = createPosSaleEngine(s, p)
    const r = await e.run("o", "key-12345", H)
    expect(r).toMatchObject({ kind: "COMPENSATED", code: "SALES_DELIVERY_INSUFFICIENT_STOCK" })
    expect(calls).toEqual(["order", "delivery", "compensate"])
    const again = await e.run("o", "key-12345", H)
    expect(again.kind).toBe("COMPENSATED")
    expect(calls).toHaveLength(3)
  })

  it("a compensated sale carries the failing step detail, and only on the run that failed (#1855)", async () => {
    const s = new MemStore()
    const detail = "You do not have permission to perform this action (missing confirm:sales-order)"
    const { p } = ports({ ORDER: [{ ok: false, code: "ROLE_PERMISSION_DENIED", detail }] })
    const e = createPosSaleEngine(s, p)
    const r = await e.run("o", "key-12345", H)
    expect(r).toMatchObject({ kind: "COMPENSATED", code: "ROLE_PERMISSION_DENIED", detail })
    // The row keeps the code, not the message, so a replay answers from what is stored and says so by omission
    // rather than inventing a detail it never recorded.
    const again = await e.run("o", "key-12345", H)
    expect(again.kind).toBe("COMPENSATED")
    expect(again).not.toHaveProperty("detail")
  })

  it("a failed compensation reversal is surfaced and the sale is never marked compensated", async () => {
    const s = new MemStore()
    const { p, calls } = ports(
      { PAYMENT: [{ ok: false, code: "CUSTOMER_PAYMENT_POSTING_FAILED" }] },
      { ok: false, code: "SALES_INVOICE_POSTING_FAILED" }
    )
    const r = await createPosSaleEngine(s, p).run("o", "key-12345", H)
    expect(r).toMatchObject({ kind: "RETRYABLE", step: "PAYMENT", code: "SALES_INVOICE_POSTING_FAILED" })
    expect(calls).toEqual(["order", "delivery", "invoice", "payment", "compensate"])
    expect(s.rows.get("key-12345")!.status).toBe("FAILED")
    expect(s.rows.get("key-12345")!.errorCode).toBe("SALES_INVOICE_POSTING_FAILED")
  })

  it("reports in progress when another runner holds the sale", async () => {
    const s = new MemStore()
    await s.insert("o", "key-12345", H)
    s.busy = true
    const { p, calls } = ports()
    const r = await createPosSaleEngine(s, p).run("o", "key-12345", H)
    expect(r.kind).toBe("IN_PROGRESS")
    expect(calls).toEqual([])
  })

  it("stops when a cancel takes the sale while a step is posting (#1624 review)", async () => {
    const s = new MemStore()
    const { p, calls } = ports()
    const e = createPosSaleEngine(s, p)
    // The step posted its document, and the write that would remember it is refused because a cancel owns the row.
    s.refuseWriteOnce = true
    const r = await e.run("o", "key-fence-1", H)
    expect(r.kind).toBe("CANCELLED")
    expect(calls).toEqual(["order"])
    // Nothing further was posted and the row was not pointed at the document the cancelled sale created.
    const sale = s.rows.get("key-fence-1")!
    expect(sale.salesOrderId).toBeNull()
    expect(sale.salesInvoiceId).toBeNull()
  })

  it("does not complete a sale a cancel took during the last step (#1624 review)", async () => {
    const s = new MemStore()
    const { p, calls } = ports()
    const e = createPosSaleEngine(s, p)
    // Every step posts; the completion write is the one refused, which is the cancel landing between the last
    // document and the status. The row must not read COMPLETED over a cancellation.
    s.refuseOnComplete = true
    const r = await e.run("o", "key-fence-2", H)
    expect(r.kind).toBe("CANCELLED")
    expect(calls).toEqual(["order", "delivery", "invoice", "payment"])
    expect(s.rows.get("key-fence-2")!.status).toBe("PROCESSING")
  })

  it("a cancelled sale posts nothing and stays CANCELLED when a client retries it (#1613 review)", async () => {
    const s = new MemStore()
    const { p, calls } = ports()
    const e = createPosSaleEngine(s, p)
    // One step, then the cashier cancels the sale mid-flight: the order is posted and the rest is not.
    const first = await e.run("o", "key-cancel-1", H, 1)
    expect(first.kind).toBe("PROGRESS")
    expect(calls).toEqual(["order"])
    // The cashier cancels: the cancel takes the lease first and writes the status with the token it took (#1672).
    const cancelToken = await s.claimLease("o", (first as { sale: PosSaleRecord }).sale.id)
    expect(cancelToken).toBeTruthy()
    expect(await s.markCancelled("o", (first as { sale: PosSaleRecord }).sale.id, cancelToken!)).toBe(true)

    // The client's retry, and a fresh request on the same key, both stop at the cancellation: no invoice, no
    // payment, and the status the cashier was shown is the status that survives.
    const retry = await e.run("o", "key-cancel-1", H)
    expect(retry.kind).toBe("CANCELLED")
    expect(calls).toEqual(["order"])
    expect(s.rows.get("key-cancel-1")!.status).toBe("CANCELLED")
    expect(s.rows.get("key-cancel-1")!.salesInvoiceId).toBeNull()
    expect(s.rows.get("key-cancel-1")!.customerPaymentId).toBeNull()
  })

  it("recovers a step whose recording was lost, without reversing the document it posted (#1557)", async () => {
    const s = new MemStore()
    const { p, calls } = ports()
    const e = createPosSaleEngine(s, p)
    s.failRecordOnce = true
    const r = await e.run("o", "key-lost-1", H, 1)
    // The step posted, the recording failed, and the engine read the id back from the ledger and recorded it
    // rather than compensating a document that is already correct.
    expect(r.kind).toBe("PROGRESS")
    expect(calls).toEqual(["order"])
    const sale = [...s.rows.values()][0]!
    expect(sale.salesOrderId).toBe(posSaleDocumentId(sale.id, "ORDER"))
  })
})

// #1689: the probe is a read per step, and it can only come back non-empty on a resume. The engine is the only
// place that knows which case a run is in, so these pin what it tells the ports.
describe("pos-sale engine step probes (#1689)", () => {
  it("tells every step of a fresh sale that no document can be there", async () => {
    const s = new MemStore()
    const { p, probes } = ports()
    await createPosSaleEngine(s, p).run("o", "key-12345", H)
    expect(probes).toEqual([
      ["order", false],
      ["delivery", false],
      ["invoice", false],
      ["payment", false],
    ])
  })

  it("probes only the first attempted step of a resumed sale", async () => {
    const s = new MemStore()
    const first = ports()
    const e = createPosSaleEngine(s, first.p)
    // One step per request, the way the client drives a sale: the first request inserts the row, the next resumes.
    await e.run("o", "key-12345", H, 1)
    expect(first.probes).toEqual([["order", false]])

    const second = ports()
    await createPosSaleEngine(s, second.p).run("o", "key-12345", H)
    expect(second.probes).toEqual([
      ["delivery", true],
      ["invoice", false],
      ["payment", false],
    ])
  })
})

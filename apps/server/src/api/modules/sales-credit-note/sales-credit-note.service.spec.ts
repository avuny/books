import { describe, expect, it, vi } from "vitest"
import { createSalesCreditNoteService } from "./sales-credit-note.service.js"
import type { CreditableInvoice, SalesCreditNoteRepository, SalesCreditNoteServiceDeps } from "./sales-credit-note.types.js"

const ORG = "org-1"
const ACTOR = "user-1"
const CUSTOMER = "11111111-1111-4111-8111-111111111111"
const INV = "22222222-2222-4222-8222-222222222222"

/** Invoice of 114000 minor: net 100000 + 14% VAT 14000. */
const invoice = (over: Record<string, unknown> = {}, paidAmount = 0, creditedAmount = 0): CreditableInvoice =>
  ({ invoice: { id: INV, status: "POSTED", partyId: CUSTOMER, customerNameSnapshot: "Acme", totalAmount: 114000, withheldAmount: 0, taxAmount: 14000, currency: "EGP", ...over }, paidAmount, creditedAmount, creditedWithheldAmount: 0, refundedAmount: 0 }) as unknown as CreditableInvoice

function setup(opts: { allowed?: boolean; invoice?: CreditableInvoice | null; taxReversal?: SalesCreditNoteServiceDeps["taxReversal"] } = {}) {
  const notes = new Map<string, any>()
  const refunds: { sourceRef: string; amount: number }[] = []
  const found = opts.invoice === undefined ? invoice() : opts.invoice
  const repository = {
    transaction: async (fn: any) => fn({}),
    maxNumberSuffix: async () => notes.size,
    insert: async (_o: string, values: any) => {
      const row = { id: `cn-${notes.size + 1}`, ...values, createdAt: new Date(), updatedAt: new Date() }
      notes.set(row.id, row)
      return { ok: true, row }
    },
    findById: async (_o: string, id: string) => notes.get(id) ?? null,
    findDetail: async (_o: string, id: string) => notes.get(id) ?? null,
    list: async () => [...notes.values()],
    updateHeader: async (_o: string, id: string, patch: any) => void Object.assign(notes.get(id), patch),
    deleteById: async (_o: string, id: string) => void notes.delete(id),
    loadCreditableInvoice: async (_o: string, _i: string, o: any) => {
      if (!found) return null
      const posted = [...notes.values()].filter((n) => n.status === "POSTED" && n.id !== o?.excludeCreditNoteId)
      return {
        ...found,
        creditedAmount: found.creditedAmount + posted.reduce((s, n) => s + n.totalAmount, 0),
        creditedWithheldAmount: posted.reduce((s, n) => s + (n.withheldAmount ?? 0), 0),
        refundedAmount: refunds.reduce((s, r) => s + r.amount, 0),
      }
    },
    refundedForNote: async (_o: string, number: string) => refunds.filter((r) => r.sourceRef === number).reduce((s, r) => s + r.amount, 0),
  } as unknown as SalesCreditNoteRepository
  const postBusinessEvent = vi.fn(async (_a: any, _o: any, event: any) => {
    if (event?.event === "customer_refund") refunds.push({ sourceRef: event.sourceRef, amount: Number(event.amountMinor) })
    return { success: true, data: { id: "je-1" } }
  })
  const reverseJournalEntry = vi.fn(async () => ({ success: true, data: { id: "je-2" } }))
  const deps: SalesCreditNoteServiceDeps = {
    repository,
    accounting: { postBusinessEvent, reverseJournalEntry } as any,
    taxReversal: opts.taxReversal,
    permissions: { check: async () => opts.allowed ?? true },
    activityLog: { record: async () => undefined },
  }
  return { service: createSalesCreditNoteService(deps), notes, postBusinessEvent, reverseJournalEntry }
}

const input = { salesInvoiceId: INV, creditDate: "2026-11-26", amountMinor: "57000", reason: "Damaged on arrival" }

describe("sales credit note service", () => {
  it("needs permission", async () => {
    const { service } = setup({ allowed: false })
    const res = await service.create(ACTOR, ORG, input)
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("ROLE_PERMISSION_DENIED")
  })

  it("creates a draft CN-000001 and splits tax pro rata", async () => {
    const { service } = setup()
    const res = await service.create(ACTOR, ORG, input)
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.number).toBe("CN-000001")
      expect(res.data.status).toBe("DRAFT")
      expect(res.data.netAmount).toBe("50000")
      expect(res.data.taxAmount).toBe("7000")
      expect(res.data.total).toBe("57000")
      expect(res.data.customerName).toBe("Acme")
    }
  })

  it("#968: a fully paid invoice can be credited up to its total, never above", async () => {
    const { service } = setup({ invoice: invoice({}, 114000) })
    expect((await service.create(ACTOR, ORG, { ...input, amountMinor: "114000" })).success).toBe(true)
    const res = await service.create(ACTOR, ORG, { ...input, amountMinor: "114001" })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("SALES_CREDIT_NOTE_EXCEEDS_OUTSTANDING")
  })

  it("#968: refunds a posted credit on a paid invoice, once, and then refuses reversal", async () => {
    const { service, postBusinessEvent } = setup({ invoice: invoice({}, 114000) })
    const created = await service.create(ACTOR, ORG, input)
    if (!created.success) throw new Error("setup")
    expect((await service.post(ACTOR, ORG, created.data.id)).success).toBe(true)
    const over = await service.refund(ACTOR, ORG, created.data.id, { amountMinor: "57001", method: "cash", refundDate: "2026-11-27" })
    expect(over).toMatchObject({ success: false, error: "SALES_CREDIT_NOTE_REFUND_EXCEEDS" })
    const refunded = await service.refund(ACTOR, ORG, created.data.id, { amountMinor: "57000", method: "bank", refundDate: "2026-11-27" })
    expect(refunded.success, JSON.stringify(refunded)).toBe(true)
    const event = (postBusinessEvent.mock.calls.at(-1) as any[])[2]
    expect(event).toMatchObject({ event: "customer_refund", amountMinor: "57000", method: "bank", sourceRef: "CN-000001", date: "2026-11-27" })
    const again = await service.refund(ACTOR, ORG, created.data.id, { amountMinor: "1", method: "cash", refundDate: "2026-11-28" })
    expect(again).toMatchObject({ success: false, error: "SALES_CREDIT_NOTE_NOT_REFUNDABLE" })
    const reversed = await service.reverse(ACTOR, ORG, created.data.id, { reason: "Issued by mistake" })
    expect(reversed).toMatchObject({ success: false, error: "SALES_CREDIT_NOTE_REFUNDED" })
  })

  it("#968: an unpaid invoice credit is not refundable", async () => {
    const { service } = setup()
    const created = await service.create(ACTOR, ORG, input)
    if (!created.success) throw new Error("setup")
    expect((await service.post(ACTOR, ORG, created.data.id)).success).toBe(true)
    const res = await service.refund(ACTOR, ORG, created.data.id, { amountMinor: "1", method: "cash", refundDate: "2026-11-27" })
    expect(res).toMatchObject({ success: false, error: "SALES_CREDIT_NOTE_NOT_REFUNDABLE" })
  })

  it("refuses unposted or missing invoices and zero amounts", async () => {
    const draft = setup({ invoice: invoice({ status: "DRAFT" }) })
    const a = await draft.service.create(ACTOR, ORG, input)
    if (!a.success) expect(a.error).toBe("SALES_CREDIT_NOTE_INVOICE_NOT_POSTED")
    const none = setup({ invoice: null })
    const b = await none.service.create(ACTOR, ORG, input)
    if (!b.success) expect(b.error).toBe("SALES_CREDIT_NOTE_INVOICE_NOT_FOUND")
    const zero = setup()
    const c = await zero.service.create(ACTOR, ORG, { ...input, amountMinor: "0" })
    if (!c.success) expect(c.error).toBe("SALES_CREDIT_NOTE_AMOUNT_NOT_POSITIVE")
  })

  it("posts Dr Sales Returns and Output VAT, Cr Receivable through one business event", async () => {
    const { service, postBusinessEvent } = setup()
    const created = await service.create(ACTOR, ORG, input)
    if (!created.success) throw new Error("setup")
    const res = await service.post(ACTOR, ORG, created.data.id)
    expect(res.success).toBe(true)
    expect(postBusinessEvent).toHaveBeenCalledTimes(1)
    const event = (postBusinessEvent.mock.calls[0] as any[])[2]
    expect(event).toMatchObject({ event: "sale_return_revenue", netMinor: "50000", taxMinor: "7000", settlement: "receivable", sourceRef: "CN-000001" })
    if (res.success) expect(res.data.status).toBe("POSTED")
  })

  it("cannot post twice and cannot edit or delete once posted", async () => {
    const { service } = setup()
    const created = await service.create(ACTOR, ORG, input)
    if (!created.success) throw new Error("setup")
    await service.post(ACTOR, ORG, created.data.id)
    const again = await service.post(ACTOR, ORG, created.data.id)
    if (!again.success) expect(again.error).toBe("SALES_CREDIT_NOTE_ALREADY_POSTED")
    expect((await service.update(ACTOR, ORG, created.data.id, { reason: "x" })).success).toBe(false)
    expect((await service.delete(ACTOR, ORG, created.data.id)).success).toBe(false)
  })

  it("reverses a posted credit note with a reason and reverses its journal", async () => {
    const { service, reverseJournalEntry } = setup()
    const created = await service.create(ACTOR, ORG, input)
    if (!created.success) throw new Error("setup")
    expect((await service.reverse(ACTOR, ORG, created.data.id, { reason: "x" })).success).toBe(false)
    await service.post(ACTOR, ORG, created.data.id)
    const res = await service.reverse(ACTOR, ORG, created.data.id, { reason: "Issued by mistake" })
    expect(res.success).toBe(true)
    expect(reverseJournalEntry).toHaveBeenCalledTimes(1)
    if (res.success) expect(res.data.status).toBe("REVERSED")
  })

  it("re-checks the invoice when posting a draft and aborts without a journal if it no longer fits", async () => {
    const { service, postBusinessEvent, notes } = setup()
    const created = await service.create(ACTOR, ORG, input)
    if (!created.success) throw new Error("setup")
    notes.get(created.data.id).totalAmount = 999999
    const res = await service.post(ACTOR, ORG, created.data.id)
    expect(res.success).toBe(false)
    expect(postBusinessEvent).not.toHaveBeenCalled()
  })

  it("T9: credits its share of the invoice snapshot in the same transaction as the journal", async () => {
    const reverse = vi.fn(async () => ({ ok: true as const, written: 2, withheldMinor: 0n }))
    const { service } = setup({ taxReversal: { reverse } })
    const created = await service.create(ACTOR, ORG, input)
    if (!created.success) throw new Error("setup")
    const res = await service.post(ACTOR, ORG, created.data.id)
    expect(res.success).toBe(true)
    expect(reverse).toHaveBeenCalledTimes(1)
    const [org, call] = reverse.mock.calls[0] as unknown as [string, Record<string, unknown>]
    expect(org).toBe(ORG)
    expect(call).toMatchObject({
      originalId: INV,
      creditId: created.data.id,
      taxDate: "2026-11-26",
      originalNetMinor: 100000n,
      creditNetMinor: 50000n,
      creditTaxMinor: 7000n,
    })
  })

  it("rolls the posting back with its own code when the tax snapshot is refused", async () => {
    const { service } = setup({ taxReversal: { reverse: async () => ({ ok: false as const, error: "TAX_LINE_SNAPSHOT_EXISTS" }) } })
    const created = await service.create(ACTOR, ORG, input)
    if (!created.success) throw new Error("setup")
    const res = await service.post(ACTOR, ORG, created.data.id)
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("SALES_CREDIT_NOTE_TAX_REJECTED")
  })

  it("#972: a full credit of a withheld invoice reverses receivable and withholding receivable", async () => {
    const reverse = vi.fn(async () => ({ ok: true as const, written: 2, withheldMinor: 5000n }))
    const { service, postBusinessEvent, notes } = setup({ invoice: invoice({ withheldAmount: 5000 }), taxReversal: { reverse } })
    const created = await service.create(ACTOR, ORG, { ...input, amountMinor: "114000" })
    expect(created.success).toBe(true)
    if (!created.success) return
    expect(created.data).toMatchObject({ netAmount: "100000", taxAmount: "14000", withheldAmount: "5000", total: "114000" })
    const res = await service.post(ACTOR, ORG, created.data.id)
    expect(res.success).toBe(true)
    const event = (postBusinessEvent.mock.calls[0] as any[])[2]
    expect(event).toMatchObject({ event: "sale_return_revenue", netMinor: "100000", taxMinor: "14000", withheldMinor: "5000" })
    expect(notes.get(created.data.id).withheldAmount).toBe(5000)
  })

  it("#968: a half-paid withheld invoice credits up to the full gross; the cap is the invoice total", async () => {
    const { service } = setup({ invoice: invoice({ withheldAmount: 5000 }, 54500) })
    const full = await service.create(ACTOR, ORG, { ...input, amountMinor: "114000" })
    expect(full.success).toBe(true)
    const over = await service.create(ACTOR, ORG, { ...input, amountMinor: "114001" })
    expect(over.success).toBe(false)
    if (!over.success) expect(over.error).toBe("SALES_CREDIT_NOTE_EXCEEDS_OUTSTANDING")
  })
})

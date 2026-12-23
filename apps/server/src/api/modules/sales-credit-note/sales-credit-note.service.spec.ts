import { describe, expect, it, vi } from "vitest"
import { createSalesCreditNoteService } from "./sales-credit-note.service.js"
import type { CreditableInvoice, SalesCreditNoteRepository, SalesCreditNoteServiceDeps } from "./sales-credit-note.types.js"

const ORG = "org-1"
const ACTOR = "user-1"
const CUSTOMER = "11111111-1111-4111-8111-111111111111"
const INV = "22222222-2222-4222-8222-222222222222"
const RET = "33333333-3333-4333-8333-333333333333"

/** Invoice of 114000 minor: net 100000 + 14% VAT 14000. */
const invoice = (over: Record<string, unknown> = {}, paidAmount = 0, creditedAmount = 0): CreditableInvoice =>
  ({ invoice: { id: INV, status: "POSTED", partyId: CUSTOMER, customerNameSnapshot: "Acme", totalAmount: 114000, withheldAmount: 0, taxAmount: 14000, currency: "EGP", ...over }, paidAmount, creditedAmount }) as unknown as CreditableInvoice

function setup(opts: { allowed?: boolean; invoice?: CreditableInvoice | null; taxReversal?: SalesCreditNoteServiceDeps["taxReversal"]; salesReturn?: { id: string; partyId: string; status: string } | null } = {}) {
  const notes = new Map<string, any>()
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
    loadCreditableInvoice: async () => found,
    findReturn: async (_o: string, id: string) => (opts.salesReturn === undefined ? { id, partyId: CUSTOMER, status: "POSTED" } : opts.salesReturn),
  } as unknown as SalesCreditNoteRepository
  const postBusinessEvent = vi.fn(async () => ({ success: true, data: { id: "je-1" } }))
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

  it("refuses a credit above what is still owed after payments and credits", async () => {
    const { service } = setup({ invoice: invoice({}, 100000) })
    const res = await service.create(ACTOR, ORG, { ...input, amountMinor: "14001" })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("SALES_CREDIT_NOTE_EXCEEDS_OUTSTANDING")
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

  it("#972: payments settle the receivable share, so a half-paid withheld invoice credits at most half gross", async () => {
    const { service } = setup({ invoice: invoice({ withheldAmount: 5000 }, 54500) })
    const half = await service.create(ACTOR, ORG, { ...input, amountMinor: "57000" })
    expect(half.success).toBe(true)
    const over = await service.create(ACTOR, ORG, { ...input, amountMinor: "57001" })
    expect(over.success).toBe(false)
    if (!over.success) expect(over.error).toBe("SALES_CREDIT_NOTE_EXCEEDS_OUTSTANDING")
  })

  it("#967: a credit note created from a return persists the link", async () => {
    const { service, notes } = setup()
    const res = await service.create(ACTOR, ORG, { ...input, salesReturnId: RET })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.salesReturnId).toBe(RET)
      expect(notes.get(res.data.id).salesReturnId).toBe(RET)
    }
    const unlinked = await service.create(ACTOR, ORG, input)
    if (unlinked.success) expect(unlinked.data.salesReturnId).toBeNull()
  })

  it("#967: refuses a missing, unposted or other-customer return link", async () => {
    const missing = await setup({ salesReturn: null }).service.create(ACTOR, ORG, { ...input, salesReturnId: RET })
    if (!missing.success) expect(missing.error).toBe("SALES_CREDIT_NOTE_RETURN_NOT_FOUND")
    expect(missing.success).toBe(false)
    const draft = await setup({ salesReturn: { id: RET, partyId: CUSTOMER, status: "DRAFT" } }).service.create(ACTOR, ORG, { ...input, salesReturnId: RET })
    if (!draft.success) expect(draft.error).toBe("SALES_CREDIT_NOTE_RETURN_NOT_POSTED")
    expect(draft.success).toBe(false)
    const other = await setup({ salesReturn: { id: RET, partyId: "99999999-9999-4999-8999-999999999999", status: "POSTED" } }).service.create(ACTOR, ORG, { ...input, salesReturnId: RET })
    if (!other.success) expect(other.error).toBe("SALES_CREDIT_NOTE_RETURN_CUSTOMER_MISMATCH")
    expect(other.success).toBe(false)
  })

  it("#967: a draft can be linked to a return on update, and unlinked", async () => {
    const { service } = setup()
    const created = await service.create(ACTOR, ORG, input)
    if (!created.success) throw new Error("setup")
    const linked = await service.update(ACTOR, ORG, created.data.id, { salesReturnId: RET })
    expect(linked.success).toBe(true)
    if (linked.success) expect(linked.data.salesReturnId).toBe(RET)
    const unlinked = await service.update(ACTOR, ORG, created.data.id, { salesReturnId: null })
    if (unlinked.success) expect(unlinked.data.salesReturnId).toBeNull()
  })
})

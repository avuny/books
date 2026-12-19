import { describe, expect, it, vi } from "vitest"
import { createVendorPaymentService } from "./vendor-payment.service.js"
import type { PayableBill, VendorPaymentRepository, VendorPaymentServiceDeps } from "./vendor-payment.types.js"

const ORG = "org-1"
const ACTOR = "user-1"
const SUPPLIER = "11111111-1111-4111-8111-111111111111"
const BILL1 = "22222222-2222-4222-8222-222222222222"
const BILL2 = "33333333-3333-4333-8333-333333333333"

const bill = (id: string, over: Record<string, unknown> = {}, paidAmount = 0): PayableBill =>
  ({ bill: { id, status: "POSTED", partyId: SUPPLIER, totalAmount: 57000, currency: "EGP", ...over }, paidAmount }) as unknown as PayableBill

function setup(opts: { quota?: any; allowed?: boolean; bills?: PayableBill[]; loseLookupOnce?: boolean; preSeed?: any } = {}) {
  const payments = new Map<string, any>()
  const bills = opts.bills ?? [bill(BILL1), bill(BILL2, {}, 7000)]
  const repository = {
    transaction: async (fn: any) => fn({}),
    maxNumberSuffix: async () => payments.size,
    insertAggregate: async (_o: string, values: any, allocs: any[]) => {
      // The real unique index (org_id, idempotency_key): a key already present is a conflict, not a new row.
      if (values.idempotencyKey && [...payments.values()].some((p) => p.row.idempotencyKey === values.idempotencyKey)) {
        return { ok: false, reason: "idempotency_taken" }
      }
      const row = { id: `pay-${payments.size + 1}`, ...values, createdAt: new Date(), updatedAt: new Date() }
      payments.set(row.id, { row, allocations: allocs.map((a, i) => ({ id: `a-${i}`, vendorPaymentId: row.id, ...a })) })
      return { ok: true, row }
    },
    findAggregate: async (_o: string, id: string) => payments.get(id) ?? null,
    findDetail: async (_o: string, id: string) => payments.get(id) ?? null,
    list: async () => [...payments.values()],
    updateHeader: async (_o: string, id: string, patch: any) => void Object.assign(payments.get(id).row, patch),
    replaceAllocations: async (_o: string, id: string, allocs: any[]) => {
      payments.get(id).allocations = allocs.map((a, i) => ({ id: `a-${i}`, vendorPaymentId: id, ...a }))
    },
    deleteById: async (_o: string, id: string) => void payments.delete(id),
    findByIdempotencyKey: (() => {
      let calls = 0
      return async (_o: string, key: string) => {
        calls++
        // Simulates losing the race: the first lookup sees nothing, then the winner's row is there.
        if (opts.loseLookupOnce && calls === 1) return null
        return [...payments.values()].map((p) => p.row).find((r) => r.idempotencyKey === key) ?? null
      }
    })(),
    // #1713: mirrors the SQL - same supplier, same per-bill amounts, created inside the window,
    // reversed payments excluded.
    findDuplicate: async (_o: string, query: { partyId: string; allocations: readonly any[]; since: Date }) => {
      const wanted = new Map(query.allocations.map((a) => [a.vendorBillId, Number(a.amountMinor)]))
      for (const payment of [...payments.values()]) {
        if (payment.row.partyId !== query.partyId) continue
        if (payment.row.status === "REVERSED") continue
        if (new Date(payment.row.createdAt).getTime() < query.since.getTime()) continue
        if (payment.allocations.length !== wanted.size) continue
        if (payment.allocations.every((a: any) => wanted.get(a.vendorBillId) === a.allocatedAmount)) return payment
      }
      return null
    },
    loadPayableBills: async (_o: string, ids: string[]) => bills.filter((b) => ids.includes(b.bill.id)),
  } as unknown as VendorPaymentRepository
  if (opts.preSeed) payments.set(opts.preSeed.row.id, opts.preSeed)
  const postBusinessEvent = vi.fn(async () => ({ success: true, data: { id: "je-1" } }))
  const reverseJournalEntry = vi.fn(async () => ({ success: true, data: { id: "je-2" } }))
  const deps: VendorPaymentServiceDeps = {
    repository,
    quota: opts.quota,
    suppliers: { assertActiveVendor: async () => ({ ok: true }) },
    accounting: { postBusinessEvent, reverseJournalEntry } as any,
    permissions: { check: async () => opts.allowed ?? true },
    activityLog: { record: async () => undefined },
  }
  return { service: createVendorPaymentService(deps), postBusinessEvent, reverseJournalEntry, bills, payments }
}

const input = (allocs: { vendorBillId: string; amountMinor: string }[]) => ({
  partyId: SUPPLIER,
  paymentDate: "2026-11-26",
  method: "bank" as const,
  allocations: allocs,
})

describe("vendor payment service", () => {
  it("refuses without permission", async () => {
    const { service } = setup({ allowed: false })
    expect((await service.create(ACTOR, ORG, input([{ vendorBillId: BILL1, amountMinor: "100" }]))).success).toBe(false)
  })

  it("consumes one payment quota unit on create", async () => {
    const calls: any[] = []
    const { service } = setup({ quota: { consume: async (_tx: any, i: any) => (calls.push(i), { ok: true as const }) } })
    const res = await service.create(ACTOR, ORG, input([{ vendorBillId: BILL1, amountMinor: "20000" }]))
    expect(res.success && calls).toEqual([{ orgId: ORG, documentId: res.success ? res.data.id : "" }])
  })

  it("refuses with VENDOR_PAYMENT_LIMIT_REACHED when the quota is used up", async () => {
    const { service } = setup({ quota: { consume: async () => ({ ok: false as const, limit: 100, used: 100 }) } })
    const res = await service.create(ACTOR, ORG, input([{ vendorBillId: BILL1, amountMinor: "20000" }]))
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("VENDOR_PAYMENT_LIMIT_REACHED")
  })

  it("creates a draft whose amount is the sum of its allocations", async () => {
    const { service } = setup()
    const res = await service.create(ACTOR, ORG, input([{ vendorBillId: BILL1, amountMinor: "20000" }, { vendorBillId: BILL2, amountMinor: "30000" }]))
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.number).toBe("VP-000001")
    expect(res.data.amount).toBe("50000")
    expect(res.data.allocations).toHaveLength(2)
  })

  it("blocks paying more than what is outstanding (partial earlier payments count)", async () => {
    const { service } = setup()
    const ok1 = await service.create(ACTOR, ORG, input([{ vendorBillId: BILL2, amountMinor: "50000" }]))
    expect(ok1.success).toBe(true)
    const res = await service.create(ACTOR, ORG, input([{ vendorBillId: BILL2, amountMinor: "50001" }]))
    expect(!res.success && res.error).toBe("VENDOR_PAYMENT_EXCEEDS_OUTSTANDING")
  })

  it("blocks unposted bills, another supplier's bills and duplicates", async () => {
    const draft = setup({ bills: [bill(BILL1, { status: "DRAFT" })] })
    const a = await draft.service.create(ACTOR, ORG, input([{ vendorBillId: BILL1, amountMinor: "10" }]))
    expect(!a.success && a.error).toBe("VENDOR_PAYMENT_BILL_NOT_POSTED")
    const other = setup({ bills: [bill(BILL1, { partyId: "other" })] })
    const b = await other.service.create(ACTOR, ORG, input([{ vendorBillId: BILL1, amountMinor: "10" }]))
    expect(!b.success && b.error).toBe("VENDOR_PAYMENT_BILL_SUPPLIER_MISMATCH")
    const dup = setup()
    const c = await dup.service.create(ACTOR, ORG, input([{ vendorBillId: BILL1, amountMinor: "10" }, { vendorBillId: BILL1, amountMinor: "10" }]))
    expect(!c.success && c.error).toBe("VENDOR_PAYMENT_DUPLICATE_BILLS")
  })

  it("posts Dr AP / Cr bank by method and reverses with the journal", async () => {
    const { service, postBusinessEvent, reverseJournalEntry } = setup()
    const created = await service.create(ACTOR, ORG, input([{ vendorBillId: BILL1, amountMinor: "57000" }]))
    if (!created.success) throw new Error("setup")
    const early = await service.reverse(ACTOR, ORG, created.data.id, { reason: "x" })
    expect(early.success).toBe(false)
    const posted = await service.post(ACTOR, ORG, created.data.id)
    expect(posted.success).toBe(true)
    expect(postBusinessEvent).toHaveBeenCalledWith(
      ACTOR,
      ORG,
      expect.objectContaining({ event: "supplier_payment", amountMinor: "57000", method: "bank" }),
      expect.anything()
    )
    const again = await service.post(ACTOR, ORG, created.data.id)
    expect(!again.success && again.error).toBe("VENDOR_PAYMENT_ALREADY_POSTED")
    const rev = await service.reverse(ACTOR, ORG, created.data.id, { reason: "bounced" })
    expect(rev.success && rev.data.status).toBe("REVERSED")
    expect(reverseJournalEntry).toHaveBeenCalledTimes(1)
  })

  it("only drafts can be edited or deleted", async () => {
    const { service } = setup()
    const created = await service.create(ACTOR, ORG, input([{ vendorBillId: BILL1, amountMinor: "100" }]))
    if (!created.success) throw new Error("setup")
    const upd = await service.update(ACTOR, ORG, created.data.id, { allocations: [{ vendorBillId: BILL1, amountMinor: "200" }] })
    expect(upd.success && upd.data.amount).toBe("200")
    await service.post(ACTOR, ORG, created.data.id)
    const edit = await service.update(ACTOR, ORG, created.data.id, { notes: "x" })
    expect(!edit.success && edit.error).toBe("VENDOR_PAYMENT_NOT_EDITABLE")
    const del = await service.delete(ACTOR, ORG, created.data.id)
    expect(!del.success && del.error).toBe("VENDOR_PAYMENT_NOT_DELETABLE")
  })

  // #1649: a repeat submit of the same form must resolve to the payment the first submit made.
  it("returns the payment it already made for the same idempotency key", async () => {
    const { service, bills } = setup()
    const keyed = (amountMinor: string) => ({ ...input([{ vendorBillId: BILL1, amountMinor }]), idempotencyKey: "form-open-1" })
    const first = await service.create(ACTOR, ORG, keyed("40000"))
    if (!first.success) throw new Error("setup")
    // The first submit paid the bill in full; a retry of the same request must still resolve to it, not fail
    // EXCEEDS_OUTSTANDING and not mint a second payment.
    bills[0]!.paidAmount = 57000
    const second = await service.create(ACTOR, ORG, keyed("40000"))
    expect(second.success && second.data.id).toBe(first.data.id)
  })

  it("refuses the same idempotency key carrying a different request", async () => {
    const { service } = setup()
    const first = await service.create(ACTOR, ORG, { ...input([{ vendorBillId: BILL1, amountMinor: "10000" }]), idempotencyKey: "form-open-2" })
    expect(first.success).toBe(true)
    const second = await service.create(ACTOR, ORG, { ...input([{ vendorBillId: BILL1, amountMinor: "20000" }]), idempotencyKey: "form-open-2" })
    expect(!second.success && second.error).toBe("VENDOR_PAYMENT_IDEMPOTENCY_CONFLICT")
  })

  // #1713: closing and reopening the dialog mints a new idempotency key, so the key cannot see a
  // repeat. The same supplier and the same per-bill amounts inside the window is the same payment.
  it("absorbs a repeat recorded from a reopened dialog inside the window", async () => {
    const { service, payments } = setup()
    const a = await service.create(ACTOR, ORG, { ...input([{ vendorBillId: BILL1, amountMinor: "10000" }]), idempotencyKey: "form-open-3" })
    const b = await service.create(ACTOR, ORG, { ...input([{ vendorBillId: BILL1, amountMinor: "10000" }]), idempotencyKey: "form-open-4" })
    expect(a.success && b.success && b.data.id).toBe(a.success ? a.data.id : "")
    expect(payments.size).toBe(1)
  })

  it("absorbs the repeat even when the first payment fully paid the bills", async () => {
    const { service, bills, payments } = setup()
    const a = await service.create(ACTOR, ORG, { ...input([{ vendorBillId: BILL1, amountMinor: "57000" }]), idempotencyKey: "form-open-5" })
    if (!a.success) throw new Error("setup")
    bills[0]!.paidAmount = 57000
    // Without the absorb this is VENDOR_PAYMENT_EXCEEDS_OUTSTANDING, which is what a user saw and then
    // worked around by re-entering the payment.
    const b = await service.create(ACTOR, ORG, { ...input([{ vendorBillId: BILL1, amountMinor: "57000" }]), idempotencyKey: "form-open-6" })
    expect(b.success && b.data.id).toBe(a.data.id)
    expect(payments.size).toBe(1)
  })

  it("creates a second payment for the same amounts once the window has passed", async () => {
    const { service, payments } = setup()
    const a = await service.create(ACTOR, ORG, { ...input([{ vendorBillId: BILL1, amountMinor: "10000" }]), idempotencyKey: "form-open-7" })
    if (!a.success) throw new Error("setup")
    payments.get(a.data.id).row.createdAt = new Date(Date.now() - 6 * 60 * 1000)
    const b = await service.create(ACTOR, ORG, { ...input([{ vendorBillId: BILL1, amountMinor: "10000" }]), idempotencyKey: "form-open-8" })
    expect(b.success && a.data.id !== b.data.id).toBe(true)
  })

  it("does not absorb the same supplier with different per-bill amounts", async () => {
    const { service, payments } = setup()
    const a = await service.create(ACTOR, ORG, { ...input([{ vendorBillId: BILL1, amountMinor: "10000" }]), idempotencyKey: "form-open-9" })
    const b = await service.create(ACTOR, ORG, { ...input([{ vendorBillId: BILL1, amountMinor: "20000" }]), idempotencyKey: "form-open-10" })
    expect(b.success && a.success && a.data.id !== b.data.id).toBe(true)
    expect(payments.size).toBe(2)
  })

  it("refuses the same key when the amount matches but the bill does not", async () => {
    const { service } = setup()
    const first = await service.create(ACTOR, ORG, { ...input([{ vendorBillId: BILL1, amountMinor: "10000" }]), idempotencyKey: "form-open-5" })
    expect(first.success).toBe(true)
    const second = await service.create(ACTOR, ORG, { ...input([{ vendorBillId: BILL2, amountMinor: "10000" }]), idempotencyKey: "form-open-5" })
    expect(!second.success && second.error).toBe("VENDOR_PAYMENT_IDEMPOTENCY_CONFLICT")
  })

  it("refuses the same key when the method changed, which is the dialog's retry after a failed post", async () => {
    const { service } = setup()
    const first = await service.create(ACTOR, ORG, { ...input([{ vendorBillId: BILL1, amountMinor: "10000" }]), idempotencyKey: "form-open-6" })
    expect(first.success).toBe(true)
    const second = await service.create(ACTOR, ORG, {
      ...input([{ vendorBillId: BILL1, amountMinor: "10000" }]),
      method: "cash" as const,
      idempotencyKey: "form-open-6",
    })
    expect(!second.success && second.error).toBe("VENDOR_PAYMENT_IDEMPOTENCY_CONFLICT")
  })

  it("resolves to the winner when the lookup loses the race to a concurrent submit", async () => {
    const winner = {
      row: {
        id: "pay-winner",
        partyId: SUPPLIER,
        paymentDate: "2026-11-26",
        method: "bank",
        referenceNumber: null,
        paymentAccountId: null,
        notes: null,
        amount: 40000,
        currency: "EGP",
        status: "DRAFT",
        idempotencyKey: "race-1",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      allocations: [{ id: "a-w", vendorPaymentId: "pay-winner", vendorBillId: BILL1, allocatedAmount: 40000 }],
    }
    const { service } = setup({ loseLookupOnce: true, preSeed: winner })
    const res = await service.create(ACTOR, ORG, { ...input([{ vendorBillId: BILL1, amountMinor: "40000" }]), idempotencyKey: "race-1" })
    expect(res.success && res.data.id).toBe("pay-winner")
  })
})

import { describe, expect, it } from "vitest"
import { createPosSalePorts, type PosSaleContext, type PosSaleServices } from "./pos-sale.ports.js"
import type { PosSaleRecord } from "./pos-sale.engine.js"

const sale = (over: Partial<PosSaleRecord> = {}): PosSaleRecord => ({
  id: "s1", status: "PROCESSING", requestHash: "h", salesOrderId: null, salesDeliveryId: null,
  salesInvoiceId: null, customerPaymentId: null, failedStep: null, errorCode: null,
      taxStatus: "TAX_NOT_CONFIGURED", ...over,
})
const ctx = (method: "CASH" | "CARD" = "CASH"): PosSaleContext => ({
  actorId: "u", orgId: "o", partyId: "p", today: "2026-12-01", paymentAccountId: "acc", warehouseByLocation: { lo: "wh" },
  request: {
    paymentMethod: method,
    lines: [{ itemId: "i", quantity: "2", unitId: "un", locationId: "lo", unitPrice: "500", discountAmount: "0", taxRateBps: 1400 }],
  },
})
const good = <T>(data: T) => ({ success: true as const, data })
const bad = (error: string) => ({ success: false as const, error })

function fake(over: { [K in keyof PosSaleServices]?: Partial<PosSaleServices[K]> } = {}) {
  const calls: string[] = []
  const rec = <T>(name: string, r: T) => async (..._args: unknown[]) => (calls.push(name), r)
  const base: PosSaleServices = {
    orders: {
      create: rec("order.create", good({ id: "ord" })) as never,
      confirm: rec("order.confirm", good(null)) as never,
      get: rec("order.get", good({ lines: [{ id: "ol1", orderedQty: "2" }] })) as never,
      delete: rec("order.delete", good(null)) as never,
      cancel: rec("order.cancel", good(null)) as never,
    },
    deliveries: {
      createForOrder: rec("del.create", good({ id: "del" })) as never,
      post: rec("del.post", good(null)) as never,
      delete: rec("del.delete", good(null)) as never,
      reverse: rec("del.reverse", good(null)) as never,
    },
    invoices: {
      createFromDelivery: rec("inv.create", good({ id: "inv" })) as never,
      post: rec("inv.post", good(null)) as never,
      get: rec("inv.get", good({ id: "inv", partyId: "p", total: "1140" })) as never,
      delete: rec("inv.delete", good(null)) as never,
      reverse: rec("inv.reverse", good(null)) as never,
    },
    payments: {
      create: rec("pay.create", good({ id: "pay" })) as never,
      post: rec("pay.post", good(null)) as never,
      get: rec("pay.get", good({ number: "RC-1", method: "CASH" })) as never,
      delete: rec("pay.delete", good(null)) as never,
      reverse: rec("pay.reverse", good(null)) as never,
    },
  }
  for (const k of Object.keys(over) as Array<keyof PosSaleServices>) Object.assign(base[k], over[k])
  return { services: base, calls }
}

describe("pos-sale ports", () => {
  it("creates and confirms the order", async () => {
    const f = fake()
    expect(await createPosSalePorts(f.services, ctx()).createOrder(sale())).toEqual({ ok: true, id: "ord" })
    expect(f.calls).toEqual(["order.create", "order.confirm"])
  })

  it("removes the draft order when confirm fails", async () => {
    const f = fake({ orders: { confirm: async () => bad("SALES_ORDER_INSUFFICIENT_STOCK") } })
    expect(await createPosSalePorts(f.services, ctx()).createOrder(sale())).toEqual({ ok: false, code: "SALES_ORDER_INSUFFICIENT_STOCK" })
    expect(f.calls).toEqual(["order.create", "order.delete"])
  })

  it("delivers the full ordered quantity and posts", async () => {
    const f = fake()
    expect(await createPosSalePorts(f.services, ctx()).createDelivery(sale({ salesOrderId: "ord" }))).toEqual({ ok: true, id: "del" })
    expect(f.calls).toEqual(["order.get", "del.create", "del.post"])
  })

  it("deletes the draft delivery when posting fails", async () => {
    const f = fake({ deliveries: { post: async () => bad("SALES_DELIVERY_PROJECTION_CONFLICT") } })
    const r = await createPosSalePorts(f.services, ctx()).createDelivery(sale({ salesOrderId: "ord" }))
    expect(r).toEqual({ ok: false, code: "SALES_DELIVERY_PROJECTION_CONFLICT" })
    expect(f.calls).toContain("del.delete")
  })

  it("invoices from the delivery and posts", async () => {
    const f = fake()
    expect(await createPosSalePorts(f.services, ctx()).createInvoice(sale({ salesDeliveryId: "del" }))).toEqual({ ok: true, id: "inv" })
    expect(f.calls).toEqual(["inv.create", "inv.post"])
  })

  it("pays the invoice total in full, card uses the clearing account as bank", async () => {
    let seen: any
    const f = fake({ payments: { create: async (_a: string, _o: string, i: any) => ((seen = i), good({ id: "pay" })) } })
    expect(await createPosSalePorts(f.services, ctx("CARD")).recordPayment(sale({ salesInvoiceId: "inv" }))).toEqual({ ok: true, id: "pay" })
    expect(seen.method).toBe("bank")
    expect(seen.paymentAccountId).toBe("acc")
    expect(seen.allocations).toEqual([{ salesInvoiceId: "inv", amountMinor: "1140" }])
  })

  it("cash payments use the cash method", async () => {
    let seen: any
    const f = fake({ payments: { create: async (_a: string, _o: string, i: any) => ((seen = i), good({ id: "pay" })) } })
    await createPosSalePorts(f.services, ctx("CASH")).recordPayment(sale({ salesInvoiceId: "inv" }))
    expect(seen.method).toBe("cash")
  })

  it("compensates newest first with reversals and keeps going when one is already reversed", async () => {
    const f = fake({ invoices: { reverse: async () => bad("SALES_INVOICE_NOT_POSTED") } })
    await createPosSalePorts(f.services, ctx()).compensate(
      sale({ salesOrderId: "ord", salesDeliveryId: "del", salesInvoiceId: "inv", customerPaymentId: "pay" })
    )
    expect(f.calls).toEqual(["pay.reverse", "del.reverse", "order.cancel"])
  })

  it("compensation reports a failed invoice reversal instead of swallowing it", async () => {
    const f = fake({ invoices: { reverse: async () => bad("SALES_INVOICE_POSTING_FAILED") } })
    const r = await createPosSalePorts(f.services, ctx()).compensate(
      sale({ salesOrderId: "ord", salesDeliveryId: "del", salesInvoiceId: "inv", customerPaymentId: "pay" })
    )
    expect(r).toEqual({ ok: false, code: "SALES_INVOICE_POSTING_FAILED" })
    expect(f.calls).toEqual(["pay.reverse", "del.reverse", "order.cancel"])
  })

  it("compensation succeeds when every document is already reversed", async () => {
    const f = fake({ invoices: { reverse: async () => bad("SALES_INVOICE_NOT_POSTED") } })
    const r = await createPosSalePorts(f.services, ctx()).compensate(sale({ salesInvoiceId: "inv" }))
    expect(r).toEqual({ ok: true, id: "s1" })
  })

  it("compensates only what exists", async () => {
    const f = fake()
    await createPosSalePorts(f.services, ctx()).compensate(sale({ salesOrderId: "ord" }))
    expect(f.calls).toEqual(["order.cancel"])
  })
})

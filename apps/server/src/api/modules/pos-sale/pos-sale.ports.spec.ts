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
/** A refusal that also carries the refusing service own message, as every service `fail({ error, msg })` does. */
const badWith = (error: string, msg: string) => ({ success: false as const, error, msg })

/**
 * Fakes that behave like the real services where it matters here (#1549 review): a create honours the id it is
 * given, and a get only finds a document that already exists. `existing` is that set - a document left behind by
 * an attempt whose recording was lost is put there by a test, and the port has to adopt it instead of creating.
 */
function fake(
  over: { [K in keyof PosSaleServices]?: Partial<PosSaleServices[K]> } = {},
  existing: string[] = ["ord", "del", "inv"]
) {
  const calls: string[] = []
  const documents = new Set(existing)
  const rec = <T>(name: string, r: T) => async (..._args: unknown[]) => (calls.push(name), r)
  // The probe answers the same question the fake `get`s do, from the same set (#1694).
  const probeFor = (name: string) => async (_o: string, id: string) => {
    calls.push("probe." + name)
    return documents.has(id) ? { status: "POSTED" } : null
  }
  const base: PosSaleServices = {
    probe: {
      order: probeFor("order") as never,
      delivery: probeFor("delivery") as never,
      invoice: probeFor("invoice") as never,
      payment: probeFor("payment") as never,
    },
    orders: {
      create: (async (...args: unknown[]) => {
        calls.push("order.create")
        const opts = args[3] as { id?: string } | undefined
        return good({ id: opts?.id ?? "ord" })
      }) as never,
      confirm: rec("order.confirm", good(null)) as never,
      get: (async (_a: string, _o: string, id: string) => {
        calls.push("order.get")
        return documents.has(id) ? good({ status: "POSTED", lines: [{ id: "ol1", orderedQty: "2" }] }) : bad("SALES_ORDER_NOT_FOUND")
      }) as never,
      delete: rec("order.delete", good(null)) as never,
      cancel: rec("order.cancel", good(null)) as never,
    },
    deliveries: {
      createForOrder: (async (...args: unknown[]) => {
        calls.push("del.create")
        const opts = args[4] as { id?: string } | undefined
        return good({ id: opts?.id ?? "del" })
      }) as never,
      get: (async (_a: string, _o: string, id: string) => {
        calls.push("del.get")
        return documents.has(id) ? good({ status: "POSTED" }) : bad("SALES_DELIVERY_NOT_FOUND")
      }) as never,
      post: rec("del.post", good(null)) as never,
      delete: rec("del.delete", good(null)) as never,
      reverse: rec("del.reverse", good(null)) as never,
    },
    invoices: {
      createFromDelivery: (async (...args: unknown[]) => {
        calls.push("inv.create")
        const opts = args[4] as { id?: string } | undefined
        return good({ id: opts?.id ?? "inv" })
      }) as never,
      post: rec("inv.post", good(null)) as never,
      get: (async (_a: string, _o: string, id: string) => {
        calls.push("inv.get")
        if (id === "inv") return good({ id: "inv", partyId: "p", total: "1140" })
        return documents.has(id) ? good({ status: "POSTED" }) : bad("SALES_INVOICE_NOT_FOUND")
      }) as never,
      delete: rec("inv.delete", good(null)) as never,
      reverse: rec("inv.reverse", good(null)) as never,
    },
    payments: {
      create: (async (...args: unknown[]) => {
        calls.push("pay.create")
        const opts = args[3] as { id?: string } | undefined
        return good({ id: opts?.id ?? "pay" })
      }) as never,
      post: rec("pay.post", good(null)) as never,
      get: (async (_a: string, _o: string, id: string) => {
        calls.push("pay.get")
        return documents.has(id) ? good({ number: "RC-1", method: "CASH", status: "POSTED" }) : bad("CUSTOMER_PAYMENT_NOT_FOUND")
      }) as never,
      delete: rec("pay.delete", good(null)) as never,
      reverse: rec("pay.reverse", good(null)) as never,
    },
  }
  for (const k of Object.keys(over) as Array<keyof PosSaleServices>) Object.assign(base[k], over[k])
  return { services: base, calls, documents }
}

describe("pos-sale ports", () => {
  it("probes with the status-only read, not the document service's get (#1694)", async () => {
    const f = fake()
    expect(await createPosSalePorts(f.services, ctx()).createOrder(sale(), "doc-order")).toEqual({
      ok: true,
      id: "doc-order",
    })
    expect(f.calls[0]).toBe("probe.order")
    expect(f.calls).not.toContain("order.get")
  })

  it("adopts a document the probe finds, without creating a second (#1694)", async () => {
    const f = fake({}, ["doc-order"])
    expect(await createPosSalePorts(f.services, ctx()).createOrder(sale(), "doc-order")).toEqual({ ok: true, id: "doc-order" })
    expect(f.calls).toEqual(["probe.order"])
  })

  // #1689: on a fresh sale the engine knows no document can be there, so the port must not pay for the read.
  it("skips the probe on the order when the engine says nothing can be there (#1689)", async () => {
    const f = fake()
    expect(await createPosSalePorts(f.services, ctx()).createOrder(sale(), "doc-order", { probe: false })).toEqual({
      ok: true,
      id: "doc-order",
    })
    expect(f.calls).toEqual(["order.create", "order.confirm"])
  })

  it("skips the probe on delivery, invoice and payment too (#1689)", async () => {
    const f = fake()
    const ports = createPosSalePorts(f.services, ctx())
    await ports.createDelivery(sale({ salesOrderId: "ord" }), "doc-delivery", { probe: false })
    await ports.createInvoice(sale({ salesDeliveryId: "del" }), "doc-invoice", { probe: false })
    await ports.recordPayment(sale({ salesInvoiceId: "inv" }), "doc-payment", { probe: false })
    expect(f.calls.filter((c) => c.startsWith("probe."))).toEqual([])
  })

  // The read is what makes a resume adopt instead of posting twice, so it stays whenever it could find something.
  it("still probes when the engine does not rule a document out", async () => {
    const f = fake({}, ["doc-order"])
    expect(await createPosSalePorts(f.services, ctx()).createOrder(sale(), "doc-order", { probe: true })).toEqual({
      ok: true,
      id: "doc-order",
    })
    expect(f.calls).toEqual(["probe.order"])
  })

  it("creates and confirms the order", async () => {
    const f = fake()
    expect(await createPosSalePorts(f.services, ctx()).createOrder(sale(), "doc-order")).toEqual({ ok: true, id: "doc-order" })
    expect(f.calls).toEqual(["probe.order", "order.create", "order.confirm"])
  })

  it("removes the draft order when confirm fails", async () => {
    const f = fake({ orders: { confirm: async () => bad("SALES_ORDER_INSUFFICIENT_STOCK") } })
    expect(await createPosSalePorts(f.services, ctx()).createOrder(sale(), "doc-order")).toEqual({ ok: false, code: "SALES_ORDER_INSUFFICIENT_STOCK" })
    expect(f.calls).toEqual(["probe.order", "order.create", "order.delete"])
  })

  it("carries the refusing service message as the step detail (#1855)", async () => {
    // A cashier quick sale fails inside a step whose service knows which permission it refused. Without this the
    // route can only say ROLE_PERMISSION_DENIED, which tells an admin nothing they can act on.
    const detail = "You do not have permission to perform this action (missing confirm:sales-order)"
    const f = fake({ orders: { confirm: async () => badWith("ROLE_PERMISSION_DENIED", detail) } })
    expect(await createPosSalePorts(f.services, ctx()).createOrder(sale(), "doc-order")).toEqual({
      ok: false,
      code: "ROLE_PERMISSION_DENIED",
      detail,
    })
    expect(f.calls).toEqual(["probe.order", "order.create", "order.delete"])
  })

  it("omits the detail when the service gave no message", async () => {
    const f = fake({ orders: { confirm: async () => bad("SALES_ORDER_INSUFFICIENT_STOCK") } })
    expect(await createPosSalePorts(f.services, ctx()).createOrder(sale(), "doc-order")).toEqual({
      ok: false,
      code: "SALES_ORDER_INSUFFICIENT_STOCK",
    })
  })

  it("delivers the full ordered quantity and posts", async () => {
    const f = fake()
    expect(await createPosSalePorts(f.services, ctx()).createDelivery(sale({ salesOrderId: "ord" }), "doc-delivery")).toEqual({ ok: true, id: "doc-delivery" })
    expect(f.calls).toEqual(["probe.delivery", "order.get", "del.create", "del.post"])
  })

  it("deletes the draft delivery when posting fails", async () => {
    const f = fake({ deliveries: { post: async () => bad("SALES_DELIVERY_PROJECTION_CONFLICT") } })
    const r = await createPosSalePorts(f.services, ctx()).createDelivery(sale({ salesOrderId: "ord" }), "doc-delivery")
    expect(r).toEqual({ ok: false, code: "SALES_DELIVERY_PROJECTION_CONFLICT" })
    expect(f.calls).toContain("del.delete")
  })

  it("invoices from the delivery and posts", async () => {
    const f = fake()
    expect(await createPosSalePorts(f.services, ctx()).createInvoice(sale({ salesDeliveryId: "del" }), "doc-invoice")).toEqual({ ok: true, id: "doc-invoice" })
    expect(f.calls).toEqual(["probe.invoice", "inv.create", "inv.post"])
  })

  it("pays the invoice total in full, card uses the clearing account as bank", async () => {
    let seen: any
    const f = fake({ payments: { create: async (_a: string, _o: string, i: any, o: any) => ((seen = i), good({ id: o?.id ?? "pay" })) } })
    expect(await createPosSalePorts(f.services, ctx("CARD")).recordPayment(sale({ salesInvoiceId: "inv" }), "doc-payment")).toEqual({ ok: true, id: "doc-payment" })
    expect(seen.method).toBe("bank")
    expect(seen.paymentAccountId).toBe("acc")
    expect(seen.allocations).toEqual([{ salesInvoiceId: "inv", amountMinor: "1140" }])
  })

  it("cash payments use the cash method", async () => {
    let seen: any
    const f = fake({ payments: { create: async (_a: string, _o: string, i: any, o: any) => ((seen = i), good({ id: o?.id ?? "pay" })) } })
    await createPosSalePorts(f.services, ctx("CASH")).recordPayment(sale({ salesInvoiceId: "inv" }), "doc-payment")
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

  it("adopts an order left behind by an attempt whose recording was lost", async () => {
    const f = fake({}, ["doc-order"])
    // The order exists with the id this step derives, so it is adopted and nothing is created again.
    expect(await createPosSalePorts(f.services, ctx()).createOrder(sale(), "doc-order")).toEqual({ ok: true, id: "doc-order" })
    expect(f.calls).toEqual(["probe.order"])
  })

  it("confirms an adopted order that was left as a draft", async () => {
    const f = fake({ probe: { order: async () => ({ status: "DRAFT" }) } as never })
    expect(await createPosSalePorts(f.services, ctx()).createOrder(sale(), "doc-order")).toEqual({ ok: true, id: "doc-order" })
    expect(f.calls).toEqual(["order.confirm"])
  })

  it("posts an adopted delivery that was left unposted", async () => {
    const f = fake({ probe: { delivery: async () => ({ status: "DRAFT" }) } as never })
    expect(await createPosSalePorts(f.services, ctx()).createDelivery(sale({ salesOrderId: "ord" }), "doc-delivery")).toEqual({ ok: true, id: "doc-delivery" })
    expect(f.calls).toEqual(["del.post"])
  })
})

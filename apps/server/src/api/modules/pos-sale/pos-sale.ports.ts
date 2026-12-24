import type { CreatePosSale } from "@avuny/contracts"
import type {
  PosSalePorts,
  PosSaleRecord,
  StepOutcome,
  StepPortOptions,
} from "./pos-sale.engine.js"

type Res<T> = { success: true; data: T } | { success: false; error: string; msg?: string }

/**
 * The slice of each document service the quick sale uses. The real services satisfy these shapes, tests pass fakes.
 * Every call is made as the cashier, so the cashier's own permissions apply to every document.
 */
export interface PosSaleServices {
  /**
   * A status-only read of a document this sale would have created (#1694).
   *
   * The step ports probe before creating so a retry adopts instead of posting twice, and they only ever read
   * `.status`. Going through the document service's `get` for that costs a permission resolve plus an aggregate
   * load, two subrequests; this is one read.
   */
  probe: {
    order(orgId: string, id: string): Promise<{ status?: string } | null>
    delivery(orgId: string, id: string): Promise<{ status?: string } | null>
    invoice(orgId: string, id: string): Promise<{ status?: string } | null>
    payment(orgId: string, id: string): Promise<{ status?: string } | null>
  }

  orders: {
    create(
      actorId: string,
      orgId: string,
      input: {
        partyId: string
        orderDate: string
        lines: Array<{
          itemId: string
          warehouseId: string
          locationId: string
          unitId: string
          orderedQty: string
          unitPrice: string
          discountAmount: string
          discountRateBps: number
          taxRateBps: number
          /** Set when the classifier resolved a tax code for the sale; the order prices the code. */
          taxCodeId?: string | null
        }>
      },
      opts?: { skipQuota?: boolean; id?: string }
    ): Promise<Res<{ id: string }>>
    confirm(actorId: string, orgId: string, id: string): Promise<Res<unknown>>
    get(
      actorId: string,
      orgId: string,
      id: string
    ): Promise<Res<{ status?: string; lines: Array<{ id: string; orderedQty: string }> }>>
    delete(actorId: string, orgId: string, id: string): Promise<Res<unknown>>
    cancel(
      actorId: string,
      orgId: string,
      id: string,
      input: { reason: string }
    ): Promise<Res<unknown>>
  }
  deliveries: {
    createForOrder(
      actorId: string,
      orgId: string,
      orderId: string,
      input: {
        deliveryDate: string
        lines: Array<{ salesOrderLineId: string; quantity: string }>
      },
      opts?: { id?: string }
    ): Promise<Res<{ id: string }>>
    get(actorId: string, orgId: string, id: string): Promise<Res<{ status?: string }>>
    post(actorId: string, orgId: string, id: string): Promise<Res<unknown>>
    delete(actorId: string, orgId: string, id: string): Promise<Res<unknown>>
    reverse(
      actorId: string,
      orgId: string,
      id: string,
      input: { reason: string }
    ): Promise<Res<unknown>>
  }
  invoices: {
    createFromDelivery(
      actorId: string,
      orgId: string,
      deliveryId: string,
      input: {
        invoiceDate: string
        dueDate: string
      },
      opts?: { skipQuota?: boolean; id?: string }
    ): Promise<Res<{ id: string }>>
    post(actorId: string, orgId: string, id: string): Promise<Res<unknown>>
    get(
      actorId: string,
      orgId: string,
      id: string
    ): Promise<
      Res<{
        id: string
        partyId: string
        total: string
        /** POSTED once the invoice has posted; the payment step and step recovery both read it. */
        status?: string
        number?: string
        invoiceDate?: string
        customerName?: string | null
        currency?: string
        subtotal?: string
        discountAmount?: string
        taxAmount?: string
        lines?: Array<{
          itemName?: string | null
          unitSymbol?: string | null
          quantity: string
          unitPrice: string
          discountAmount: string
          taxRateBps: number
          lineTotal: string
        }>
      }>
    >
    delete(actorId: string, orgId: string, id: string): Promise<Res<unknown>>
    reverse(
      actorId: string,
      orgId: string,
      id: string,
      input: { reason: string }
    ): Promise<Res<unknown>>
  }
  payments: {
    get(
      actorId: string,
      orgId: string,
      id: string
    ): Promise<Res<{ number?: string; method: string; status?: string }>>
    create(
      actorId: string,
      orgId: string,
      input: {
        partyId: string
        paymentDate: string
        method: "cash" | "bank"
        referenceNumber: string | null
        paymentAccountId: string | null
        notes: string
        allocations: Array<{ salesInvoiceId: string; amountMinor: string }>
      },
      opts?: { skipQuota?: boolean; id?: string }
    ): Promise<Res<{ id: string }>>
    post(actorId: string, orgId: string, id: string): Promise<Res<unknown>>
    delete(actorId: string, orgId: string, id: string): Promise<Res<unknown>>
    reverse(
      actorId: string,
      orgId: string,
      id: string,
      input: { reason: string }
    ): Promise<Res<unknown>>
  }
}

export interface PosSaleContext {
  actorId: string
  orgId: string
  /** Customer id, or the walk-in customer. */
  partyId: string
  /** Organization-local date, YYYY-MM-DD. */
  today: string
  request: Pick<CreatePosSale, "lines" | "paymentMethod"> & {
    /** Tax code the classifier resolved for this sale, or null when the organization has no tax configuration. */
    taxCodeId?: string | null
  }
  /** Cash: the chosen account, or null for the organization's default. Card: the Card Clearing payment account. */
  paymentAccountId: string | null
  /** Warehouse of each stock location used by the sale (the order line needs both). */
  warehouseByLocation: Record<string, string>
}

const REVERSE_REASON = "Quick sale reversed"
const fail = (code: string, detail?: string): StepOutcome =>
  detail ? { ok: false, code, detail } : { ok: false, code }

/**
 * Quick sale ports over the existing sales documents. A step that leaves a half-made document behind removes it
 * again, so a retry never finds a stray draft. Compensation uses reversal documents only, newest first, and
 * ignores a document that is already reversed, so it is safe to repeat.
 */
export function createPosSalePorts(
  s: PosSaleServices,
  c: PosSaleContext
): PosSalePorts {
  const { actorId: a, orgId: o } = c
  return {
    async createOrder(_sale, documentId, opts?: StepPortOptions) {
      // A retry after a lost recording (#1549 review): the order exists with this id, so adopt it - confirming
      // it if the previous attempt died between the create and the confirm - instead of posting a second one.
      // The engine tells us when that is impossible (#1689), and then the read is not made at all.
      const existing = opts?.probe === false ? null : await s.probe.order(o, documentId)
      if (existing) {
        if (existing.status === "DRAFT") {
          const confirmed = await s.orders.confirm(a, o, documentId)
          if (!confirmed.success) return fail(confirmed.error, confirmed.msg)
        }
        return { ok: true, id: documentId }
      }
      const created = await s.orders.create(
        a,
        o,
        {
          partyId: c.partyId,
          orderDate: c.today,
          lines: c.request.lines.map((l) => ({
            itemId: l.itemId,
            warehouseId: c.warehouseByLocation[l.locationId]!,
            locationId: l.locationId,
            unitId: l.unitId,
            orderedQty: l.quantity,
            unitPrice: l.unitPrice,
            discountAmount: l.discountAmount,
            discountRateBps: 0,
            taxRateBps: l.taxRateBps,
            taxCodeId: c.request.taxCodeId ?? null,
          })),
          // The sale counts once as a pos_sale. Its generated order is an internal artifact (DOCUMENT-QUOTAS.md, answer 3).
        },
        { skipQuota: true, id: documentId }
      )
      if (!created.success) return fail(created.error, created.msg)
      const confirmed = await s.orders.confirm(a, o, created.data.id)
      if (!confirmed.success) {
        await s.orders.delete(a, o, created.data.id)
        return fail(confirmed.error, confirmed.msg)
      }
      return { ok: true, id: created.data.id }
    },

    async createDelivery(sale: PosSaleRecord, documentId, opts?: StepPortOptions) {
      if (!sale.salesOrderId) return fail("POS_SALE_ORDER_MISSING")
      const existing = opts?.probe === false ? null : await s.probe.delivery(o, documentId)
      if (existing) {
        if (existing.status === "DRAFT") {
          const posted = await s.deliveries.post(a, o, documentId)
          if (!posted.success) return fail(posted.error, posted.msg)
        }
        return { ok: true, id: documentId }
      }
      const order = await s.orders.get(a, o, sale.salesOrderId)
      if (!order.success) return fail(order.error, order.msg)
      const created = await s.deliveries.createForOrder(
        a,
        o,
        sale.salesOrderId,
        {
          deliveryDate: c.today,
          lines: order.data.lines.map((l) => ({
            salesOrderLineId: l.id,
            quantity: l.orderedQty,
          })),
        },
        { id: documentId }
      )
      if (!created.success) return fail(created.error, created.msg)
      const posted = await s.deliveries.post(a, o, created.data.id)
      if (!posted.success) {
        await s.deliveries.delete(a, o, created.data.id)
        return fail(posted.error, posted.msg)
      }
      return { ok: true, id: created.data.id }
    },

    async createInvoice(sale: PosSaleRecord, documentId, opts?: StepPortOptions) {
      if (!sale.salesDeliveryId) return fail("POS_SALE_DELIVERY_MISSING")
      const existing = opts?.probe === false ? null : await s.probe.invoice(o, documentId)
      if (existing) {
        if (existing.status === "DRAFT") {
          const posted = await s.invoices.post(a, o, documentId)
          if (!posted.success) return fail(posted.error, posted.msg)
        }
        return { ok: true, id: documentId }
      }
      const created = await s.invoices.createFromDelivery(
        a,
        o,
        sale.salesDeliveryId,
        {
          invoiceDate: c.today,
          dueDate: c.today,
          // The sale counts once as a pos_sale. Its generated invoice is an internal artifact (DOCUMENT-QUOTAS.md, answer 3).
        },
        { skipQuota: true, id: documentId }
      )
      if (!created.success) return fail(created.error, created.msg)
      const posted = await s.invoices.post(a, o, created.data.id)
      if (!posted.success) {
        await s.invoices.delete(a, o, created.data.id)
        return fail(posted.error, posted.msg)
      }
      return { ok: true, id: created.data.id }
    },

    async recordPayment(sale: PosSaleRecord, documentId, opts?: StepPortOptions) {
      if (!sale.salesInvoiceId) return fail("POS_SALE_INVOICE_MISSING")
      const existing = opts?.probe === false ? null : await s.probe.payment(o, documentId)
      if (existing) {
        if (existing.status !== "POSTED") {
          const posted = await s.payments.post(a, o, documentId)
          if (!posted.success) return fail(posted.error, posted.msg)
        }
        return { ok: true, id: documentId }
      }
      const invoice = await s.invoices.get(a, o, sale.salesInvoiceId)
      if (!invoice.success) return fail(invoice.error, invoice.msg)
      const draft = await s.payments.create(
        a,
        o,
        {
          partyId: invoice.data.partyId,
          paymentDate: c.today,
          method: c.request.paymentMethod === "CASH" ? "cash" : "bank",
          referenceNumber: null,
          paymentAccountId: c.paymentAccountId,
          notes: "Quick sale",
          allocations: [
            {
              salesInvoiceId: invoice.data.id,
              amountMinor: invoice.data.total,
            },
          ],
        },
        { skipQuota: true, id: documentId }
      )
      if (!draft.success) return fail(draft.error, draft.msg)
      const posted = await s.payments.post(a, o, draft.data.id)
      if (!posted.success) {
        await s.payments.delete(a, o, draft.data.id)
        return fail(posted.error, posted.msg)
      }
      return { ok: true, id: draft.data.id }
    },

    async compensate(sale: PosSaleRecord) {
      // Attempt every reversal newest first, but report the first real failure: a document
      // that is already reversed (or an order already cancelled) is the desired end state,
      // anything else (e.g. a closed period) means compensation did not finish.
      const alreadyDone = new Set([
        "CUSTOMER_PAYMENT_NOT_POSTED",
        "SALES_INVOICE_NOT_POSTED",
        "SALES_DELIVERY_NOT_POSTED",
        "SALES_ORDER_ALREADY_CANCELLED",
      ])
      let failure: string | null = null
      const attempt = async (run: () => Promise<Res<unknown>>) => {
        const r = await run()
        if (!r.success && !alreadyDone.has(r.error) && failure === null)
          failure = r.error
      }
      if (sale.customerPaymentId)
        await attempt(() =>
          s.payments.reverse(a, o, sale.customerPaymentId!, {
            reason: REVERSE_REASON,
          })
        )
      if (sale.salesInvoiceId)
        await attempt(() =>
          s.invoices.reverse(a, o, sale.salesInvoiceId!, {
            reason: REVERSE_REASON,
          })
        )
      if (sale.salesDeliveryId)
        await attempt(() =>
          s.deliveries.reverse(a, o, sale.salesDeliveryId!, {
            reason: REVERSE_REASON,
          })
        )
      if (sale.salesOrderId)
        await attempt(() =>
          s.orders.cancel(a, o, sale.salesOrderId!, { reason: REVERSE_REASON })
        )
      return failure === null
        ? { ok: true as const, id: sale.id }
        : fail(failure)
    },
  }
}

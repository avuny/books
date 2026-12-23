import { and, eq } from "drizzle-orm"
import { customerPayments, salesDeliveries, salesInvoices, salesOrders } from "@avuny/db"
import { db } from "../../db.js"
import { customerPaymentService } from "../customer-payment/index.js"
import { salesDeliveryService } from "../sales-delivery/deps.js"
import { salesInvoiceService } from "../sales-invoice/deps.js"
import { orgSettingsAdapter, salesOrderService } from "../sales-order/deps.js"
import { permissionResolver } from "../role/index.js"
import { createPosSaleService, type PosSaleService } from "./pos-sale.service.js"


/**
 * One status-only read per document, for the quick sale's adoption probe (#1689, #1694).
 *
 * Each step asks "does a document with this id already exist, and is it still a draft" before creating one, so a
 * retry after a lost recording adopts it instead of posting a second. The document service's `get` answers that
 * with a permission resolve plus an aggregate load - two subrequests - and the probe only ever reads `.status`.
 *
 * No permission check here on purpose: the id is derived from a sale the caller created, so the question is about
 * a document that request already owns, and the create path the probe protects checks permission itself.
 */
const probe = {
  async order(orgId: string, id: string) {
    const [row] = await db
      .select({ status: salesOrders.status })
      .from(salesOrders)
      .where(and(eq(salesOrders.orgId, orgId), eq(salesOrders.id, id)))
      .limit(1)
    return row ?? null
  },
  async delivery(orgId: string, id: string) {
    const [row] = await db
      .select({ status: salesDeliveries.status })
      .from(salesDeliveries)
      .where(and(eq(salesDeliveries.orgId, orgId), eq(salesDeliveries.id, id)))
      .limit(1)
    return row ?? null
  },
  async invoice(orgId: string, id: string) {
    const [row] = await db
      .select({ status: salesInvoices.status })
      .from(salesInvoices)
      .where(and(eq(salesInvoices.orgId, orgId), eq(salesInvoices.id, id)))
      .limit(1)
    return row ?? null
  },
  async payment(orgId: string, id: string) {
    const [row] = await db
      .select({ status: customerPayments.status })
      .from(customerPayments)
      .where(and(eq(customerPayments.orgId, orgId), eq(customerPayments.id, id)))
      .limit(1)
    return row ?? null
  },
}

let _service: PosSaleService | undefined

export function getPosSaleService(): PosSaleService {
  return (_service ??= createPosSaleService({
    db,
    services: {
      orders: salesOrderService,
      deliveries: salesDeliveryService,
      invoices: salesInvoiceService,
      payments: customerPaymentService,
      probe,
    } as never,
    permissions: permissionResolver,
    orgSettings: orgSettingsAdapter,
  }))
}

export const posSaleService = new Proxy({} as PosSaleService, {
  get(_target, prop) {
    return (getPosSaleService() as any)[prop]
  },
})

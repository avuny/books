import { db } from "../../db.js"
import { customerPaymentService } from "../customer-payment/index.js"
import { salesDeliveryService } from "../sales-delivery/deps.js"
import { salesInvoiceService } from "../sales-invoice/deps.js"
import { orgSettingsAdapter, salesOrderService } from "../sales-order/deps.js"
import { createPosSaleService, type PosSaleService } from "./pos-sale.service.js"

let _service: PosSaleService | undefined

export function getPosSaleService(): PosSaleService {
  return (_service ??= createPosSaleService({
    db,
    services: {
      orders: salesOrderService,
      deliveries: salesDeliveryService,
      invoices: salesInvoiceService,
      payments: customerPaymentService,
    } as never,
    orgSettings: orgSettingsAdapter,
  }))
}

export const posSaleService = new Proxy({} as PosSaleService, {
  get(_target, prop) {
    return (getPosSaleService() as any)[prop]
  },
})

import type { PosSale } from "@avuny/contracts"

/** What the client needs to know about a sale in progress, from the create and advance responses. */
export type SaleProgress = Pick<
  PosSale,
  "id" | "status" | "salesOrderId" | "salesDeliveryId" | "salesInvoiceId" | "customerPaymentId"
>

export type SaleStep = "DELIVERY" | "INVOICE" | "PAYMENT"

/**
 * Which document the next request will post (#1549). A quick sale is driven one document at a time because a
 * single request that made all four exceeded the Worker subrequest budget, so the client shows the cashier what
 * is being posted right now instead of one anonymous wait.
 */
export function nextStep(sale: SaleProgress): SaleStep {
  if (!sale.salesDeliveryId) return "DELIVERY"
  if (!sale.salesInvoiceId) return "INVOICE"
  return "PAYMENT"
}

export const STEP_LABEL_KEY: Record<SaleStep, string> = {
  DELIVERY: "ui.step.delivery",
  INVOICE: "ui.step.invoice",
  PAYMENT: "ui.step.payment",
}

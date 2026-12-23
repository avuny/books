import type { SalesInvoiceDto } from "../types"

/**
 * Invoices a list create path may offer: posted, with money still owed.
 * A fully paid invoice is excluded — neither a payment nor a credit note can
 * exceed what is still owed, and there is no refund/customer-credit document
 * yet (#1554 ruling (b), #968).
 */
export function eligibleInvoices(
  invoices: SalesInvoiceDto[]
): SalesInvoiceDto[] {
  return invoices.filter(
    (b) => b.status === "POSTED" && BigInt(b.outstandingAmount) > 0n
  )
}

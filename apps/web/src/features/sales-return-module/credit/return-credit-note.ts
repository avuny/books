import type { SalesInvoiceDto } from "../../sales-invoice-module/types"
import type { SalesReturnDto } from "../types"

/**
 * The invoice a sales return came from, resolved from what the client already has (#2167).
 *
 * Both halves of the link are in the DTOs: the return carries `salesDeliveryId`, and every
 * invoice line carries the `salesDeliveryId`/`salesDeliveryLineId` it was billed from. So the
 * match needs no endpoint of its own - but it must never guess. A delivery invoiced in two
 * documents returns both, and the person picks; nothing is credited on a coin toss.
 *
 * Only invoices a credit can still be issued against are offered: posted, with money still owed.
 * The rule is `eligibleInvoices` (sales-invoice-module/list/eligible-invoices.ts) applied to the
 * matches rather than to the whole list, so a return whose invoice is fully paid offers nothing
 * instead of offering a dialog that cannot succeed.
 */
export function invoicesForReturn(
  salesReturn: Pick<SalesReturnDto, "salesDeliveryId">,
  invoices: readonly SalesInvoiceDto[]
): SalesInvoiceDto[] {
  const deliveryId = salesReturn.salesDeliveryId
  return invoices.filter(
    (invoice) =>
      invoice.status === "POSTED" &&
      BigInt(invoice.outstandingAmount) > 0n &&
      invoice.lines.some((line) => line.salesDeliveryId === deliveryId)
  )
}

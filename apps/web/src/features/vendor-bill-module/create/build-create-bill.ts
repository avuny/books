import type { CreateVendorBillInput } from "@avuny/contracts/vendor-bill"

import {
  percentToBps,
  toMinorUnits,
} from "../../purchase-order-module/lib/money-input"

export type CreateBillLineInput = {
  quantity: string
  netAmount: string
  taxRate: string
}

/** One receipt line the bill may invoice, with what the receipt itself says it carried. */
export type CreateBillSourceLine = {
  purchaseReceiptLineId: string
  acceptedQty: string
  receiptValue: string
}

export type CreateBillHeader = {
  partyId: string
  supplierInvoiceNumber: string
  invoiceDate: string
  dueDate: string
  notes: string
}

type Result =
  | { ok: true; data: CreateVendorBillInput }
  | { ok: false; reason: "date" | "quantity" | "amount" | "tax" | "empty" }

const QTY = /^\d+(\.\d+)?$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * A bill typed from the supplier's invoice rather than prefilled from one receipt (#1652).
 *
 * A line counts when its quantity is filled in. Nothing is computed: the quantity is checked against what the
 * receipt accepted, which is the only figure this screen holds, and the server decides whether any of it is
 * still billable. That means the form can be refused for a quantity the server knows better than the screen,
 * which is the right way round on a money path. Values are typed in major units and sent in minor units.
 */
export function buildCreateBill(
  header: CreateBillHeader,
  sources: readonly CreateBillSourceLine[],
  rows: Record<string, CreateBillLineInput>,
  currencyDigits: number
): Result {
  const invoiceDate = header.invoiceDate.trim()
  if (!DATE.test(invoiceDate)) return { ok: false, reason: "date" }

  const lines: CreateVendorBillInput["lines"] = []
  for (const src of sources) {
    const row = rows[src.purchaseReceiptLineId]
    if (!row || row.quantity.trim() === "") continue
    const qty = row.quantity.trim()
    if (!QTY.test(qty) || Number(qty) <= 0)
      return { ok: false, reason: "quantity" }
    if (Number(qty) > Number(src.acceptedQty))
      return { ok: false, reason: "quantity" }
    const minor = toMinorUnits(row.netAmount, currencyDigits)
    if (minor === null) return { ok: false, reason: "amount" }
    // A blank rate is a line with no tax, which is what the invoice says when it shows none. The tax module's
    // codes are not offered here yet: a coded line prices itself on the server, and this screen has no picker.
    const bps = percentToBps(row.taxRate)
    if (bps === null) return { ok: false, reason: "tax" }
    lines.push({
      purchaseReceiptLineId: src.purchaseReceiptLineId,
      billedQty: qty,
      netAmountMinor: minor,
      taxRateBps: bps,
    })
  }
  if (lines.length === 0) return { ok: false, reason: "empty" }

  const number = header.supplierInvoiceNumber.trim()
  const dueDate = header.dueDate.trim()
  const notes = header.notes.trim()
  return {
    ok: true,
    data: {
      partyId: header.partyId,
      invoiceDate,
      ...(number ? { supplierInvoiceNumber: number } : {}),
      ...(dueDate ? { dueDate } : {}),
      ...(notes ? { notes } : {}),
      lines,
    },
  }
}

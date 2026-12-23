import {
  UpdateVendorBillSchema,
  type UpdateVendorBillInput,
} from "@avuny/contracts/vendor-bill"
import {
  percentToBps,
  toMinorUnits,
} from "../../purchase-order-module/lib/money-input"

export type BillEditLine = {
  purchaseReceiptLineId: string
  billedQty: string
  /** Net amount as printed on the supplier invoice, decimal major units as typed. */
  netAmount: string
  /** Percent as typed, e.g. "14". */
  taxRate: string
  /** Tax module code of the line. A coded line is resent with its code and no rate. */
  taxCodeId?: string | null
  description: string
}

export type BillEditValues = {
  supplierInvoiceNumber: string
  invoiceDate: string
  /** Empty means "calculate from the payment term". */
  dueDate: string
  notes: string
  lines: BillEditLine[]
}

export type BuildBillUpdateResult =
  | { ok: true; data: UpdateVendorBillInput }
  | {
      ok: false
      message: "invalid-money" | "invalid-rate" | string
      code?: string
    }

/** Turn the edit form into the PATCH body. Lines with a blank or zero quantity are removed from the draft. */
export function buildBillUpdate(
  values: BillEditValues,
  digits: number
): BuildBillUpdateResult {
  const lines = []
  for (const l of values.lines) {
    if (l.billedQty.trim() === "" || Number(l.billedQty) === 0) continue
    const netAmountMinor = toMinorUnits(l.netAmount || "0", digits)
    if (netAmountMinor === null) return { ok: false, message: "invalid-money" }
    const taxRateBps = l.taxCodeId ? 0 : percentToBps(l.taxRate)
    if (taxRateBps === null) return { ok: false, message: "invalid-rate" }
    lines.push({
      purchaseReceiptLineId: l.purchaseReceiptLineId,
      billedQty: l.billedQty.trim(),
      netAmountMinor,
      taxRateBps,
      ...(l.taxCodeId ? { taxCodeId: l.taxCodeId } : {}),
      description: l.description.trim() || null,
    })
  }
  const parsed = UpdateVendorBillSchema.safeParse({
    supplierInvoiceNumber: values.supplierInvoiceNumber.trim() || null,
    invoiceDate: values.invoiceDate,
    dueDate: values.dueDate || null,
    notes: values.notes.trim() || null,
    lines,
  })
  if (!parsed.success)
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "invalid",
      code: parsed.error.issues[0]?.code ?? "custom",
    }
  return { ok: true, data: parsed.data }
}

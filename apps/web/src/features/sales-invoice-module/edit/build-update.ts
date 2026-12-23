import {
  UpdateSalesInvoiceSchema,
  type UpdateSalesInvoiceInput,
} from "@avuny/contracts/sales-invoice"

export type InvoiceEditLine = {
  salesDeliveryLineId: string
  quantity: string
  description: string
}

export type InvoiceEditValues = {
  invoiceDate: string
  /** Empty means "calculate from the payment term". */
  dueDate: string
  notes: string
  lines: InvoiceEditLine[]
}

export type BuildUpdateResult =
  | { ok: true; data: UpdateSalesInvoiceInput }
  | { ok: false; message: string; code?: string }

/** Turn the edit form into the PATCH body. Lines with a blank or zero quantity are removed from the draft. */
export function buildInvoiceUpdate(
  values: InvoiceEditValues
): BuildUpdateResult {
  const lines = values.lines
    .filter((l) => l.quantity.trim() !== "" && Number(l.quantity) !== 0)
    .map((l) => ({
      salesDeliveryLineId: l.salesDeliveryLineId,
      quantity: l.quantity.trim(),
      description: l.description.trim() || null,
    }))
  const parsed = UpdateSalesInvoiceSchema.safeParse({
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

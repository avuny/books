import type { CreateSupplierCreditNoteInput } from "@avuny/contracts/supplier-credit-note"

import { toMinorUnits } from "../purchase-order-module/lib/money-input"

export type NoteLineInput = { quantity: string; creditValue: string }
export type NoteSourceLine = {
  purchaseReturnLineId: string
  vendorBillLineId: string | null
}
type Result =
  | { ok: true; data: CreateSupplierCreditNoteInput }
  | { ok: false; reason: "quantity" | "value" | "billLine" | "empty" }

const QTY = /^\d+(\.\d+)?$/

/**
 * Lines with a blank credit value are skipped. A line that has a value must have a bill line to credit against,
 * a positive quantity and a positive value. Values are typed in major units and sent in minor units.
 */
export function buildNotePayload(
  header: { date: string; supplierReference: string; reason: string },
  sources: readonly NoteSourceLine[],
  rows: Record<string, NoteLineInput>,
  currencyDigits: number
): Result {
  const lines: CreateSupplierCreditNoteInput["lines"] = []
  for (const src of sources) {
    const row = rows[src.purchaseReturnLineId]
    if (!row || row.creditValue.trim() === "") continue
    if (!src.vendorBillLineId) return { ok: false, reason: "billLine" }
    const qty = row.quantity.trim()
    if (!QTY.test(qty) || Number(qty) <= 0)
      return { ok: false, reason: "quantity" }
    const minor = toMinorUnits(row.creditValue.trim(), currencyDigits)
    if (minor === null || BigInt(minor) <= 0n)
      return { ok: false, reason: "value" }
    lines.push({
      purchaseReturnLineId: src.purchaseReturnLineId,
      vendorBillLineId: src.vendorBillLineId,
      quantity: qty,
      creditValue: minor,
    })
  }
  if (lines.length === 0) return { ok: false, reason: "empty" }
  const ref = header.supplierReference.trim()
  const reason = header.reason.trim()
  return {
    ok: true,
    data: {
      creditDate: header.date,
      ...(ref ? { supplierReference: ref } : {}),
      ...(reason ? { reason } : {}),
      lines,
    },
  }
}

import type { CreatePurchaseReturnInput } from "@avuny/contracts/purchase-return"

export type ReturnLineInput = {
  quantity: string
  against: "UNBILLED" | "BILLED"
}

type ReceiptLine = { id: string; locationId: string }
type Result =
  | { ok: true; data: CreatePurchaseReturnInput }
  | { ok: false; reason: "quantity" | "empty" }

const QTY = /^\d+(\.\d+)?$/

/** Lines with a blank quantity are skipped. A typed quantity must be a positive decimal. Cost is never sent. */
export function buildReturnPayload(
  header: { date: string; reason: string },
  receiptLines: readonly ReceiptLine[],
  rows: Record<string, ReturnLineInput>
): Result {
  const lines: CreatePurchaseReturnInput["lines"] = []
  for (const line of receiptLines) {
    const row = rows[line.id]
    const qty = row?.quantity.trim() ?? ""
    if (!row || qty === "") continue
    if (!QTY.test(qty) || Number(qty) <= 0)
      return { ok: false, reason: "quantity" }
    lines.push({
      purchaseReceiptLineId: line.id,
      locationId: line.locationId,
      quantity: qty,
      against: row.against,
    })
  }
  if (lines.length === 0) return { ok: false, reason: "empty" }
  const reason = header.reason.trim()
  return {
    ok: true,
    data: { returnDate: header.date, ...(reason ? { reason } : {}), lines },
  }
}

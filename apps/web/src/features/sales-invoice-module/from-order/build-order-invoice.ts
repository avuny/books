import type { InvoiceableDeliveryLineDto } from "@avuny/contracts"

export type OrderInvoiceDraft = {
  salesDeliveryLineId: string
  quantity: string
}

export type OrderInvoiceResult =
  | { ok: true; lines: OrderInvoiceDraft[] }
  | { ok: false; reason: "none" | "tooMuch" | "invalid"; lineId?: string }

const isDecimal = (v: string) => /^\d+(\.\d+)?$/.test(v)

/**
 * Turns what the user typed per delivery line into create-invoice lines. A blank or zero box leaves the line
 * out. A box above what is left to bill is refused here so the user sees which line, and the server checks again.
 */
export function buildOrderInvoiceLines(
  available: readonly InvoiceableDeliveryLineDto[],
  typed: Readonly<Record<string, string>>
): OrderInvoiceResult {
  const lines: OrderInvoiceDraft[] = []
  for (const l of available) {
    const raw = (typed[l.salesDeliveryLineId] ?? "").trim()
    if (raw === "") continue
    if (!isDecimal(raw))
      return { ok: false, reason: "invalid", lineId: l.salesDeliveryLineId }
    const n = Number(raw)
    if (n === 0) continue
    if (n > Number(l.uninvoicedQuantity))
      return { ok: false, reason: "tooMuch", lineId: l.salesDeliveryLineId }
    lines.push({ salesDeliveryLineId: l.salesDeliveryLineId, quantity: raw })
  }
  if (lines.length === 0) return { ok: false, reason: "none" }
  return { ok: true, lines }
}

/** A quantity from the API ("2.000000", "2.500000") without the padding zeros: "2", "2.5". */
export function trimQty(qty: string): string {
  if (!qty.includes(".")) return qty
  return qty.replace(/0+$/, "").replace(/\.$/, "")
}

/** Every line starts at what is left to bill, so the common case is one click. */
export function defaultQuantities(
  available: readonly InvoiceableDeliveryLineDto[]
): Record<string, string> {
  return Object.fromEntries(
    available.map((l) => [l.salesDeliveryLineId, trimQty(l.uninvoicedQuantity)])
  )
}

/** Groups lines by delivery, keeping the order the API sent them in. */
export function groupByDelivery(
  available: readonly InvoiceableDeliveryLineDto[]
) {
  const groups = new Map<
    string,
    { id: string; number: string; lines: InvoiceableDeliveryLineDto[] }
  >()
  for (const l of available) {
    const g = groups.get(l.salesDeliveryId) ?? {
      id: l.salesDeliveryId,
      number: l.salesDeliveryNumber,
      lines: [],
    }
    g.lines.push(l)
    groups.set(l.salesDeliveryId, g)
  }
  return [...groups.values()]
}

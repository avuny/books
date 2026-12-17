import type { InvoiceScope, SalesInvoiceDto } from "../types"

/**
 * #1644: the invoices list carries the same affordances as the sales-orders
 * list - search, pagination and a footer total. The list endpoint returns
 * every invoice (no page/search query), so filtering happens here over the
 * fetched rows; the table then paginates the filtered set in memory.
 */
export function filterInvoices(
  invoices: SalesInvoiceDto[],
  scope: InvoiceScope,
  search: string
): SalesInvoiceDto[] {
  const needle = search.trim().toLowerCase()
  return invoices.filter((invoice) => {
    if (scope !== "all" && invoice.status !== scope) return false
    if (!needle) return true
    return [invoice.number, invoice.customerName, invoice.salesOrderNumber]
      .filter((value): value is string => Boolean(value))
      .some((value) => value.toLowerCase().includes(needle))
  })
}

/**
 * Footer total over every matching invoice (not just the visible page), so
 * the list can be checked against a statement. Money stays in integer minor
 * units and is summed per currency - adding unlike currencies together
 * would print a number that reconciles against nothing.
 */
export function invoiceTotalsByCurrency(
  invoices: SalesInvoiceDto[]
): { currency: string; totalMinor: string }[] {
  const totals = new Map<string, bigint>()
  for (const invoice of invoices) {
    totals.set(
      invoice.currency,
      (totals.get(invoice.currency) ?? 0n) + BigInt(invoice.total)
    )
  }
  return [...totals.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, totalMinor]) => ({
      currency,
      totalMinor: totalMinor.toString(),
    }))
}

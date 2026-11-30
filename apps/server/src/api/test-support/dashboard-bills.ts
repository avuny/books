import { vendorBills } from "@avuny/db"

/**
 * Dashboard-only historical source fixtures. A public bill must follow receipt/posting rules and
 * cannot produce a line-free historical POSTED/REVERSED source row. Those workflows have their own
 * suites; these fixtures isolate the dashboard's date, status, currency and tax aggregation.
 * Never used outside the disposable integration database.
 */
export async function insertDashboardBills(
  orgId: string,
  partyId: string,
  currency: string,
  rows: readonly {
    date: string
    subtotal: number
    tax?: number
    currency?: string
    status?: "DRAFT" | "POSTED" | "REVERSED"
  }[]
): Promise<void> {
  const { db } = await import("../db.js")
  await db.insert(vendorBills).values(
    rows.map((r, i) => ({
      orgId,
      partyId,
      number: `BILL-${String(i + 1).padStart(6, "0")}`,
      invoiceDate: r.date,
      dueDate: r.date,
      currency: r.currency ?? currency,
      subtotalAmount: r.subtotal,
      taxAmount: r.tax ?? 0,
      totalAmount: r.subtotal + (r.tax ?? 0),
      status: r.status ?? "POSTED",
    }))
  )
}

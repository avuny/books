import { createMoneyHandlers, type DashboardAccounting } from "./dashboard.money.js"
import type { WidgetHandler } from "./dashboard.service.js"

/**
 * Widget handlers by id. A widget without a handler is not listed in `/layout` and answers 404.
 * P2 registers the ledger money widgets; P3 adds the document based ones.
 */
export function createDashboardHandlers(deps: {
  accounting: DashboardAccounting
}): Partial<Record<string, WidgetHandler>> {
  return { ...createMoneyHandlers(deps.accounting) }
}

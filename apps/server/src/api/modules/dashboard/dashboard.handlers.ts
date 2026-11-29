import { createMoneyHandlers, type DashboardAccounting } from "./dashboard.money.js"
import {
  createDocumentHandlers,
  type DashboardDocuments,
} from "./dashboard.documents.js"
import { createAgingHandlers, type DashboardAging } from "./dashboard.aging.js"
import {
  createChartHandlers,
  type DashboardChartDocuments,
} from "./dashboard.chart.js"
import type { WidgetHandler } from "./dashboard.service.js"

/**
 * Widget handlers by id. A widget without a handler is not listed in `/layout` and answers 404.
 * P2 registers the money widgets (ledger and documents); P3 adds the rest.
 */
export function createDashboardHandlers(deps: {
  accounting: DashboardAccounting
  documents: DashboardDocuments
  aging: DashboardAging
}): Partial<Record<string, WidgetHandler>> {
  return {
    ...createMoneyHandlers(deps.accounting),
    ...createDocumentHandlers(deps.documents),
    ...createChartHandlers({
      accounting: deps.accounting,
      documents: deps.chartDocuments,
    }),
    ...createAgingHandlers(deps.aging),
  }
}

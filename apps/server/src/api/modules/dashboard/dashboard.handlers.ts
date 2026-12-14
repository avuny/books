import { createMoneyHandlers, type DashboardAccounting } from "./dashboard.money.js"
import {
  createDocumentHandlers,
  type DashboardDocuments,
} from "./dashboard.documents.js"
import {
  createAttentionHandlers,
  type DashboardAttention,
} from "./dashboard.attention.js"
import {
  createActivityHandlers,
  type DashboardActivity,
} from "./dashboard.activity.js"
import { createStockHandlers, type DashboardStock } from "./dashboard.stock.js"
import { createAgingHandlers, type DashboardAging } from "./dashboard.aging.js"
import {
  createChartHandlers,
  type DashboardChartDocuments,
} from "./dashboard.chart.js"
import { createHrHandlers, type DashboardReports } from "./dashboard.hr.js"
import type { WidgetHandler } from "./dashboard.service.js"

/**
 * Widget handlers by id. A widget without a handler is not listed in `/layout` and answers 404.
 * P2 registers the money widgets (ledger and documents); P3 adds the rest.
 */
export function createDashboardHandlers(deps: {
  accounting: DashboardAccounting
  documents: DashboardDocuments
  attention: DashboardAttention
  activity: DashboardActivity
  stock: DashboardStock
  aging: DashboardAging
  chartDocuments: DashboardChartDocuments
  hrReports: DashboardReports
}): Partial<Record<string, WidgetHandler>> {
  return {
    ...createMoneyHandlers(deps.accounting),
    ...createDocumentHandlers(deps.documents),
    ...createChartHandlers({
      accounting: deps.accounting,
      documents: deps.chartDocuments,
    }),
    ...createAttentionHandlers(deps.attention),
    ...createActivityHandlers(deps.activity),
    ...createStockHandlers(deps.stock),
    ...createAgingHandlers(deps.aging),
    ...createHrHandlers(deps.hrReports),
  }
}

import { db } from "../../db.js"
import { getPermissionChecker, getRoleRepository } from "../role/index.js"
import { createDashboardRepository } from "./dashboard.repository.js"
import {
  createDashboardService,
  type DashboardService,
} from "./dashboard.service.js"
import { createDashboardHandlers } from "./dashboard.handlers.js"
import { createDashboardAccounting } from "./dashboard.accounting.js"
import { createDashboardDocuments } from "./dashboard.documents.js"
import { createDashboardAttention } from "./dashboard.attention.js"
import { createDashboardActivity } from "./dashboard.activity.js"
import { createDashboardStock } from "./dashboard.stock.js"
import { createDashboardAging } from "./dashboard.aging.js"
import { getSalesInvoiceService } from "../sales-invoice/deps.js"
import { getVendorBillService } from "../vendor-bill/deps.js"
import { createDashboardChartDocuments } from "./dashboard.chart.js"
import { getAccountingService } from "../accounting/index.js"
import { getReportsService } from "../reports/deps.js"

let instance: DashboardService | undefined

export function getDashboardService(): DashboardService {
  const stock = createDashboardStock(db)
  const aging = createDashboardAging({
    salesInvoice: getSalesInvoiceService(),
    vendorBill: getVendorBillService(),
  })
  instance ??= createDashboardService({
    repository: createDashboardRepository({ db, roles: getRoleRepository() }),
    checker: getPermissionChecker(),
    handlers: createDashboardHandlers({
      accounting: createDashboardAccounting(getAccountingService()),
      documents: createDashboardDocuments(db),
      chartDocuments: createDashboardChartDocuments(db),
      attention: createDashboardAttention(db, { aging, stock }),
      stock,
      aging,
      activity: createDashboardActivity(db),
      hrReports: getReportsService(),
    }),
  })
  return instance
}

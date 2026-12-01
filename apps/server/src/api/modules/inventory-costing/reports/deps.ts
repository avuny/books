import { db } from "../../../db.js"
import { permissionChecker } from "../../role/index.js"
import { createReconciliationRepository } from "./reconciliation.repository.js"
import { createReportsRepository } from "./reports.repository.js"
import { createInventoryCostingReports, type InventoryCostingReports } from "./reports.service.js"
import { createCostingValuationRead } from "../valuation-port.js"

let _reports: InventoryCostingReports | undefined

export function getInventoryCostingReports(): InventoryCostingReports {
  return (_reports ??= createInventoryCostingReports({
    reconciliation: createReconciliationRepository({ db }),
    reports: createReportsRepository({ db }),
    permissions: permissionChecker,
  }))
}

let _valuationRead: ReturnType<typeof createCostingValuationRead> | undefined

/**
 * Read-only valuation read port for the import/migration reconciliation (data-exchange, Bot-004).
 * Read-only by design: it composes the same FIFO/WAC reads as the costing reports.
 */
export function getCostingValuationRead() {
  return (_valuationRead ??= createCostingValuationRead({ db }))
}

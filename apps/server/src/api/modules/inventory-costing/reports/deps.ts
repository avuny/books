import { db } from "../../../db.js"
import { permissionChecker } from "../../role/index.js"
import { createReconciliationRepository } from "./reconciliation.repository.js"
import { createReportsRepository } from "./reports.repository.js"
import { createInventoryCostingReports, type InventoryCostingReports } from "./reports.service.js"

let _reports: InventoryCostingReports | undefined

export function getInventoryCostingReports(): InventoryCostingReports {
  return (_reports ??= createInventoryCostingReports({
    reconciliation: createReconciliationRepository({ db }),
    reports: createReportsRepository({ db }),
    permissions: permissionChecker,
  }))
}

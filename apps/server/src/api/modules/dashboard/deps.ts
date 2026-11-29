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
import { getAccountingService } from "../accounting/index.js"

let instance: DashboardService | undefined

export function getDashboardService(): DashboardService {
  instance ??= createDashboardService({
    repository: createDashboardRepository({ db, roles: getRoleRepository() }),
    checker: getPermissionChecker(),
    handlers: createDashboardHandlers({
      accounting: createDashboardAccounting(getAccountingService()),
      documents: createDashboardDocuments(db),
      attention: createDashboardAttention(db),
    }),
  })
  return instance
}

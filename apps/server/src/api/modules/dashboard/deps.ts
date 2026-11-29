import { db } from "../../db.js"
import { getPermissionChecker, getRoleRepository } from "../role/index.js"
import { createDashboardRepository } from "./dashboard.repository.js"
import {
  createDashboardService,
  type DashboardService,
} from "./dashboard.service.js"
import { DASHBOARD_HANDLERS } from "./dashboard.handlers.js"

let instance: DashboardService | undefined

export function getDashboardService(): DashboardService {
  instance ??= createDashboardService({
    repository: createDashboardRepository({ db, roles: getRoleRepository() }),
    checker: getPermissionChecker(),
    handlers: DASHBOARD_HANDLERS,
  })
  return instance
}

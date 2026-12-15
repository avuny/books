import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import {
  asEmployeeScopeResolver,
  hrScopeResolver,
} from "../hr-security/index.js"
import { getAccountingService } from "../accounting/deps.js"
import { withPaymentAccountDefaults } from "../payment-account/index.js"
import { getPermissionChecker } from "../role/deps.js"
import { createExpensesRepository } from "./expenses.repository.js"
import { createExpensesService } from "./expenses.service.js"
import type {
  ExpensesRepository,
  ExpensesService,
  ModuleGate,
} from "./expenses.types.js"

let _repoInstance: ExpensesRepository | undefined
let _serviceInstance: ExpensesService | undefined

export function getExpensesRepository(): ExpensesRepository {
  if (!_repoInstance) {
    _repoInstance = createExpensesRepository({ db })
  }
  return _repoInstance
}

/** Dashboard-pattern module gate: entitlement snapshot module states. */
const moduleGate: ModuleGate = {
  async getModuleStates(orgId) {
    const snapshot = await getEntitlementSnapshot(db, orgId)
    return Object.fromEntries(
      Object.entries(snapshot.modules).map(([key, value]) => [key, value.state])
    ) as Partial<Record<ProductModuleKey, ModuleState>>
  },
}

export function getExpensesService(): ExpensesService {
  if (!_serviceInstance) {
    _serviceInstance = createExpensesService({
      repository: getExpensesRepository(),
      permissions: getPermissionChecker(),
      activityLog: activityLogService,
      modules: moduleGate,
      accounting: withPaymentAccountDefaults(getAccountingService() as any) as any,
      scope: asEmployeeScopeResolver(hrScopeResolver),
    })
  }
  return _serviceInstance
}

export const expensesRepository = new Proxy({} as ExpensesRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getExpensesRepository() as any)[prop]
  },
})

export const expensesService = new Proxy({} as ExpensesService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getExpensesService() as any)[prop]
  },
})

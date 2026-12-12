import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import {
  asEmployeeScopeResolver,
  hrScopeResolver,
} from "../hr-security/index.js"
import { getPermissionChecker } from "../role/deps.js"
import { createLeaveRepository } from "./leave.repository.js"
import { createLeaveService } from "./leave.service.js"
import type {
  LeaveRepository,
  LeaveService,
  ModuleGate,
} from "./leave.types.js"

let _repoInstance: LeaveRepository | undefined
let _serviceInstance: LeaveService | undefined

export function getLeaveRepository(): LeaveRepository {
  if (!_repoInstance) {
    _repoInstance = createLeaveRepository({ db })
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

export function getLeaveService(): LeaveService {
  if (!_serviceInstance) {
    _serviceInstance = createLeaveService({
      repository: getLeaveRepository(),
      permissions: getPermissionChecker(),
      activityLog: activityLogService,
      modules: moduleGate,
      scope: asEmployeeScopeResolver(hrScopeResolver),
    })
  }
  return _serviceInstance
}

export const leaveRepository = new Proxy({} as LeaveRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getLeaveRepository() as any)[prop]
  },
})

export const leaveService = new Proxy({} as LeaveService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getLeaveService() as any)[prop]
  },
})

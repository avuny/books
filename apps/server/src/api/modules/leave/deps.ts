import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { getPermissionChecker } from "../role/deps.js"
import { createLeaveRepository } from "./leave.repository.js"
import { createLeaveService } from "./leave.service.js"
import type {
  LeaveRepository,
  LeaveService,
  ModuleGate,
  ScopeResolver,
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

/**
 * Scope resolution (D-EMP-8). Default: every actor holding the
 * permission resolves to "all". No scoped grants exist yet — #464
 * (D-HR-22) owns the role grants that will make "direct-reports" and
 * "own" live, at which point this resolver is replaced with one that
 * reads the actor's grants and linked employee row. The service only
 * depends on the `ScopeResolver` port, so the swap touches this file
 * alone. `read_all:hr-leave-request` bypasses the resolver in the
 * service, whatever it returns.
 */
const defaultScopeResolver: ScopeResolver = {
  async resolve() {
    return { scope: "all", employeeId: null }
  },
}

export function getLeaveService(): LeaveService {
  if (!_serviceInstance) {
    _serviceInstance = createLeaveService({
      repository: getLeaveRepository(),
      permissions: getPermissionChecker(),
      activityLog: activityLogService,
      modules: moduleGate,
      scope: defaultScopeResolver,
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

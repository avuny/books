import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { getPermissionChecker } from "../role/deps.js"
import { getLeaveService } from "../leave/deps.js"
import { getAttendanceService } from "../attendance/deps.js"
import { getExpensesService } from "../expenses/deps.js"
import { getEmployeeService, getEmployeeRepository } from "../employee/deps.js"
import { createSelfServiceRepository } from "./self-service.repository.js"
import { createSelfServiceService } from "./self-service.service.js"
import type {
  MemberLinkResolver,
  ModuleGate,
  SelfServiceRepository,
  SelfServiceService,
} from "./self-service.types.js"

let _repoInstance: SelfServiceRepository | undefined
let _serviceInstance: SelfServiceService | undefined

export function getSelfServiceRepository(): SelfServiceRepository {
  if (!_repoInstance) {
    _repoInstance = createSelfServiceRepository({ db })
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
 * Member → employee link (module 01 R4, SPEC §4 R1). The link lives in
 * the employee repository: `hr_employees.user_id` via
 * `findByUserId(orgId, userId)` — the only place the link is read.
 * Self-service owns no copy of it and never queries employee tables
 * directly; the service only depends on the `MemberLinkResolver` port,
 * so the seam can be replaced with an employee-owned `getMyEmployee`
 * method without touching the service.
 */
const memberLink: MemberLinkResolver = {
  async resolveLinkedEmployee(orgId, actorId) {
    return getEmployeeRepository().findByUserId(orgId, actorId)
  },
}

export function getSelfServiceService(): SelfServiceService {
  if (!_serviceInstance) {
    _serviceInstance = createSelfServiceService({
      repository: getSelfServiceRepository(),
      permissions: getPermissionChecker(),
      activityLog: activityLogService,
      modules: moduleGate,
      memberLink,
      leave: getLeaveService(),
      attendance: getAttendanceService(),
      expenses: getExpensesService(),
      employee: getEmployeeService(),
    })
  }
  return _serviceInstance
}

export const selfServiceRepository = new Proxy({} as SelfServiceRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getSelfServiceRepository() as any)[prop]
  },
})

export const selfServiceService = new Proxy({} as SelfServiceService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getSelfServiceService() as any)[prop]
  },
})

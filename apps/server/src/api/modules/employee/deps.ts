import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { assertActiveRole } from "../party/deps.js"
import { getPermissionChecker } from "../role/deps.js"
import { createEmployeeRepository } from "./employee.repository.js"
import { createEmployeeService } from "./employee.service.js"
import type {
  EmployeeRepository,
  EmployeeService,
  ModuleGate,
  PartyPort,
  ScopeResolver,
} from "./employee.types.js"

let _repoInstance: EmployeeRepository | undefined
let _serviceInstance: EmployeeService | undefined

export function getEmployeeRepository(): EmployeeRepository {
  if (!_repoInstance) {
    _repoInstance = createEmployeeRepository({ db })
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
 * Party boundary for the optional `party_id` link (D-HR-2). The
 * Employee service never touches Party tables; it only asks whether
 * the Party has an active VENDOR role.
 */
const partyPort: PartyPort = {
  async assertActiveVendor(orgId, partyId) {
    const res = await assertActiveRole(orgId, partyId, "VENDOR")
    if (res.success) return { ok: true }
    if (res.error === "PARTY_NOT_FOUND")
      return { ok: false, reason: "party_not_found" }
    if (res.error === "PARTY_ROLE_INACTIVE")
      return { ok: false, reason: "party_inactive" }
    return { ok: false, reason: "party_not_vendor" }
  },
}

/**
 * Scope resolution (D-EMP-8). Default: every actor holding the
 * permission resolves to "all". No scoped grants exist yet — #464
 * (D-HR-22) owns the role grants that will make "direct-reports" and
 * "own" live, at which point this resolver is replaced with one that
 * reads the actor's grants and linked employee row. The service only
 * depends on the `ScopeResolver` port, so the swap touches this file
 * alone.
 */
const defaultScopeResolver: ScopeResolver = {
  async resolve() {
    return { scope: "all", employeeId: null }
  },
}

export function getEmployeeService(): EmployeeService {
  if (!_serviceInstance) {
    _serviceInstance = createEmployeeService({
      repository: getEmployeeRepository(),
      permissions: getPermissionChecker(),
      activityLog: activityLogService,
      modules: moduleGate,
      party: partyPort,
      scope: defaultScopeResolver,
    })
  }
  return _serviceInstance
}

export const employeeRepository = new Proxy({} as EmployeeRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getEmployeeRepository() as any)[prop]
  },
})

export const employeeService = new Proxy({} as EmployeeService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getEmployeeService() as any)[prop]
  },
})

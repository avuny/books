import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { getPermissionChecker } from "../role/deps.js"
import { createOrgStructureRepository } from "./org-structure.repository.js"
import { createOrgStructureService } from "./org-structure.service.js"
import type {
  OrgStructureRepository,
  OrgStructureService,
  ModuleGate,
  ScopeResolver,
} from "./org-structure.types.js"

let _repoInstance: OrgStructureRepository | undefined
let _serviceInstance: OrgStructureService | undefined

export function getOrgStructureRepository(): OrgStructureRepository {
  if (!_repoInstance) {
    _repoInstance = createOrgStructureRepository({ db })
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
 * alone. Used only by the org chart.
 */
const defaultScopeResolver: ScopeResolver = {
  async resolve() {
    return { scope: "all", employeeId: null }
  },
}

export function getOrgStructureService(): OrgStructureService {
  if (!_serviceInstance) {
    _serviceInstance = createOrgStructureService({
      repository: getOrgStructureRepository(),
      permissions: getPermissionChecker(),
      activityLog: activityLogService,
      modules: moduleGate,
      scope: defaultScopeResolver,
    })
  }
  return _serviceInstance
}

export const orgStructureRepository = new Proxy({} as OrgStructureRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getOrgStructureRepository() as any)[prop]
  },
})

export const orgStructureService = new Proxy({} as OrgStructureService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getOrgStructureService() as any)[prop]
  },
})

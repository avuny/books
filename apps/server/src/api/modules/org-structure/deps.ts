import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import {
  asEmployeeScopeResolver,
  hrScopeResolver,
} from "../hr-security/index.js"
import { getPermissionChecker } from "../role/deps.js"
import { createOrgStructureRepository } from "./org-structure.repository.js"
import { createOrgStructureService } from "./org-structure.service.js"
import type {
  OrgStructureRepository,
  OrgStructureService,
  ModuleGate,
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

export function getOrgStructureService(): OrgStructureService {
  if (!_serviceInstance) {
    _serviceInstance = createOrgStructureService({
      repository: getOrgStructureRepository(),
      permissions: getPermissionChecker(),
      activityLog: activityLogService,
      modules: moduleGate,
      scope: asEmployeeScopeResolver(hrScopeResolver),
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

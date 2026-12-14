import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { getLeadRepository } from "../lead/index.js"
import { getOpportunityRepository } from "../opportunity/index.js"
import { getPermissionChecker } from "../role/deps.js"
import { createActivityRepository } from "./activity.repository.js"
import { createActivityService } from "./activity.service.js"
import type {
  ActivityParentRow,
  ActivityRepository,
  ActivityService,
  LeadPort,
  ModuleGate,
  OpportunityPort,
} from "./activity.types.js"

let _repoInstance: ActivityRepository | undefined
let _serviceInstance: ActivityService | undefined

export function getActivityRepository(): ActivityRepository {
  if (!_repoInstance) {
    _repoInstance = createActivityRepository({ db })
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
 * Parent boundaries (ACT-R2). The Activity service never queries Lead or
 * Opportunity tables; it only reads a parent through these ports to
 * validate existence + same-org ownership and to read the owner
 * (default assignee, ACT-R8). The ports return reduced rows, never full
 * aggregates.
 */
const leadPort: LeadPort = {
  async findById(orgId, leadId): Promise<ActivityParentRow | null> {
    const row = await getLeadRepository().findById(orgId, leadId)
    return row ? { id: row.id, ownerId: row.ownerId } : null
  },
}

const opportunityPort: OpportunityPort = {
  async findById(
    orgId,
    opportunityId
  ): Promise<ActivityParentRow | null> {
    const row = await getOpportunityRepository().findById(orgId, opportunityId)
    return row ? { id: row.id, ownerId: row.ownerId } : null
  },
}

export function getActivityService(): ActivityService {
  if (!_serviceInstance) {
    _serviceInstance = createActivityService({
      repository: getActivityRepository(),
      permissions: getPermissionChecker(),
      activityLog: activityLogService,
      modules: moduleGate,
      leads: leadPort,
      opportunities: opportunityPort,
    })
  }
  return _serviceInstance
}

export const activityRepository = new Proxy({} as ActivityRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getActivityRepository() as any)[prop]
  },
})

export const activityService = new Proxy({} as ActivityService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getActivityService() as any)[prop]
  },
})

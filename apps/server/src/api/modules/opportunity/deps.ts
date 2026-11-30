import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { getLeadRepository } from "../lead/index.js"
import { assertActiveRole } from "../party/deps.js"
import { getPermissionChecker } from "../role/deps.js"
import { createOpportunityRepository } from "./opportunity.repository.js"
import { createOpportunityService } from "./opportunity.service.js"
import type {
  LeadPort,
  ModuleGate,
  OpportunityRepository,
  OpportunityService,
  PartyPort,
} from "./opportunity.types.js"

let _repoInstance: OpportunityRepository | undefined
let _serviceInstance: OpportunityService | undefined

export function getOpportunityRepository(): OpportunityRepository {
  if (!_repoInstance) {
    _repoInstance = createOpportunityRepository({ db })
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
 * Lead boundary (DEAL-R2, DEAL-R5): read-only, through the public Lead
 * repository. The Deal service never queries Lead tables directly.
 */
const leadPort: LeadPort = {
  async findById(orgId, leadId) {
    const row = await getLeadRepository().findById(orgId, leadId)
    if (!row) return null
    return { id: row.id, convertedPartyId: row.convertedPartyId }
  },
}

/**
 * Party boundary for win validation (assertActiveRole precedent in
 * lead/deps.ts and sales-order/deps.ts). The Deal service never touches
 * Party tables.
 */
const partyPort: PartyPort = {
  async assertActiveCustomer(orgId, partyId) {
    const res = await assertActiveRole(orgId, partyId, "CUSTOMER")
    if (res.success) return { ok: true }
    if (res.error === "PARTY_NOT_FOUND")
      return { ok: false, reason: "party_not_found" }
    if (res.error === "PARTY_ROLE_INACTIVE")
      return { ok: false, reason: "party_inactive" }
    return { ok: false, reason: "party_not_customer" }
  },
}

export function getOpportunityService(): OpportunityService {
  if (!_serviceInstance) {
    _serviceInstance = createOpportunityService({
      repository: getOpportunityRepository(),
      permissions: getPermissionChecker(),
      activityLog: activityLogService,
      modules: moduleGate,
      leads: leadPort,
      party: partyPort,
    })
  }
  return _serviceInstance
}

export const opportunityRepository = new Proxy({} as OpportunityRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getOpportunityRepository() as any)[prop]
  },
})

export const opportunityService = new Proxy({} as OpportunityService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getOpportunityService() as any)[prop]
  },
})

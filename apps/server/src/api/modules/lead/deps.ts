import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import { fail, ok } from "@avuny/utils"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { assertActiveRole, getPartyService } from "../party/deps.js"
import { getPermissionChecker } from "../role/deps.js"
import { createLeadRepository } from "./lead.repository.js"
import { createLeadService } from "./lead.service.js"
import type {
  LeadRepository,
  LeadService,
  ModuleGate,
  PartyPort,
} from "./lead.types.js"

let _repoInstance: LeadRepository | undefined
let _serviceInstance: LeadService | undefined

export function getLeadRepository(): LeadRepository {
  if (!_repoInstance) {
    _repoInstance = createLeadRepository({ db })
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
 * Party boundary for conversion (customerAdapter precedent in
 * sales-order/deps.ts). The Lead service never touches Party tables.
 */
const partyPort: PartyPort = {
  async createCustomer(actorId, orgId, input) {
    const result = await getPartyService().create(actorId, orgId, input)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({ data: { id: result.data.id }, msg: "Party created" })
  },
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

export function getLeadService(): LeadService {
  if (!_serviceInstance) {
    _serviceInstance = createLeadService({
      repository: getLeadRepository(),
      permissions: getPermissionChecker(),
      activityLog: activityLogService,
      modules: moduleGate,
      party: partyPort,
      // CAM-P2-03 (issue #240): validate a campaign_id supplied at lead
      // creation (CAM-R2). Dynamic import: the campaign module does not
      // statically import the lead module, but the port is only needed
      // at create time — same shape as the opportunities port above.
      campaigns: {
        async findAttributableCampaign(orgId, campaignId) {
          const { getCampaignRepository } = await import(
            "../campaign/deps.js"
          )
          const row = await getCampaignRepository().findById(
            orgId,
            campaignId
          )
          return row ? { id: row.id, status: row.status } : null
        },
      },
      // DEAL-P2-01 (issue #237): set party_id on the Lead's open Deals
      // at conversion. Dynamic import: the opportunity module statically
      // imports the Lead repository, so a static import back would be a
      // module cycle; the port is only needed at convert time.
      opportunities: {
        async linkConvertedParty(orgId, leadId, partyId, tx) {
          const { getOpportunityService } = await import(
            "../opportunity/deps.js"
          )
          await getOpportunityService().linkConvertedParty(
            orgId,
            leadId,
            partyId,
            tx
          )
        },
      },
    })
  }
  return _serviceInstance
}

export const leadRepository = new Proxy({} as LeadRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getLeadRepository() as any)[prop]
  },
})

export const leadService = new Proxy({} as LeadService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getLeadService() as any)[prop]
  },
})

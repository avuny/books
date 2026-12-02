import { consumeDocumentQuota, getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { assertActiveRole, getPartyService } from "../party/deps.js"
import { getPermissionChecker } from "../role/deps.js"
import { createCampaignRepository } from "./campaign.repository.js"
import { createCampaignService } from "./campaign.service.js"
import type {
  CampaignRepository,
  CampaignService,
  ModuleGate,
  PartyPort,
} from "./campaign.types.js"

let _repoInstance: CampaignRepository | undefined
let _serviceInstance: CampaignService | undefined

export function getCampaignRepository(): CampaignRepository {
  if (!_repoInstance) {
    _repoInstance = createCampaignRepository({ db })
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
 * Party boundary for recipient enrolment (CAM-R3, lead precedent). The
 * Campaign service never touches Party tables. The display-name lookup
 * is best-effort: any failure (not found, inactive, no read permission)
 * resolves to null — it only feeds the recipient summary.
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
  async getCustomerDisplayName(actorId, orgId, partyId) {
    const res = await getPartyService().get(actorId, orgId, partyId, "CUSTOMER")
    if (!res.success) return null
    return res.data.displayName
  },
}

export function getCampaignService(): CampaignService {
  if (!_serviceInstance) {
    _serviceInstance = createCampaignService({
      repository: getCampaignRepository(),
      permissions: getPermissionChecker(),
      activityLog: activityLogService,
      modules: moduleGate,
      party: partyPort,
      quota: {
        consume: (tx, input) =>
          consumeDocumentQuota(tx, {
            ...input,
            quotaKey: "limit.crm_campaigns_per_month",
            source: "user",
          }),
      },
    })
  }
  return _serviceInstance
}

export const campaignRepository = new Proxy({} as CampaignRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getCampaignRepository() as any)[prop]
  },
})

export const campaignService = new Proxy({} as CampaignService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getCampaignService() as any)[prop]
  },
})

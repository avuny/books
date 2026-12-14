import type {
  ModuleState,
  PermissionKey,
  ProductModuleKey,
} from "@avuny/contracts"
import type { PartyErrorCode } from "@avuny/contracts/party"
import type { CreatePartyInput } from "@avuny/contracts/party"
import type { Result } from "@avuny/utils"
import type { createLeadRepository } from "./lead.repository.js"
import type { createLeadService } from "./lead.service.js"
import type { OpportunityLinkPort } from "../opportunity/opportunity.types.js"
import type {
  ActivityLog,
  ActivityLogEntry,
} from "../activity-log/activity-log.port.js"

export type { ActivityLog, ActivityLogEntry }

export type LeadRepository = ReturnType<typeof createLeadRepository>
export type LeadService = ReturnType<typeof createLeadService>

export interface PermissionChecker {
  check(
    subject: { userId: string },
    key: PermissionKey,
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean>
}

/**
 * Service-level module gate (LP0: no requireModule helper exists).
 * Follows the dashboard pattern: the service reads the entitlement
 * snapshot's module states and rejects writes when `crm` is not
 * "enabled". Permission is checked BEFORE the gate.
 */
export interface ModuleGate {
  getModuleStates(
    orgId: string
  ): Promise<Partial<Record<ProductModuleKey, ModuleState>>>
}

/**
 * Party boundary for conversion (LEAD-R5, INV-LEAD-2). The Lead service
 * never queries Party tables; it only calls the Party service through
 * this port. `createCustomer` is the Party service's create with roles
 * ["CUSTOMER"]; `assertActiveCustomer` follows the sales-order
 * customerAdapter precedent (deps.ts) and maps the Party service's
 * assertActiveRole outcome to reasons.
 */
export interface PartyPort {
  createCustomer(
    actorId: string,
    orgId: string,
    input: CreatePartyInput
  ): Promise<
    Result<
      { id: string },
      // #689: the party service refuses when the sales suite is off, with the route gate's code.
      PartyErrorCode | "ROLE_PERMISSION_DENIED" | "MODULE_NOT_ENABLED"
    >
  >
  assertActiveCustomer(
    orgId: string,
    partyId: string
  ): Promise<
    | { ok: true }
    | {
        ok: false
        reason: "party_not_found" | "party_not_customer" | "party_inactive"
      }
  >
}

export interface LeadServiceDeps {
  repository: LeadRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  modules: ModuleGate
  party: PartyPort
  /**
   * Campaign attribution (CAM-P2-03, issue #240): validate a `campaign_id`
   * supplied at lead creation — the campaign must exist, belong to the
   * same organization, and be DRAFT or ACTIVE. Optional so existing
   * callers keep working; when absent, a supplied campaign_id is rejected
   * (fail closed). Type-only import — no runtime cycle with the campaign
   * module.
   */
  campaigns?: CampaignAttributionPort
  /**
   * Deal link (DEAL-P2-01, issue #237): set `party_id` on the Lead's
   * open Deals at conversion (SPEC §2.3). Optional so existing callers
   * keep working; when absent the link is skipped. Type-only import —
   * no runtime cycle with the opportunity module.
   */
  opportunities?: OpportunityLinkPort
}

/**
 * Campaign attribution port (CAM-R2). The campaign module owns the
 * campaign rows; the lead service only asks whether a campaign may
 * receive attribution. `status` is the campaign's current status string.
 */
export interface CampaignAttributionPort {
  findAttributableCampaign(
    orgId: string,
    campaignId: string
  ): Promise<{ id: string; status: string } | null>
}

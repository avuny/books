import type {
  ModuleState,
  PermissionKey,
  ProductModuleKey,
} from "@avuny/contracts"
import type { CrmOpportunity, Tx } from "@avuny/db"
import type { createOpportunityRepository } from "./opportunity.repository.js"
import type { createOpportunityService } from "./opportunity.service.js"
import type {
  ActivityLog,
  ActivityLogEntry,
} from "../activity-log/activity-log.port.js"

export type { ActivityLog, ActivityLogEntry }

export type OpportunityRepository = ReturnType<
  typeof createOpportunityRepository
>
export type OpportunityService = ReturnType<typeof createOpportunityService>

/** A lead row reduced to the fields the deal service reads. */
export type OpportunityLeadRow = {
  id: string
  convertedPartyId: string | null
}

export type CrmOpportunityRow = CrmOpportunity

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
 * Lead boundary (DEAL-R2, DEAL-R5). The Deal service never queries Lead
 * tables; it only reads a Lead through this port to validate `lead_id`
 * exists in the organization and to read the conversion outcome
 * (`convertedPartyId`). Lead creation, qualification and conversion
 * belong to the lead split.
 */
export interface LeadPort {
  findById(
    orgId: string,
    leadId: string
  ): Promise<OpportunityLeadRow | null>
}

/**
 * Party boundary for win validation (DEAL-R5, INV-DEAL-2). The Deal
 * service never queries Party tables; it only asks the Party service
 * whether the linked Party has an active CUSTOMER role. Deals never
 * create a Party; conversion is the lead split's work.
 */
export interface PartyPort {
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

export interface OpportunityServiceDeps {
  repository: OpportunityRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  modules: ModuleGate
  leads: LeadPort
  party: PartyPort
}

/**
 * Internal integration port used by lead conversion (SPEC §2.3): when a
 * Lead converts, every open Deal of the Lead gets its `party_id` set.
 * Called from `convertLead` after the convert permission + gate checks,
 * inside the conversion transaction, BEFORE the Lead is marked
 * CONVERTED — so a link failure leaves the Lead QUALIFIED and retryable.
 * Performs no permission check of its own.
 */
export interface OpportunityLinkPort {
  linkConvertedParty(
    orgId: string,
    leadId: string,
    partyId: string,
    tx?: Tx
  ): Promise<void>
}

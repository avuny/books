import type {
  ModuleState,
  PermissionKey,
  ProductModuleKey,
} from "@avuny/contracts"
import type { Tx } from "@avuny/db"
import type { createCampaignRepository } from "./campaign.repository.js"
import type { createCampaignService } from "./campaign.service.js"
import type {
  ActivityLog,
  ActivityLogEntry,
} from "../activity-log/activity-log.port.js"

export type { ActivityLog, ActivityLogEntry }

export type CampaignRepository = ReturnType<typeof createCampaignRepository>
export type CampaignService = ReturnType<typeof createCampaignService>

export interface PermissionChecker {
  check(
    subject: { userId: string },
    key: PermissionKey,
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean>
}

/**
 * Service-level module gate (lead LP0 pattern). The service reads the
 * entitlement snapshot's module states and rejects writes when `crm` is
 * not "enabled". Permission is checked BEFORE the gate.
 */
export interface ModuleGate {
  getModuleStates(
    orgId: string
  ): Promise<Partial<Record<ProductModuleKey, ModuleState>>>
}

/**
 * Party boundary for recipient enrolment (CAM-R3). The Campaign service
 * never queries Party tables; it only calls the Party service through
 * this port. `assertActiveCustomer` follows the lead precedent; the
 * display-name lookup is best-effort (a null means "unresolvable here",
 * never a failed request) and is used only for the recipient summary.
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
  getCustomerDisplayName(
    actorId: string,
    orgId: string,
    partyId: string
  ): Promise<string | null>
}

export interface CampaignServiceDeps {
  repository: CampaignRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  modules: ModuleGate
  party: PartyPort
  /** Document quota port (DOCUMENT-QUOTAS.md). Runs inside the creating transaction. */
  quota?: DocumentQuotaPort
}

/** Document quota port (DOCUMENT-QUOTAS.md). Runs inside the creating transaction. */
export interface DocumentQuotaPort {
  consume(
    tx: Tx,
    input: { orgId: string; documentId: string; createdAt?: Date }
  ): Promise<{ ok: true } | { ok: false; limit: number; used: number }>
}

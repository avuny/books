import type {
  ModuleState,
  PermissionKey,
  ProductModuleKey,
} from "@avuny/contracts"
import type { createActivityRepository } from "./activity.repository.js"
import type { createActivityService } from "./activity.service.js"
import type {
  ActivityLog,
  ActivityLogEntry,
} from "../activity-log/activity-log.port.js"

export type { ActivityLog, ActivityLogEntry }

export type ActivityRepository = ReturnType<typeof createActivityRepository>
export type ActivityService = ReturnType<typeof createActivityService>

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

/** A parent row reduced to the fields the activity service reads. */
export type ActivityParentRow = {
  id: string
  ownerId: string
}

/**
 * Lead boundary (ACT-R2). The Activity service never queries Lead
 * tables; it only reads a Lead through this port to validate `lead_id`
 * exists in the organization and to read the owner (default assignee,
 * ACT-R8). Lead creation, qualification and conversion belong to the
 * lead split.
 */
export interface LeadPort {
  findById(
    orgId: string,
    leadId: string
  ): Promise<ActivityParentRow | null>
}

/**
 * Opportunity boundary (ACT-R2). The Activity service never queries
 * Opportunity tables; it only reads an Opportunity through this port to
 * validate `opportunity_id` exists in the organization and to read the
 * owner (default assignee, ACT-R8). Deal lifecycle belongs to the deal
 * split.
 */
export interface OpportunityPort {
  findById(
    orgId: string,
    opportunityId: string
  ): Promise<ActivityParentRow | null>
}

export interface ActivityServiceDeps {
  repository: ActivityRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  modules: ModuleGate
  leads: LeadPort
  opportunities: OpportunityPort
}

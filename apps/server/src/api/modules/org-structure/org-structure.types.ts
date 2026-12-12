import type {
  ModuleState,
  PermissionKey,
  ProductModuleKey,
} from "@avuny/contracts"
import type { createOrgStructureRepository } from "./org-structure.repository.js"
import type { createOrgStructureService } from "./org-structure.service.js"
import type {
  ActivityLog,
  ActivityLogEntry,
} from "../activity-log/activity-log.port.js"

export type { ActivityLog, ActivityLogEntry }

export type OrgStructureRepository = ReturnType<
  typeof createOrgStructureRepository
>
export type OrgStructureService = ReturnType<typeof createOrgStructureService>

export interface PermissionChecker {
  check(
    subject: { userId: string },
    key: PermissionKey,
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean>
}

/**
 * Service-level module gate (lead precedent, LP0: no requireModule
 * helper exists). The service reads the entitlement snapshot's module
 * states and rejects writes when `hr_core` is not "enabled".
 * Permission is checked BEFORE the gate.
 */
export interface ModuleGate {
  getModuleStates(
    orgId: string
  ): Promise<Partial<Record<ProductModuleKey, ModuleState>>>
}

/**
 * Scope resolution (D-EMP-8, security SPEC R3, shared with employee).
 * Org-structure resources themselves are structural, not personal:
 * departments, positions, branches and grades are visible to anyone
 * holding the permission — scope narrows NOTHING on their CRUD. Scope
 * applies only to the employee nodes of the org chart (AC4): the
 * service filters the chart's employees through the same resolver the
 * employee service uses, and a department head outside the caller's
 * scope reads as no head. Production wiring (deps.ts) supplies the
 * shared HR scope resolver (hr-security, D-SEC-6/7, #464) over the
 * actor's `hr_scope` grants: owner/Administrator and `scope_all` resolve to "all",
 * `scope_direct_reports` to "direct-reports", and `scope_own` — or no
 * scope grant at all — to "own".
 */
export type OrgStructureScope = "all" | "direct-reports" | "own"

export interface ScopeResolver {
  resolve(
    actorId: string,
    orgId: string
  ): Promise<{ scope: OrgStructureScope; employeeId: string | null }>
}

/**
 * One `canDisable` blocker, as data (FEATURES-SPEC §6): what blocks
 * disabling `hr_core`, how many records are involved, and a link to
 * fix it. The feature-switch UI shows these; the API runs the same
 * check.
 */
export interface CanDisableBlocker {
  /** Stable code, e.g. "HR_DEPARTMENT_HAS_DRAFTS". */
  code: string
  /** Human-readable description of the blocker. */
  what: string
  /** How many records are involved. */
  howMany: number
  /** Link to fix it (list filtered to the blocking records, or settings). */
  link: string
}

export interface CanDisableResult {
  allowed: boolean
  blockers: CanDisableBlocker[]
}

export interface OrgStructureServiceDeps {
  repository: OrgStructureRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  modules: ModuleGate
  /**
   * Scope resolution (D-EMP-8). Required (#464): every construction
   * supplies a resolver, so an omitted resolver can never widen
   * an actor to "all".
   * Used only by the org chart.
   */
  scope: ScopeResolver
}

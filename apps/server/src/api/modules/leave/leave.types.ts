import type {
  ModuleState,
  PermissionKey,
  ProductModuleKey,
} from "@avuny/contracts"
import type { createLeaveRepository } from "./leave.repository.js"
import type { createLeaveService } from "./leave.service.js"
import type {
  ActivityLog,
  ActivityLogEntry,
} from "../activity-log/activity-log.port.js"

export type { ActivityLog, ActivityLogEntry }

export type LeaveRepository = ReturnType<typeof createLeaveRepository>
export type LeaveService = ReturnType<typeof createLeaveService>

export interface PermissionChecker {
  check(
    subject: { userId: string },
    key: PermissionKey,
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean>
}

/**
 * Service-level module gate (attendance precedent). The service reads
 * the entitlement snapshot's module states and rejects writes when
 * `hr_leave` is not "enabled". Permission is checked BEFORE the gate
 * (D-EMP-5 pattern — see the service header; SPEC §7 says gate first,
 * the deviation is flagged for Bot-001 in the PR body).
 */
export interface ModuleGate {
  getModuleStates(
    orgId: string
  ): Promise<Partial<Record<ProductModuleKey, ModuleState>>>
}

/**
 * Scope resolution (D-EMP-8, shared with employee and attendance).
 * The service applies the scope; the route only checks the
 * permission. Scope levels:
 * - "all": the actor sees every leave record in the organization.
 * - "direct-reports": the actor sees their own records plus the
 *   records of the employees whose `manager_id` is the actor's row.
 * - "own": the actor sees only their own records (linked via the
 *   employee row's `user_id`).
 *
 * `read_all:hr-leave-request` bypasses the resolver: an actor holding
 * it always resolves to "all" for requests, ledger entries and
 * balances, whatever the resolver says. Production wiring (deps.ts) supplies the
 * shared HR scope resolver (hr-security, D-SEC-6/7, #464) over the
 * actor's `hr_scope` grants: owner/Administrator and `scope_all` resolve to "all",
 * `scope_direct_reports` to "direct-reports", and `scope_own` — or no
 * scope grant at all — to "own". The service only depends on this
 * port, so the resolver can be swapped without touching the service. `employeeId` is the actor's
 * own employee row id in this organization, or null when the actor
 * has no linked employee row.
 */
export type LeaveScope = "all" | "direct-reports" | "own"

export interface ScopeResolver {
  resolve(
    actorId: string,
    orgId: string
  ): Promise<{ scope: LeaveScope; employeeId: string | null }>
}

/**
 * One `canDisable` blocker, as data (FEATURES-SPEC §6): what blocks
 * disabling `hr_leave`, how many records are involved, and a link
 * to fix it. The feature-switch UI shows these; the API runs the same
 * check.
 */
export interface CanDisableBlocker {
  /** Stable code, e.g. "HR_LEAVE_HAS_DRAFT_REQUESTS". */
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

export interface LeaveServiceDeps {
  repository: LeaveRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  modules: ModuleGate
  /**
   * Scope resolution (D-EMP-8). Required (#464): every construction
   * supplies a resolver, so an omitted resolver can never widen
   * an actor to "all".
   */
  scope: ScopeResolver
}

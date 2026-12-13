import type {
  ModuleState,
  PermissionKey,
  ProductModuleKey,
} from "@avuny/contracts"
import type { createEmployeeRepository } from "./employee.repository.js"
import type { createEmployeeService } from "./employee.service.js"
import type {
  ActivityLog,
  ActivityLogEntry,
} from "../activity-log/activity-log.port.js"

export type { ActivityLog, ActivityLogEntry }

export type EmployeeRepository = ReturnType<typeof createEmployeeRepository>
export type EmployeeService = ReturnType<typeof createEmployeeService>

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
 * Party boundary for the optional `party_id` link (SPEC §3, D-HR-2).
 * The Employee service never queries Party tables; it only asks the
 * Party service (through this port) whether the Party has an active
 * VENDOR role. Mirrors lead's `assertActiveCustomer`, minus the create
 * side — Employee never creates a Party.
 */
export interface PartyPort {
  assertActiveVendor(
    orgId: string,
    partyId: string
  ): Promise<
    | { ok: true }
    | {
        ok: false
        reason: "party_not_found" | "party_not_vendor" | "party_inactive"
      }
  >
}

/**
 * Scope resolution (D-EMP-8, security SPEC R3). The service applies the
 * scope; the route only checks the permission. Scope levels:
 * - "all": the actor sees every employee in the organization.
 * - "direct-reports": the actor sees their own employee row plus the
 *   employees whose `manager_id` is the actor's employee row.
 * - "own": the actor sees only their own employee row (linked via
 *   `user_id`).
 *
 * Production wiring (deps.ts) supplies the
 * shared HR scope resolver (hr-security, D-SEC-6/7, #464) over the
 * actor's `hr_scope` grants: owner/Administrator and `scope_all` resolve to "all",
 * `scope_direct_reports` to "direct-reports", and `scope_own` — or no
 * scope grant at all — to "own". The
 * service only depends on this port, so the resolver can be swapped
 * without touching the service. `employeeId` is the actor's own
 * employee row id in this organization, or null when the actor has no
 * linked employee row.
 */
export type EmployeeScope = "all" | "direct-reports" | "own"

export interface ScopeResolver {
  resolve(
    actorId: string,
    orgId: string
  ): Promise<{ scope: EmployeeScope; employeeId: string | null }>
}

/**
 * One `canDisable` blocker, as data (FEATURES-SPEC §6): what blocks
 * disabling `hr_core`, how many records are involved, and a link to
 * fix it. The feature-switch UI shows these; the API runs the same
 * check.
 */
export interface CanDisableBlocker {
  /** Stable code, e.g. "HR_EMPLOYEE_HAS_DRAFTS". */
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

export interface EmployeeServiceDeps {
  repository: EmployeeRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  modules: ModuleGate
  party: PartyPort
  /**
   * Scope resolution (D-EMP-8). Required (#464): every construction
   * supplies a resolver, so an omitted resolver can never widen
   * an actor to "all".
   */
  scope: ScopeResolver
}

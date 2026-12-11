import type {
  ModuleState,
  PermissionKey,
  ProductModuleKey,
} from "@avuny/contracts"
import type { EmployeeStatus } from "@avuny/contracts/employee"
import type {
  createChecklistTemplateItemRepository,
  createChecklistTemplateRepository,
} from "./checklist-template.repository.js"
import type {
  createAssetHandoverRepository,
  createChecklistInstanceItemRepository,
  createChecklistInstanceRepository,
} from "./checklist-instance.repository.js"
import type {
  createFinalSettlementLineRepository,
  createFinalSettlementRepository,
} from "./final-settlement.repository.js"
import type { createChecklistTemplateService } from "./checklist-template.service.js"
import type { createChecklistInstanceService } from "./checklist-instance.service.js"
import type { createFinalSettlementService } from "./final-settlement.service.js"
import type {
  ActivityLog,
  ActivityLogEntry,
} from "../activity-log/activity-log.port.js"

export type { ActivityLog, ActivityLogEntry }

export type ChecklistTemplateRepository = ReturnType<
  typeof createChecklistTemplateRepository
>
export type ChecklistTemplateItemRepository = ReturnType<
  typeof createChecklistTemplateItemRepository
>
export type ChecklistInstanceRepository = ReturnType<
  typeof createChecklistInstanceRepository
>
export type ChecklistInstanceItemRepository = ReturnType<
  typeof createChecklistInstanceItemRepository
>
export type AssetHandoverRepository = ReturnType<
  typeof createAssetHandoverRepository
>
export type FinalSettlementRepository = ReturnType<
  typeof createFinalSettlementRepository
>
export type FinalSettlementLineRepository = ReturnType<
  typeof createFinalSettlementLineRepository
>
export type ChecklistTemplateService = ReturnType<
  typeof createChecklistTemplateService
>
export type ChecklistInstanceService = ReturnType<
  typeof createChecklistInstanceService
>
export type FinalSettlementService = ReturnType<
  typeof createFinalSettlementService
>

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
 * states and rejects writes when `hr_onboarding` is not "enabled".
 * Permission is checked BEFORE the gate.
 */
export interface ModuleGate {
  getModuleStates(
    orgId: string
  ): Promise<Partial<Record<ProductModuleKey, ModuleState>>>
}

/**
 * Employee boundary (D-EMP-1). The onboarding service never writes
 * employee tables; it only reads the employee row to validate that
 * the employee exists in the organization and to read its status
 * (instance start, settlement review). Reads go through the employee
 * repository, not the employee service, so no `read:employee` grant
 * is required of the onboarding actor — the onboarding permission
 * check already happened.
 */
export interface EmployeePort {
  findEmployee(
    orgId: string,
    employeeId: string
  ): Promise<{ id: string; status: EmployeeStatus } | null>
  /**
   * The employee linked to a user (organization member), if any.
   * Used to resolve an actor's own scope (D-ONB-10): own scope for
   * instances/settlements means rows whose employeeId is the
   * caller's employee.
   */
  findEmployeeByUserId(
    orgId: string,
    userId: string
  ): Promise<{ id: string; status: EmployeeStatus } | null>
  /**
   * Display names ("First Last", the employee-options name) for a set
   * of employees, by id. One query, no N+1: list/get resolve every
   * row's name in a single call. An id with no live employee row is
   * absent from the map (the DTO carries null and the web falls back
   * to `unknownEmployee`).
   */
  findEmployeeNames(
    orgId: string,
    employeeIds: readonly string[]
  ): Promise<Map<string, string>>
}

/**
 * Organization boundary (H3). The onboarding service never writes
 * organization rows; it only reads the organization's timezone so
 * business dates (instance start date, instance completion date)
 * are "today in the organisation timezone, never UTC". The
 * organization module is `core`, so no module-deps declaration is
 * needed for this edge.
 */
export interface OrganizationPort {
  findOrganization(
    orgId: string
  ): Promise<{ id: string; timeZone: string | null } | null>
}

/**
 * Settlement source boundary (D-ONB-1/D-ONB-4). The onboarding
 * service never writes leave or expenses tables; it only asks
 * whether a cited source exists in the organization and, for
 * recovery lines, what its outstanding balance is — so a recovery
 * line can be capped at what is actually owed. Reads go through
 * the leave/expenses repositories, not their services, so no
 * `list:*` grant is required of the settlement actor.
 *
 * - A loan counts only while DISBURSED; any other status has
 *   outstanding "0" (reader B §3: only DISBURSED loans carry a
 *   recoverable balance).
 * - An advance counts only while GIVEN; any other status has
 *   outstanding "0" (only GIVEN advances carry a recoverable
 *   balance; the remainder is amountMinor − settledAmountMinor).
 */
export interface SettlementSourcePort {
  findLeaveType(
    orgId: string,
    leaveTypeId: string
  ): Promise<{ id: string } | null>
  findLoan(
    orgId: string,
    loanId: string
  ): Promise<{ id: string; outstandingMinor: string } | null>
  findAdvance(
    orgId: string,
    advanceId: string
  ): Promise<{ id: string; outstandingMinor: string } | null>
}

/**
 * Scope resolution (D-EMP-8 pattern, security SPEC R3). The service
 * applies the scope; the route only checks the permission. Scope levels:
 * - "all": the actor sees every onboarding row in the organization.
 * - "direct-reports": the actor sees rows created by themselves and by
 *   their direct reports (created_by in the resolved user ids).
 * - "own": the actor sees only rows of their own employee
 *   (employee_id = the resolved employeeId; D-ONB-10).
 *
 * Production wiring (deps.ts) supplies the
 * shared HR scope resolver (hr-security, D-SEC-6/7, #464) over the
 * actor's `hr_scope` grants: owner/Administrator and `scope_all` resolve to "all",
 * `scope_direct_reports` to "direct-reports", and `scope_own` — or no
 * scope grant at all — to "own". The
 * service only depends on this port, so the resolver can be swapped
 * without touching the service. `userIds` is the set of user ids whose
 * rows the actor may see (for "own": [actorId]; for "direct-reports":
 * [actorId, ...report user ids]; for "all": []).
 */
export type OnboardingScope = "all" | "direct-reports" | "own"

export interface OnboardingScopeResolver {
  resolve(
    actorId: string,
    orgId: string
  ): Promise<{
    scope: OnboardingScope
    userIds: string[]
    employeeId: string | null
  }>
}

/** Clock port so date defaults are testable (ONBOARDING_TEST_NOW). */
export interface Clock {
  now(): Date
}

/**
 * One `canDisable` blocker, as data (FEATURES-SPEC §6): what blocks
 * disabling `hr_onboarding`, how many records are involved, and a link
 * to fix it. The feature-switch UI shows these; the API runs the same
 * check.
 */
export interface CanDisableBlocker {
  /** Stable code, e.g. "HR_ONBOARDING_HAS_OPEN_INSTANCES". */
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

export interface OnboardingServiceDeps {
  templates: ChecklistTemplateRepository
  templateItems: ChecklistTemplateItemRepository
  instances: ChecklistInstanceRepository
  instanceItems: ChecklistInstanceItemRepository
  handovers: AssetHandoverRepository
  settlements: FinalSettlementRepository
  settlementLines: FinalSettlementLineRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  modules: ModuleGate
  employee: EmployeePort
  organization: OrganizationPort
  /**
   * Settlement source reads (D-ONB-1/D-ONB-4). Optional so existing
   * callers keep working; when absent the service skips source-exists
   * validation and the recovery cap — the wiring stage must supply
   * the real port (deps.ts does). A settlement built without it is
   * not fully validated.
   */
  sources?: SettlementSourcePort
  /**
   * Scope resolution (D-EMP-8 pattern). Required (#464): every
   * construction supplies a resolver, so an omitted resolver
   * can never widen an actor to "all".
   */
  scope: OnboardingScopeResolver
  /**
   * Clock for business-date defaults. Optional; when absent the
   * service uses the real current time.
   */
  clock?: Clock
}

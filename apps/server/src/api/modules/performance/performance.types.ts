import type {
  ModuleState,
  PermissionKey,
  ProductModuleKey,
} from "@avuny/contracts"
import type { EmployeeStatus } from "@avuny/contracts/employee"
import type { createGoalRepository } from "./goal.repository.js"
import type {
  createReviewCycleRepository,
  createReviewTemplateRepository,
} from "./review-cycle.repository.js"
import type {
  createFeedbackRequestRepository,
  createReviewRepository,
  createReviewRevisionRepository,
} from "./review.repository.js"
import type { createGoalService } from "./goal.service.js"
import type { createReviewCycleService } from "./review-cycle.service.js"
import type { createReviewService } from "./review.service.js"
import type {
  ActivityLog,
  ActivityLogEntry,
} from "../activity-log/activity-log.port.js"

export type { ActivityLog, ActivityLogEntry }

export type GoalRepository = ReturnType<typeof createGoalRepository>
export type ReviewCycleRepository = ReturnType<
  typeof createReviewCycleRepository
>
export type ReviewTemplateRepository = ReturnType<
  typeof createReviewTemplateRepository
>
export type ReviewRepository = ReturnType<typeof createReviewRepository>
export type FeedbackRequestRepository = ReturnType<
  typeof createFeedbackRequestRepository
>
export type ReviewRevisionRepository = ReturnType<
  typeof createReviewRevisionRepository
>
export type GoalService = ReturnType<typeof createGoalService>
export type ReviewCycleService = ReturnType<typeof createReviewCycleService>
export type ReviewService = ReturnType<typeof createReviewService>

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
 * states and rejects writes when `hr_performance` is not "enabled".
 * Permission is checked BEFORE the gate.
 */
export interface ModuleGate {
  getModuleStates(
    orgId: string
  ): Promise<Partial<Record<ProductModuleKey, ModuleState>>>
}

/**
 * Employee boundary (D-EMP-1). The performance service never writes
 * employee tables; it only reads the employee row to validate that
 * the employee exists in the organization, to read its status
 * (review start, D-PERF-10), to resolve display names, and to expand
 * the direct-reports scope (D-PERF-9). Reads go through the employee
 * repository, not the employee service, so no `read:employee` grant
 * is required of the performance actor — the performance permission
 * check already happened.
 *
 * `findDirectReportIds` has no employee-repository method to call:
 * the employee repository exposes no direct-reports query (reader B
 * §1d). The implementation is the same one-level `manager_id` query
 * the leave repository hosts (`leave.repository.ts`: `findDirectReportIds`),
 * copied here behind the port so services never touch `hr_employees`
 * directly. One level only: the full manager chain is a follow-up
 * (D-PERF-9).
 */
export interface EmployeePort {
  findEmployee(
    orgId: string,
    employeeId: string
  ): Promise<{ id: string; status: EmployeeStatus } | null>
  /**
   * The employee linked to a user (organization member), if any.
   * Used to resolve an actor's own scope (D-PERF-9): own scope for
   * goals/reviews means rows whose employeeId is the caller's
   * employee.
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
  /**
   * Alive employee ids whose `manager_id` is the given employee
   * (direct reports, one level). Used to expand the "direct-reports"
   * scope for goals and reviews.
   */
  findDirectReportIds(
    orgId: string,
    managerEmployeeId: string
  ): Promise<string[]>
}

/**
 * Performance settings boundary (D-PERF-7). The R3 minimum-responder
 * count is an organisation setting
 * (`hr_performance.anonymous_feedback_min_responders`, same settings
 * surface as D-REC-6). Where that surface is stored is unresolved:
 * no settings read exists in code (the D-REC-6 retention setting is
 * a decision line only — reader B §8). Until the settings owner
 * lands the read, this port returns null: unset means anonymous
 * aggregates are not shown at all. The service only depends on this
 * port, so wiring the real read touches this file alone.
 */
export interface PerformanceSettingsPort {
  /**
   * The minimum responder count for anonymous feedback aggregates,
   * or null when the setting is unset (or the settings surface is
   * not yet wired). Null means "not shown".
   */
  getAnonymousFeedbackMinResponders(orgId: string): Promise<number | null>
}

/**
 * Scope resolution (D-EMP-8 pattern, security SPEC R3). The service
 * applies the scope; the route only checks the permission. Scope levels:
 * - "all": the actor sees every performance row in the organization.
 * - "direct-reports": the actor sees rows of their own employee row
 *   plus rows of employees whose `manager_id` is the actor's row.
 * - "own": the actor sees only rows of their own employee row
 *   (linked via `user_id`).
 *
 * Reviews add a `read_all:hr-review` bypass on top of this resolver:
 * an actor holding it sees all reviews regardless of scope
 * (D-PERF-9, interview-feedback precedent). Goals have no `read_all`
 * action, so the resolver governs them directly.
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
export type PerformanceScope = "all" | "direct-reports" | "own"

export interface PerformanceScopeResolver {
  resolve(
    actorId: string,
    orgId: string
  ): Promise<{
    scope: PerformanceScope
    employeeId: string | null
  }>
}

/** Clock port so date defaults are testable (PERFORMANCE_TEST_NOW). */
export interface Clock {
  now(): Date
}

/**
 * One `canDisable` blocker, as data (FEATURES-SPEC §6): what blocks
 * disabling `hr_performance`, how many records are involved, and a link
 * to fix it. The feature-switch UI shows these; the API runs the same
 * check.
 */
export interface CanDisableBlocker {
  /** Stable code, e.g. "HR_PERFORMANCE_HAS_DRAFT_GOALS". */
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

export interface PerformanceServiceDeps {
  goals: GoalRepository
  cycles: ReviewCycleRepository
  templates: ReviewTemplateRepository
  reviews: ReviewRepository
  feedback: FeedbackRequestRepository
  revisions: ReviewRevisionRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  modules: ModuleGate
  employee: EmployeePort
  /**
   * R3 minimum-responder setting (D-PERF-7). Optional so existing
   * callers keep working; when absent the service treats the setting
   * as unset, so anonymous aggregates are never shown. The wiring
   * stage must supply the real port (deps.ts does, returning null
   * until the settings surface lands).
   */
  settings?: PerformanceSettingsPort
  /**
   * Scope resolution (D-EMP-8 pattern). Required (#464): every
   * construction supplies a resolver, so an omitted resolver
   * can never widen an actor to "all".
   */
  scope: PerformanceScopeResolver
  /**
   * Clock for business-date defaults. Optional; when absent the
   * service uses the real current time.
   */
  clock?: Clock
}

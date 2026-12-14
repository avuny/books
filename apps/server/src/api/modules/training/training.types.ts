import type {
  ModuleState,
  PermissionKey,
  ProductModuleKey,
} from "@avuny/contracts"
import type { EmployeeStatus } from "@avuny/contracts/employee"
import type { createCourseRepository } from "./course.repository.js"
import type { createTrainingSessionRepository } from "./session.repository.js"
import type { createEnrollmentRepository } from "./enrollment.repository.js"
import type {
  createCertificationReminderRepository,
  createCertificationRepository,
} from "./certification.repository.js"
import type { createCourseService } from "./course.service.js"
import type { createTrainingSessionService } from "./session.service.js"
import type { createEnrollmentService } from "./enrollment.service.js"
import type { createCertificationService } from "./certification.service.js"
import type {
  ActivityLog,
  ActivityLogEntry,
} from "../activity-log/activity-log.port.js"

export type { ActivityLog, ActivityLogEntry }

export type CourseRepository = ReturnType<typeof createCourseRepository>
export type TrainingSessionRepository = ReturnType<
  typeof createTrainingSessionRepository
>
export type EnrollmentRepository = ReturnType<
  typeof createEnrollmentRepository
>
export type CertificationRepository = ReturnType<
  typeof createCertificationRepository
>
export type CertificationReminderRepository = ReturnType<
  typeof createCertificationReminderRepository
>
export type CourseService = ReturnType<typeof createCourseService>
export type TrainingSessionService = ReturnType<
  typeof createTrainingSessionService
>
export type EnrollmentService = ReturnType<typeof createEnrollmentService>
export type CertificationService = ReturnType<
  typeof createCertificationService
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
 * states and rejects writes when `hr_training` is not "enabled".
 * Permission is checked BEFORE the gate; reads stay open while the
 * module is off (D-TRN-12, employee/recruitment/performance
 * precedent, recorded deviation from security SPEC R2).
 */
export interface ModuleGate {
  getModuleStates(
    orgId: string
  ): Promise<Partial<Record<ProductModuleKey, ModuleState>>>
}

/**
 * Employee boundary (D-EMP-1). The training service never writes
 * employee tables; it only reads the employee row to validate that
 * the employee exists in the organization, to read its status
 * (enrollment refuses inactive employees, D-TRN-4), to resolve
 * display names, to expand the direct-reports scope (D-TRN-8), and
 * to list active employees for the mandatory-gap report (D-TRN-9).
 * Reads go through the employee repository, not the employee
 * service, so no `read:employee` grant is required of the training
 * actor — the training permission check already happened.
 *
 * `findDirectReportIds` has no employee-repository method to call:
 * the employee repository exposes no direct-reports query. The
 * implementation is the same one-level `manager_id` query the leave
 * repository hosts (`leave.repository.ts`: `findDirectReportIds`),
 * copied here behind the port so services never touch `hr_employees`
 * directly. One level only (D-TRN-8).
 */
export interface EmployeePort {
  findEmployee(
    orgId: string,
    employeeId: string
  ): Promise<{ id: string; status: EmployeeStatus } | null>
  /**
   * The employee linked to a user (organization member), if any.
   * Used to resolve an actor's own scope (D-TRN-8) and the
   * my-certificates employee, which is never a client-supplied id.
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
   * scope for enrollments and certifications.
   */
  findDirectReportIds(
    orgId: string,
    managerEmployeeId: string
  ): Promise<string[]>
  /**
   * Every ACTIVE employee in the organization (mandatory-gap
   * denominator, D-TRN-9: mandatory means all active employees in
   * v1). Ids only; names resolve through `findEmployeeNames`.
   */
  findActiveEmployeeIds(orgId: string): Promise<string[]>
}

/**
 * Organization boundary: the IANA time zone that defines "today"
 * for certification validity, the expiring list, mandatory gaps and
 * the reminder job (D-TRN-6, D-TRN-10, D-TRN-11). Implemented in
 * deps.ts from `organizations.timezone` (not null, default "UTC");
 * an unknown organization resolves to "UTC" rather than failing.
 */
export interface OrganizationPort {
  getTimezone(orgId: string): Promise<string>
}

/**
 * Training settings boundary (D-TRN-11). Reminder lead times are an
 * organisation setting (`hr_training.reminder_lead_days`, same
 * settings surface as D-REC-6 / D-PERF-7). Where that surface is
 * stored is unresolved: no settings read exists in code. Until the
 * settings owner lands the read, this port returns null: unset means
 * the service falls back to the org-editable default [30, 7] days
 * (`TRAINING_REMINDER_DEFAULT_LEAD_DAYS`), never a statutory figure.
 * The service only depends on this port, so wiring the real read
 * touches deps.ts alone.
 */
export interface TrainingSettingsPort {
  /**
   * The configured reminder lead times in days, or null when the
   * setting is unset (or the settings surface is not yet wired).
   */
  getReminderLeadDays(orgId: string): Promise<number[] | null>
}

/**
 * Scope resolution (D-EMP-8 pattern, D-TRN-8). Courses and sessions
 * are the org catalog: scope does not narrow their reads. Enrollments
 * and certifications are employee-owned, so the service applies the
 * scope there:
 * - "all": the actor sees every enrollment/certification row.
 * - "direct-reports": the actor sees rows of their own employee row
 *   plus rows of employees whose `manager_id` is the actor's row.
 * - "own": the actor sees only rows of their own employee row
 *   (linked via `user_id`).
 *
 * Production wiring (deps.ts) supplies the
 * shared HR scope resolver (hr-security, D-SEC-6/7, #464) over the
 * actor's `hr_scope` grants: owner/Administrator and `scope_all` resolve to "all",
 * `scope_direct_reports` to "direct-reports", and `scope_own` — or no
 * scope grant at all — to "own". The service only depends on this port, so the
 * resolver can be swapped without touching the service.
 * `employeeId` is the actor's own employee row id in this
 * organization, or null when the actor has no linked employee row.
 */
export type TrainingScope = "all" | "direct-reports" | "own"

export interface TrainingScopeResolver {
  resolve(
    actorId: string,
    orgId: string
  ): Promise<{
    scope: TrainingScope
    employeeId: string | null
  }>
}

/** Clock port so "today" / "now" derivations are testable. */
export interface Clock {
  now(): Date
}

/**
 * One `canDisable` blocker, as data (FEATURES-SPEC §6): what blocks
 * disabling `hr_training`, how many records are involved, and a link
 * to fix it. The feature-switch UI shows these; the API runs the same
 * check.
 */
export interface CanDisableBlocker {
  /** Stable code, e.g. "HR_TRAINING_HAS_FUTURE_SESSIONS". */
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

export interface TrainingServiceDeps {
  courses: CourseRepository
  sessions: TrainingSessionRepository
  enrollments: EnrollmentRepository
  certifications: CertificationRepository
  reminders: CertificationReminderRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  modules: ModuleGate
  employee: EmployeePort
  organization: OrganizationPort
  /**
   * Reminder lead-time setting (D-TRN-11). Optional so existing
   * callers keep working; when absent the service treats the setting
   * as unset, so the [30, 7] default applies. The wiring stage must
   * supply the real port (deps.ts does, returning null until the
   * settings surface lands).
   */
  settings?: TrainingSettingsPort
  /**
   * Scope resolution (D-EMP-8 pattern). Required (#464): every
   * construction supplies a resolver, so an omitted resolver
   * can never widen an actor to "all".
   */
  scope: TrainingScopeResolver
  /**
   * Clock for business-date derivations. Optional; when absent the
   * service uses the real current time.
   */
  clock?: Clock
}

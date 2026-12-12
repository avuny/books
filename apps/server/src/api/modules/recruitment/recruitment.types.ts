import type {
  ModuleState,
  PermissionKey,
  ProductModuleKey,
} from "@avuny/contracts"
import type {
  CreateEmployeeInput,
  EmployeeDto,
} from "@avuny/contracts/employee"
import type { createApplicantRepository } from "./applicant.repository.js"
import type { createApplicationRepository } from "./application.repository.js"
import type { createInterviewRepository } from "./interview.repository.js"
import type { createJobOpeningRepository } from "./opening.repository.js"
import type { createOfferRepository } from "./offer.repository.js"
import type { createApplicantService } from "./applicant.service.js"
import type { createApplicationService } from "./application.service.js"
import type { createInterviewService } from "./interview.service.js"
import type { createJobOpeningService } from "./opening.service.js"
import type { createOfferService } from "./offer.service.js"
import type {
  ActivityLog,
  ActivityLogEntry,
} from "../activity-log/activity-log.port.js"

export type { ActivityLog, ActivityLogEntry }

export type JobOpeningRepository = ReturnType<typeof createJobOpeningRepository>
export type ApplicantRepository = ReturnType<typeof createApplicantRepository>
export type ApplicationRepository = ReturnType<
  typeof createApplicationRepository
>
export type InterviewRepository = ReturnType<typeof createInterviewRepository>
export type OfferRepository = ReturnType<typeof createOfferRepository>
export type JobOpeningService = ReturnType<typeof createJobOpeningService>
export type ApplicantService = ReturnType<typeof createApplicantService>
export type ApplicationService = ReturnType<typeof createApplicationService>
export type InterviewService = ReturnType<typeof createInterviewService>
export type OfferService = ReturnType<typeof createOfferService>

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
 * states and rejects writes when `hr_recruitment` is not "enabled".
 * Permission is checked BEFORE the gate.
 */
export interface ModuleGate {
  getModuleStates(
    orgId: string
  ): Promise<Partial<Record<ProductModuleKey, ModuleState>>>
}

/**
 * Employee boundary for hire (D-REC-8). The recruitment service never
 * writes employee tables; it only asks the employee service (through
 * this port) to create a DRAFT employee. The port is idempotent by
 * application id: a second hire for the same application returns the
 * existing employee id instead of creating another one.
 */
export interface EmployeePort {
  createDraftEmployee(
    actorId: string,
    orgId: string,
    input: CreateEmployeeInput
  ): Promise<
    | { ok: true; employeeId: string; employee: EmployeeDto }
    | { ok: false; reason: "employee_create_failed"; message: string }
  >
}

/**
 * Position boundary for opening creation (D-REC-1). The recruitment
 * service never queries org-structure tables; it only asks whether the
 * position exists in the organization. A position deleted afterwards
 * leaves the opening row intact (soft reference).
 */
export interface PositionPort {
  findPosition(
    orgId: string,
    positionId: string
  ): Promise<{ id: string } | null>
}

/**
 * Scope resolution (D-EMP-8 pattern, security SPEC R3). The service
 * applies the scope; the route only checks the permission. Scope levels:
 * - "all": the actor sees every recruitment row in the organization.
 * - "direct-reports": the actor sees rows created by themselves and by
 *   their direct reports (created_by in the resolved user ids).
 * - "own": the actor sees only rows they created (created_by = actorId).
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
export type RecruitmentScope = "all" | "direct-reports" | "own"

export interface RecruitmentScopeResolver {
  resolve(
    actorId: string,
    orgId: string
  ): Promise<{ scope: RecruitmentScope; userIds: string[] }>
}

/**
 * One `canDisable` blocker, as data (FEATURES-SPEC §6): what blocks
 * disabling `hr_recruitment`, how many records are involved, and a link
 * to fix it. The feature-switch UI shows these; the API runs the same
 * check.
 */
export interface CanDisableBlocker {
  /** Stable code, e.g. "HR_RECRUITMENT_HAS_DRAFT_OPENINGS". */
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

export interface RecruitmentServiceDeps {
  jobOpenings: JobOpeningRepository
  applicants: ApplicantRepository
  applications: ApplicationRepository
  interviews: InterviewRepository
  offers: OfferRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  modules: ModuleGate
  employee: EmployeePort
  position: PositionPort
  /**
   * Scope resolution (D-EMP-8 pattern). Required (#464): every
   * construction supplies a resolver, so an omitted resolver
   * can never widen an actor to "all".
   */
  scope: RecruitmentScopeResolver
}

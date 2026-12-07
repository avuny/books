import type {
  ModuleState,
  PermissionKey,
  ProductModuleKey,
  RoleErrorCode,
} from "@avuny/contracts"
import type { SelfServiceErrorCode } from "@avuny/contracts/self-service"
import type { LeaveErrorCode } from "@avuny/contracts/leave"
import type { AttendanceErrorCode } from "@avuny/contracts/attendance"
import type { EmployeeErrorCode } from "@avuny/contracts/employee"
import type { Result } from "@avuny/utils"
import type { HrEmployee, Tx } from "@avuny/db"
import type { createSelfServiceRepository } from "./self-service.repository.js"
import type { createSelfServiceService } from "./self-service.service.js"
import type {
  ActivityLog,
  ActivityLogEntry,
} from "../activity-log/activity-log.port.js"
import type { LeaveService } from "../leave/leave.types.js"
import type { AttendanceService } from "../attendance/attendance.types.js"
import type { ExpenseServiceCode } from "../expenses/expenses.types.js"
import type { ExpensesService } from "../expenses/expenses.types.js"
import type { EmployeeService } from "../employee/employee.types.js"
import type { EmployeeRepository } from "../employee/employee.types.js"

export type { ActivityLog, ActivityLogEntry }
export type { LeaveService, AttendanceService, ExpensesService, EmployeeService }
export type { EmployeeRepository }

export type SelfServiceRepository = ReturnType<
  typeof createSelfServiceRepository
>
export type SelfServiceService = ReturnType<typeof createSelfServiceService>

export interface PermissionChecker {
  check(
    subject: { userId: string },
    key: PermissionKey,
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean>
}

/**
 * Service-level module gate (expenses precedent). The service reads the
 * entitlement snapshot's module states. Permission is checked BEFORE the
 * gate (D-EMP-5 pattern — see the service header; SPEC §7 says gate
 * first, the deviation is flagged for Bot-001 in the PR body).
 *
 * Gate semantics here differ from expenses (D-SS-2, D-SS-3): the
 * `hr_self_service` gate refuses WRITES only; reads stay open (H11).
 * Each /me section additionally gates on its OWNING module being
 * effective — a section whose owner is off shows nothing, not an error
 * (R2). The gate is therefore consulted in two ways: `assertSelfServiceEnabled`
 * for writes, and `isModuleEffective` for section presence.
 */
export interface ModuleGate {
  getModuleStates(
    orgId: string
  ): Promise<Partial<Record<ProductModuleKey, ModuleState>>>
}

/**
 * Member → employee link (module 01 R4, SPEC §4 R1). Resolves the
 * authenticated member (`user.id`) to their employee row in this
 * organization, or null when the member has no linked employee.
 * The service never accepts an employee id from a client parameter:
 * every /me call goes through this resolver, and an unlinked actor
 * sees nothing — lists answer empty pages, single-row reads answer
 * 404, writes answer HR_SELF_EMPLOYEE_NOT_LINKED. The resolver never
 * falls through to "all" (ZERO_EMPLOYEE_ID lesson).
 */
export interface MemberLinkResolver {
  resolveLinkedEmployee(
    orgId: string,
    actorId: string
  ): Promise<HrEmployee | null>
}

/**
 * Leave port (expenses `AccountingPort` pattern): the leave service
 * behind it. Self-service only calls — it never reads leave tables and
 * never re-implements leave rules. The owning service re-checks its own
 * permission and applies its own scope; self-service always passes the
 * actor's own id and the linked employee id, never a privileged actor.
 */
export interface LeavePort {
  listLeaveRequests: LeaveService["listLeaveRequests"]
  listLeaveBalances: LeaveService["listLeaveBalances"]
  createLeaveRequest: LeaveService["createLeaveRequest"]
}

/**
 * Attendance port: the attendance service behind it. Same seam as the
 * leave port — self-service only calls, never reads attendance tables.
 * `clockOut` takes the record id, so the service resolves the actor's
 * open record first (listRecords, status OPEN) and passes that id.
 */
export interface AttendancePort {
  listRecords: AttendanceService["listRecords"]
  clockIn: AttendanceService["clockIn"]
  clockOut: AttendanceService["clockOut"]
}

/** Expenses port: the expenses service behind it (read-only from /me). */
export interface ExpensesPort {
  listExpenseClaims: ExpensesService["listExpenseClaims"]
  getExpenseEmployeeBalance: ExpensesService["getExpenseEmployeeBalance"]
}

/**
 * Employee port: the employee service behind it. `get` is the profile
 * read seam (D-EMP-3: it masks nationalId/birthDate without
 * `read_sensitive:employee`). Self-service never reads employee tables.
 */
export interface EmployeePort {
  get: EmployeeService["get"]
}

/**
 * Every code a self-service method can return: the module's own codes,
 * the shared permission denial, and the owning services' codes, which
 * are surfaced unchanged when a delegated call fails (their own
 * permission, gate, and domain failures — e.g. a leave overlap or an
 * already-checked-in clock-in). The route error maps list exactly the
 * codes each endpoint can return. For expenses the union takes the
 * service-level `ExpenseServiceCode`, not the contracts
 * `ExpenseErrorCode`: the expenses service also surfaces the two
 * accounting codes `JOURNAL_NOT_POSTED_MODULE_OFF` (403) and
 * `JOURNAL_ENTRY_PERIOD_CLOSED` (409) unchanged, and they cannot be
 * dropped without breaking the passthrough. They cannot arise from
 * the read-only /me list/balance delegation (posting codes), the same
 * as the expenses module's own balance route, which lists only its own
 * codes under the same `Record<ExpenseServiceCode, ...>` cast.
 */
export type SelfServiceCode =
  | SelfServiceErrorCode
  | LeaveErrorCode
  | AttendanceErrorCode
  | ExpenseServiceCode
  | EmployeeErrorCode
  | RoleErrorCode

/**
 * One `canDisable` blocker, as data (FEATURES-SPEC §6): what blocks
 * disabling `hr_self_service`, how many records are involved, and a link
 * to fix it. The feature-switch UI shows these; the API runs the same
 * check.
 */
export interface CanDisableBlocker {
  /** Stable code, e.g. "HR_SELF_HAS_PENDING_CHANGE_REQUESTS". */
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

export interface SelfServiceServiceDeps {
  repository: SelfServiceRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  modules: ModuleGate
  memberLink: MemberLinkResolver
  leave: LeavePort
  attendance: AttendancePort
  expenses: ExpensesPort
  employee: EmployeePort
}

export type { Tx }

/** Re-exported so service specs can type delegated results. */
export type { Result }

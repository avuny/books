import type {
  ModuleState,
  PermissionKey,
  ProductModuleKey,
} from "@avuny/contracts"
import type {
  HeadcountCountedStatus,
  ReportScope,
} from "@avuny/contracts/reports"
import type { createReportSnapshotRepository } from "./reports.snapshot-repository.js"
import type { createReportsService } from "./reports.service.js"
import type {
  ActivityLog,
  ActivityLogEntry,
} from "../activity-log/activity-log.port.js"

export type { ActivityLog, ActivityLogEntry }

export type ReportSnapshotRepository = ReturnType<
  typeof createReportSnapshotRepository
>
export type ReportsService = ReturnType<typeof createReportsService>

export interface PermissionChecker {
  check(
    subject: { userId: string },
    key: PermissionKey,
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean>
}

/**
 * Service-level module gate (training precedent). The service reads
 * the entitlement snapshot's module states. Permission is checked
 * BEFORE the gate. Unlike training's reads-stay-open deviation,
 * reports refuse reads while `hr_reports` is off (D-REP-14: the
 * route gate refuses them too, so the service and the gate agree),
 * and a report whose owning module is off refuses
 * HR_REPORT_SOURCE_MODULE_DISABLED (D-REP-7).
 */
export interface ModuleGate {
  getModuleStates(
    orgId: string
  ): Promise<Partial<Record<ProductModuleKey, ModuleState>>>
}

/**
 * Scope narrowing handed to every aggregate port (D-REP-5):
 * `employeeIds: null` means the whole organization ("all"); an array
 * (possibly empty) means only those employees. An own/direct-reports
 * actor with no linked employee row resolves to an empty array, so
 * aggregates answer empty rather than leaking existence (leave
 * balances precedent).
 */
export interface ReportEmployeeFilter {
  employeeIds: readonly string[] | null
  departmentId: string | null
  /** HR branch (work unit), explicitly not an operational branch (OD-3). */
  branchId: string | null
}

/** One counted employee, slim: no sensitive fields ever (H7). */
export interface ReportEmployeeSummary {
  id: string
  /** Display name ("First Last"); only certificate rows carry names. */
  name: string
  status: string
  departmentId: string | null
  branchId: string | null
  managerId: string | null
}

export interface HeadcountAggregateRow {
  departmentId: string | null
  branchId: string | null
  status: HeadcountCountedStatus
  count: number
}

export interface TurnoverAggregateRow {
  departmentId: string | null
  terminations: number
  openingHeadcount: number
  closingHeadcount: number
}

/**
 * Employee boundary (D-REP-6, AC4). Reports never queries the
 * employee table; this port is implemented in deps.ts over the
 * employee repository's read-only report aggregates. It is not the
 * permission-checked employee service: the report permission check
 * already happened (SPEC R1), so no `read:employee` grant is
 * required of the report reader.
 */
export interface EmployeeReportPort {
  /** Direct reports of one employee (manager_id, one level). */
  findDirectReportIds(
    orgId: string,
    managerEmployeeId: string
  ): Promise<string[]>
  /**
   * Live counted headcount (ACTIVE / ON_LEAVE / SUSPENDED, D-REP-8)
   * grouped by department, HR branch and status.
   */
  aggregateHeadcount(
    orgId: string,
    filter: ReportEmployeeFilter
  ): Promise<HeadcountAggregateRow[]>
  /** Hires and terminations by hire/termination date inside a period. */
  countMovement(
    orgId: string,
    filter: ReportEmployeeFilter & { from: string; to: string }
  ): Promise<{ hires: number; terminations: number }>
  /**
   * Turnover inputs by department (D-REP-9): terminations inside the
   * period, counted headcount the day before `from` (opening) and on
   * `to` (closing), derived from hire/termination dates.
   */
  aggregateTurnover(
    orgId: string,
    filter: ReportEmployeeFilter & { from: string; to: string }
  ): Promise<TurnoverAggregateRow[]>
  /**
   * Slim employee summaries for the given statuses (snapshot capture
   * reads the counted statuses; certificates read counted for the
   * expiring list and ACTIVE for the mandatory-gap denominator).
   */
  listEmployees(
    orgId: string,
    filter: ReportEmployeeFilter & { statuses: readonly string[] }
  ): Promise<ReportEmployeeSummary[]>
}

/**
 * Organization-structure boundary: department / HR-branch labels for
 * aggregate rows, implemented over the org-structure repository.
 */
export interface OrgStructureReportPort {
  findDepartmentNames(
    orgId: string,
    departmentIds: readonly string[]
  ): Promise<Map<string, string>>
  findBranchNames(
    orgId: string,
    branchIds: readonly string[]
  ): Promise<Map<string, string>>
}

/** One shift assignment overlapping the absence period, with its shift. */
export interface AbsenceAssignmentInput {
  employeeId: string
  departmentId: string | null
  branchId: string | null
  status: string
  hireDate: string | null
  terminationDate: string | null
  /** Weekday numbers (0 = Sunday) the shift does not work. */
  weeklyOffDays: readonly number[]
  effectiveFrom: string
  effectiveTo: string | null
}

export interface AbsenceRecordInput {
  employeeId: string
  workDate: string
  lateMinutes: number
}

/**
 * Attendance boundary (D-REP-10). The port returns the bounded raw
 * inputs (assignments in force overlapping the period, attendance
 * records inside it, active-calendar holiday dates); the pure
 * derivation in reports.rules.ts turns them into expected / attended
 * / absent / approved-leave / late figures. Implemented over the
 * attendance repository; reports never queries attendance tables.
 */
export interface AttendanceReportPort {
  listAbsenceInputs(
    orgId: string,
    filter: ReportEmployeeFilter & { from: string; to: string }
  ): Promise<{
    assignments: AbsenceAssignmentInput[]
    records: AbsenceRecordInput[]
    holidayDates: string[]
  }>
}

export interface ApprovedLeaveInput {
  employeeId: string
  startDate: string
  endDate: string
}

/** One employee's positive-or-not balance for one ACTIVE leave type. */
export interface LeaveBalanceInput {
  employeeId: string
  departmentId: string | null
  leaveTypeId: string
  leaveTypeNameEn: string | null
  leaveTypeNameAr: string | null
  /** Exact half-units, leave `computeBalance` semantics (D-REP-11). */
  balanceHalfUnits: number
}

/**
 * Leave boundary (D-REP-10/11), implemented over the leave
 * repository. Approved-leave ranges feed the absence derivation;
 * grouped ledger balances feed leave liability. No money, no
 * journal (D-HR-26).
 */
export interface LeaveReportPort {
  listApprovedLeave(
    orgId: string,
    filter: ReportEmployeeFilter & { from: string; to: string }
  ): Promise<ApprovedLeaveInput[]>
  /**
   * Per-employee, per-ACTIVE-type ledger balances (half-units) for
   * counted employees, optionally as of a ledger effective-date
   * cutoff. The service keeps positive balances only and groups by
   * leave type and department.
   */
  listBalances(
    orgId: string,
    filter: ReportEmployeeFilter & { asOf: string | null }
  ): Promise<LeaveBalanceInput[]>
}

export interface ExpiringCertificateInput {
  employeeId: string
  courseId: string | null
  certificateNameEn: string | null
  certificateNameAr: string | null
  expiresOn: string
}

export interface MandatoryCourseInput {
  id: string
  nameEn: string | null
  nameAr: string | null
}

/**
 * Training boundary (D-REP-12), implemented over the certification
 * and course repositories. The expiring list is slim (no
 * certificate number — detail-only in training, D-TRN-14); the
 * mandatory gap reuses the training coverage semantics (non-revoked,
 * not expired in the organization zone). Report permission only; no
 * extra training list keys.
 */
export interface TrainingReportPort {
  listExpiringCertificates(
    orgId: string,
    input: { employeeIds: readonly string[]; expiresOnTo: string }
  ): Promise<ExpiringCertificateInput[]>
  listMandatoryCourses(orgId: string): Promise<MandatoryCourseInput[]>
  listMandatoryCoverage(
    orgId: string,
    input: { courseIds: readonly string[]; today: string }
  ): Promise<{ employeeId: string; courseId: string }[]>
}

/**
 * Organization boundary: the IANA time zone that defines business
 * dates (month ends, certificate expiry, "today"). Implemented in
 * deps.ts over the attendance repository's timezone read; an unknown
 * organization resolves to "UTC" rather than failing.
 */
export interface OrganizationPort {
  getTimezone(orgId: string): Promise<string>
}

/**
 * Scope resolution (D-REP-5). The service applies own /
 * direct-reports / all to every aggregate and snapshot read.
 * Production wiring (deps.ts) supplies the
 * shared HR scope resolver (hr-security, D-SEC-6/7, #464) over the
 * actor's `hr_scope` grants: owner/Administrator and `scope_all` resolve to "all",
 * `scope_direct_reports` to "direct-reports", and `scope_own` — or no
 * scope grant at all — to "own". `employeeId` is the
 * actor's own employee row id, or null when unlinked.
 */
export interface ReportsScopeResolver {
  resolve(
    actorId: string,
    orgId: string
  ): Promise<{ scope: ReportScope; employeeId: string | null }>
}

/** Clock port so "today" / capture instants are testable. */
export interface Clock {
  now(): Date
}

/** One `canDisable` blocker, as data (FEATURES-SPEC section 6). */
export interface CanDisableBlocker {
  code: string
  what: string
  howMany: number
  link: string
}

export interface CanDisableResult {
  allowed: boolean
  blockers: CanDisableBlocker[]
}

export interface ReportsServiceDeps {
  snapshots: ReportSnapshotRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  modules: ModuleGate
  employee: EmployeeReportPort
  orgStructure: OrgStructureReportPort
  attendance: AttendanceReportPort
  leave: LeaveReportPort
  training: TrainingReportPort
  organization: OrganizationPort
  /** Scope resolution. Required (#464): no absent-resolver "all" default. */
  scope: ReportsScopeResolver
  /** Optional; when absent the service uses the real current time. */
  clock?: Clock
}

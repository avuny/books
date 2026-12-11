import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { getAttendanceRepository } from "../attendance/deps.js"
import { getEmployeeRepository } from "../employee/deps.js"
import { getLeaveRepository } from "../leave/deps.js"
import { getOrgStructureRepository } from "../org-structure/deps.js"
import { getPermissionChecker } from "../role/deps.js"
import {
  getCertificationRepository,
  getCourseRepository,
} from "../training/deps.js"
import { createReportSnapshotRepository } from "./reports.snapshot-repository.js"
import { createReportsService } from "./reports.service.js"
import { canDisableReports } from "./reports.can-disable.js"
import type {
  AttendanceReportPort,
  CanDisableResult,
  EmployeeReportPort,
  LeaveReportPort,
  ModuleGate,
  OrganizationPort,
  OrgStructureReportPort,
  ReportSnapshotRepository,
  ReportsScopeResolver,
  ReportsService,
  ReportsServiceDeps,
  TrainingReportPort,
} from "./reports.types.js"

let _snapshotRepo: ReportSnapshotRepository | undefined
let _service: ReportsService | undefined

export function getReportSnapshotRepository(): ReportSnapshotRepository {
  if (!_snapshotRepo) {
    _snapshotRepo = createReportSnapshotRepository({ db })
  }
  return _snapshotRepo
}

/** Dashboard-pattern module gate: entitlement snapshot module states. */
const moduleGate: ModuleGate = {
  async getModuleStates(orgId) {
    const snapshot = await getEntitlementSnapshot(db, orgId)
    return Object.fromEntries(
      Object.entries(snapshot.modules).map(([key, value]) => [key, value.state])
    ) as Partial<Record<ProductModuleKey, ModuleState>>
  },
}

/**
 * Cross-module ports (D-REP-6, AC4): every port is implemented over
 * the owning module's repository read aggregates — never its
 * permission-checked list service (the report permission check
 * already happened, SPEC R1) and never a direct query against a
 * foreign table from this module. The declared edges are hr_core
 * (hard) plus hr_attendance / hr_leave / hr_training (soft,
 * product-modules.ts), which the module-deps import scan enforces.
 */
const employeePort: EmployeeReportPort = {
  findDirectReportIds: (orgId, managerEmployeeId) =>
    getEmployeeRepository().findDirectReportIds(orgId, managerEmployeeId),
  aggregateHeadcount: (orgId, filter) =>
    getEmployeeRepository().aggregateHeadcountForReport(orgId, filter),
  countMovement: (orgId, filter) =>
    getEmployeeRepository().countMovementForReport(orgId, filter),
  aggregateTurnover: (orgId, filter) =>
    getEmployeeRepository().aggregateTurnoverForReport(orgId, filter),
  listEmployees: (orgId, filter) =>
    getEmployeeRepository().listEmployeesForReport(orgId, filter),
}

const orgStructurePort: OrgStructureReportPort = {
  findDepartmentNames: (orgId, departmentIds) =>
    getOrgStructureRepository().findDepartmentNames(orgId, departmentIds),
  findBranchNames: (orgId, branchIds) =>
    getOrgStructureRepository().findBranchNames(orgId, branchIds),
}

const attendancePort: AttendanceReportPort = {
  listAbsenceInputs: (orgId, filter) =>
    getAttendanceRepository().listAbsenceInputsForReport(orgId, filter),
}

const leavePort: LeaveReportPort = {
  listApprovedLeave: (orgId, filter) =>
    getLeaveRepository().listApprovedLeaveForReport(orgId, filter),
  listBalances: (orgId, filter) =>
    getLeaveRepository().aggregateLeaveLiabilityForReport(orgId, filter),
}

const trainingPort: TrainingReportPort = {
  listExpiringCertificates: (orgId, input) =>
    getCertificationRepository().listExpiringForReport(orgId, input),
  async listMandatoryCourses(orgId) {
    const courses = await getCourseRepository().listMandatoryActive(orgId)
    return courses.map((course) => ({
      id: course.id,
      nameEn: course.nameEn,
      nameAr: course.nameAr,
    }))
  },
  listMandatoryCoverage: (orgId, input) =>
    getCertificationRepository().listMandatoryCoverage(
      orgId,
      input.courseIds,
      input.today
    ),
}

/**
 * Organization boundary: the organization time zone defines business
 * dates (D-REP-16). Read through the attendance repository's
 * timezone read so this module touches no foreign table; an unknown
 * organization resolves to "UTC" rather than failing.
 */
const organizationPort: OrganizationPort = {
  async getTimezone(orgId) {
    return (await getAttendanceRepository().getOrgTimezone(orgId)) ?? "UTC"
  },
}

/**
 * Scope resolution (D-REP-5). Default: every actor holding the
 * permission resolves to "all". No scoped grants exist yet — #464
 * (D-HR-22) owns the role grants that will make "direct-reports"
 * and "own" live, at which point this resolver is replaced. The
 * service only depends on the port, so the swap touches this file
 * alone.
 */
const defaultScopeResolver: ReportsScopeResolver = {
  async resolve() {
    return { scope: "all", employeeId: null }
  },
}

const clock = { now: () => new Date() }

function getDeps(): ReportsServiceDeps {
  return {
    snapshots: getReportSnapshotRepository(),
    permissions: getPermissionChecker(),
    activityLog: activityLogService,
    modules: moduleGate,
    employee: employeePort,
    orgStructure: orgStructurePort,
    attendance: attendancePort,
    leave: leavePort,
    training: trainingPort,
    organization: organizationPort,
    scope: defaultScopeResolver,
    clock,
  }
}

export function getReportsService(): ReportsService {
  if (!_service) {
    _service = createReportsService(getDeps())
  }
  return _service
}

/** `canDisable(orgId)` for the feature-switch API (D-REP-14). */
export async function getReportsCanDisable(
  orgId: string
): Promise<CanDisableResult> {
  return canDisableReports({}, orgId)
}

export const reportSnapshotRepository = new Proxy(
  {} as ReportSnapshotRepository,
  {
    get(_target, prop) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (getReportSnapshotRepository() as any)[prop]
    },
  }
)

export const reportsService = new Proxy({} as ReportsService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getReportsService() as any)[prop]
  },
})

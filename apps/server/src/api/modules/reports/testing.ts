import type { Result } from "@avuny/utils"
import type { HrReportSnapshot, Tx } from "@avuny/db"
import type { PermissionKey, ReportScope } from "@avuny/contracts"
import type {
  AbsenceAssignmentInput,
  AbsenceRecordInput,
  ActivityLog,
  ActivityLogEntry,
  ApprovedLeaveInput,
  AttendanceReportPort,
  Clock,
  EmployeeReportPort,
  ExpiringCertificateInput,
  HeadcountAggregateRow,
  LeaveBalanceInput,
  LeaveReportPort,
  MandatoryCourseInput,
  ModuleGate,
  OrganizationPort,
  OrgStructureReportPort,
  PermissionChecker,
  ReportEmployeeFilter,
  ReportEmployeeSummary,
  ReportSnapshotRepository,
  ReportsScopeResolver,
  ReportsServiceDeps,
  TrainingReportPort,
  TurnoverAggregateRow,
} from "./reports.types.js"
import type {
  SnapshotEntryInput,
  SnapshotScopeFilter,
} from "./reports.snapshot-repository.js"

export const REPORTS_TEST_NOW = new Date("2026-06-15T09:00:00Z")

/** Scope helper: null matches everything, an array restricts. */
function scopeMatches(
  filter: ReportEmployeeFilter,
  employee: { id: string; departmentId: string | null; branchId: string | null }
): boolean {
  if (filter.employeeIds !== null && !filter.employeeIds.includes(employee.id)) {
    return false
  }
  if (filter.departmentId !== null && employee.departmentId !== filter.departmentId) {
    return false
  }
  if (filter.branchId !== null && employee.branchId !== filter.branchId) {
    return false
  }
  return true
}

/* ------------------------------------------------------------- row makers */

export function makeReportEmployee(
  overrides: Partial<ReportEmployeeSummary> & {
    hireDate?: string | null
    terminationDate?: string | null
  } = {}
): ReportEmployeeSummary & {
  hireDate: string | null
  terminationDate: string | null
} {
  return {
    id: "employee-1",
    name: "Ada Lovelace",
    status: "ACTIVE",
    departmentId: "department-1",
    branchId: "branch-1",
    managerId: null,
    hireDate: "2025-01-01",
    terminationDate: null,
    ...overrides,
  }
}

export function makeSnapshotRow(
  overrides: Partial<HrReportSnapshot> = {}
): HrReportSnapshot {
  return {
    id: "snapshot-1",
    orgId: "org-1",
    month: "2026-05-01",
    version: 1,
    status: "CAPTURED",
    entryCount: 0,
    capturedAt: REPORTS_TEST_NOW,
    createdBy: "user-1",
    createdAt: REPORTS_TEST_NOW,
    updatedAt: REPORTS_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

/* --------------------------------------------------- fake snapshot repo */

interface FakeSnapshotEntry extends SnapshotEntryInput {
  orgId: string
  snapshotId: string
}

export function createFakeReportSnapshotRepository(
  initial: HrReportSnapshot[] = []
): ReportSnapshotRepository & {
  rows: Map<string, HrReportSnapshot>
  entries: FakeSnapshotEntry[]
} {
  const rows = new Map<string, HrReportSnapshot>(
    initial.map((r) => [r.id, { ...r }])
  )
  const entries: FakeSnapshotEntry[] = []
  let seq = initial.length + 1

  const alive = (orgId: string): HrReportSnapshot[] =>
    [...rows.values()].filter((r) => r.orgId === orgId && r.deletedAt === null)

  const repo: ReportSnapshotRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async capture(orgId, input) {
      const latest = alive(orgId)
        .filter((r) => r.month === input.month)
        .sort((a, b) => b.version - a.version)[0]
      const row = makeSnapshotRow({
        id: `snapshot-${seq++}`,
        orgId,
        month: input.month,
        version: (latest?.version ?? 0) + 1,
        entryCount: input.entries.length,
        capturedAt: input.capturedAt,
        createdBy: input.createdBy,
        createdAt: input.capturedAt,
        updatedAt: input.capturedAt,
      })
      rows.set(row.id, row)
      for (const entry of input.entries) {
        entries.push({ ...entry, orgId, snapshotId: row.id })
      }
      return { snapshot: row, created: true }
    },

    async findLatestForMonth(orgId, month) {
      return (
        alive(orgId)
          .filter((r) => r.month === month)
          .sort((a, b) => b.version - a.version)[0] ?? null
      )
    },

    async listSnapshots(orgId, pagination) {
      const sorted = alive(orgId).sort(
        (a, b) =>
          b.month.localeCompare(a.month) || b.version - a.version
      )
      const start = (pagination.page - 1) * pagination.pageSize
      return {
        rows: sorted.slice(start, start + pagination.pageSize),
        total: sorted.length,
      }
    },

    async aggregateEntries(
      orgId: string,
      snapshotId: string,
      filter: SnapshotScopeFilter
    ): Promise<HeadcountAggregateRow[]> {
      if (filter.scope !== "all" && filter.employeeId === null) return []
      const groups = new Map<string, HeadcountAggregateRow>()
      for (const entry of entries) {
        if (entry.orgId !== orgId || entry.snapshotId !== snapshotId) continue
        if (filter.scope === "own" && entry.employeeId !== filter.employeeId) {
          continue
        }
        if (
          filter.scope === "direct-reports" &&
          entry.employeeId !== filter.employeeId &&
          entry.managerId !== filter.employeeId
        ) {
          continue
        }
        if (filter.departmentId && entry.departmentId !== filter.departmentId) {
          continue
        }
        if (filter.branchId && entry.branchId !== filter.branchId) continue
        const key = `${entry.departmentId ?? ""}:${entry.branchId ?? ""}:${entry.status}`
        const group = groups.get(key) ?? {
          departmentId: entry.departmentId,
          branchId: entry.branchId,
          status: entry.status,
          count: 0,
        }
        group.count += 1
        groups.set(key, group)
      }
      return [...groups.values()]
    },

    async listEntryEmployeeIds(orgId, snapshotId) {
      return entries
        .filter((e) => e.orgId === orgId && e.snapshotId === snapshotId)
        .map((e) => e.employeeId)
    },
  }

  return { ...repo, rows, entries }
}

/* ------------------------------------------------------------------ ports */

export class FakeActivityLog implements ActivityLog {
  entries: ActivityLogEntry[] = []

  async log(entry: ActivityLogEntry): Promise<void> {
    this.entries.push({ ...entry })
  }
}

export class FakePermissionChecker implements PermissionChecker {
  allowed = new Set<string>()
  denied = new Set<string>()
  checks: { key: PermissionKey; orgId?: string; resourceId?: string }[] = []
  private allowAll: boolean | null = null

  allow(...keys: PermissionKey[]): this {
    for (const key of keys) {
      this.allowed.add(key)
      this.denied.delete(key)
    }
    return this
  }

  deny(...keys: PermissionKey[]): this {
    for (const key of keys) {
      this.allowed.delete(key)
      this.denied.add(key)
    }
    return this
  }

  setAllow(allow: boolean): this {
    this.allowAll = allow
    return this
  }

  async check(
    _subject: { userId: string },
    key: PermissionKey,
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean> {
    this.checks.push({ key, orgId: ctx?.orgId, resourceId: ctx?.resourceId })
    if (this.denied.has(key)) return false
    // setAllow(true) is allow-all; setAllow(false) is deny-by-default
    // with the allow() list still honoured, so a spec can grant
    // exactly the keys under test (per-report key, sensitive leg,
    // export) and nothing else.
    if (this.allowAll === true) return true
    return this.allowed.has(key)
  }
}

export class FakeModuleGate implements ModuleGate {
  private states: Partial<Record<string, "enabled" | "disabled" | "locked">> =
    {
      hr_reports: "enabled",
      hr_core: "enabled",
      hr_attendance: "enabled",
      hr_leave: "enabled",
      hr_training: "enabled",
    }

  constructor(
    initial: Partial<Record<string, "enabled" | "disabled" | "locked">> = {}
  ) {
    this.states = { ...this.states, ...initial }
  }

  setState(key: string, state: "enabled" | "disabled" | "locked"): this {
    this.states[key] = state
    return this
  }

  async getModuleStates(
    _orgId: string
  ): Promise<Partial<Record<string, "enabled" | "disabled">>> {
    return this.states as never
  }
}

export type FakeReportEmployee = ReturnType<typeof makeReportEmployee>

export class FakeEmployeeReportPort implements EmployeeReportPort {
  employees: FakeReportEmployee[] = []

  addEmployee(employee: FakeReportEmployee): this {
    this.employees.push({ ...employee })
    return this
  }

  private counted(filter: ReportEmployeeFilter): FakeReportEmployee[] {
    return this.employees.filter(
      (e) =>
        ["ACTIVE", "ON_LEAVE", "SUSPENDED"].includes(e.status) &&
        scopeMatches(filter, e)
    )
  }

  async findDirectReportIds(
    _orgId: string,
    managerEmployeeId: string
  ): Promise<string[]> {
    return this.employees
      .filter((e) => e.managerId === managerEmployeeId)
      .map((e) => e.id)
  }

  async aggregateHeadcount(
    _orgId: string,
    filter: ReportEmployeeFilter
  ): Promise<HeadcountAggregateRow[]> {
    const groups = new Map<string, HeadcountAggregateRow>()
    for (const employee of this.counted(filter)) {
      const key = `${employee.departmentId ?? ""}:${employee.branchId ?? ""}:${employee.status}`
      const group = groups.get(key) ?? {
        departmentId: employee.departmentId,
        branchId: employee.branchId,
        status: employee.status as HeadcountAggregateRow["status"],
        count: 0,
      }
      group.count += 1
      groups.set(key, group)
    }
    return [...groups.values()]
  }

  async countMovement(
    _orgId: string,
    filter: ReportEmployeeFilter & { from: string; to: string }
  ): Promise<{ hires: number; terminations: number }> {
    const scoped = this.employees.filter((e) => scopeMatches(filter, e))
    return {
      hires: scoped.filter(
        (e) =>
          e.hireDate !== null && filter.from <= e.hireDate && e.hireDate <= filter.to
      ).length,
      terminations: scoped.filter(
        (e) =>
          e.terminationDate !== null &&
          filter.from <= e.terminationDate &&
          e.terminationDate <= filter.to
      ).length,
    }
  }

  async aggregateTurnover(
    _orgId: string,
    filter: ReportEmployeeFilter & { from: string; to: string }
  ): Promise<TurnoverAggregateRow[]> {
    const countedAt = (e: FakeReportEmployee, date: string): boolean =>
      e.status !== "DRAFT" &&
      (e.hireDate === null || e.hireDate <= date) &&
      (e.terminationDate === null || e.terminationDate > date)
    const dayBeforeFrom = new Date(`${filter.from}T00:00:00Z`)
    dayBeforeFrom.setUTCDate(dayBeforeFrom.getUTCDate() - 1)
    const openingDate = dayBeforeFrom.toISOString().slice(0, 10)
    const groups = new Map<string, TurnoverAggregateRow>()
    for (const employee of this.employees.filter((e) =>
      scopeMatches(filter, e)
    )) {
      const key = employee.departmentId ?? ""
      const group = groups.get(key) ?? {
        departmentId: employee.departmentId,
        terminations: 0,
        openingHeadcount: 0,
        closingHeadcount: 0,
      }
      if (
        employee.terminationDate !== null &&
        filter.from <= employee.terminationDate &&
        employee.terminationDate <= filter.to
      ) {
        group.terminations += 1
      }
      if (countedAt(employee, openingDate)) group.openingHeadcount += 1
      if (countedAt(employee, filter.to)) group.closingHeadcount += 1
      groups.set(key, group)
    }
    return [...groups.values()]
  }

  async listEmployees(
    _orgId: string,
    filter: ReportEmployeeFilter & { statuses: readonly string[] }
  ): Promise<ReportEmployeeSummary[]> {
    return this.employees
      .filter(
        (e) => filter.statuses.includes(e.status) && scopeMatches(filter, e)
      )
      .map(({ hireDate: _hire, terminationDate: _term, ...summary }) => summary)
  }
}

export class FakeOrgStructureReportPort implements OrgStructureReportPort {
  departments = new Map<string, string>([["department-1", "Operations"]])
  branches = new Map<string, string>([["branch-1", "Main"]])

  async findDepartmentNames(
    _orgId: string,
    departmentIds: readonly string[]
  ): Promise<Map<string, string>> {
    return new Map(
      departmentIds.flatMap((id) => {
        const name = this.departments.get(id)
        return name ? [[id, name] as const] : []
      })
    )
  }

  async findBranchNames(
    _orgId: string,
    branchIds: readonly string[]
  ): Promise<Map<string, string>> {
    return new Map(
      branchIds.flatMap((id) => {
        const name = this.branches.get(id)
        return name ? [[id, name] as const] : []
      })
    )
  }
}

export class FakeAttendanceReportPort implements AttendanceReportPort {
  assignments: AbsenceAssignmentInput[] = []
  records: AbsenceRecordInput[] = []
  holidayDates: string[] = []

  async listAbsenceInputs(
    _orgId: string,
    filter: ReportEmployeeFilter & { from: string; to: string }
  ) {
    const inScope = (employeeId: string, departmentId: string | null, branchId: string | null) =>
      scopeMatches(filter, { id: employeeId, departmentId, branchId })
    return {
      assignments: this.assignments.filter((a) =>
        inScope(a.employeeId, a.departmentId, a.branchId)
      ),
      records: this.records.filter(
        (r) => filter.from <= r.workDate && r.workDate <= filter.to
      ),
      holidayDates: this.holidayDates.filter(
        (d) => filter.from <= d && d <= filter.to
      ),
    }
  }
}

export class FakeLeaveReportPort implements LeaveReportPort {
  approvedLeave: ApprovedLeaveInput[] = []
  balances: LeaveBalanceInput[] = []

  async listApprovedLeave(
    _orgId: string,
    filter: ReportEmployeeFilter & { from: string; to: string }
  ): Promise<ApprovedLeaveInput[]> {
    return this.approvedLeave.filter(
      (leave) =>
        leave.startDate <= filter.to &&
        filter.from <= leave.endDate &&
        (filter.employeeIds === null ||
          filter.employeeIds.includes(leave.employeeId))
    )
  }

  async listBalances(
    _orgId: string,
    filter: ReportEmployeeFilter & { asOf: string | null }
  ): Promise<LeaveBalanceInput[]> {
    return this.balances.filter((balance) =>
      scopeMatches(filter, {
        id: balance.employeeId,
        departmentId: balance.departmentId,
        branchId: filter.branchId,
      })
    )
  }
}

export class FakeTrainingReportPort implements TrainingReportPort {
  expiring: ExpiringCertificateInput[] = []
  mandatoryCourses: MandatoryCourseInput[] = []
  coverage: { employeeId: string; courseId: string }[] = []

  async listExpiringCertificates(
    _orgId: string,
    input: { employeeIds: readonly string[]; expiresOnTo: string }
  ): Promise<ExpiringCertificateInput[]> {
    return this.expiring.filter(
      (row) =>
        input.employeeIds.includes(row.employeeId) &&
        row.expiresOn <= input.expiresOnTo
    )
  }

  async listMandatoryCourses(
    _orgId: string
  ): Promise<MandatoryCourseInput[]> {
    return this.mandatoryCourses
  }

  async listMandatoryCoverage(
    _orgId: string,
    input: { courseIds: readonly string[]; today: string }
  ): Promise<{ employeeId: string; courseId: string }[]> {
    return this.coverage.filter((pair) => input.courseIds.includes(pair.courseId))
  }
}

export class FakeOrganizationPort implements OrganizationPort {
  timezone = "UTC"

  setTimezone(timezone: string): this {
    this.timezone = timezone
    return this
  }

  async getTimezone(_orgId: string): Promise<string> {
    return this.timezone
  }
}

export class FakeScopeResolver implements ReportsScopeResolver {
  scope: ReportScope = "all"
  employeeId: string | null = null

  async resolve(
    _actorId: string,
    _orgId: string
  ): Promise<{ scope: ReportScope; employeeId: string | null }> {
    return { scope: this.scope, employeeId: this.employeeId }
  }
}

export class FakeClock implements Clock {
  nowValue: Date = REPORTS_TEST_NOW

  setNow(now: Date): this {
    this.nowValue = now
    return this
  }

  now(): Date {
    return this.nowValue
  }
}

/* ------------------------------------------------------- deps for the spec */

export interface FakeReportsDeps {
  deps: ReportsServiceDeps
  snapshots: ReturnType<typeof createFakeReportSnapshotRepository>
  permissions: FakePermissionChecker
  activityLog: FakeActivityLog
  modules: FakeModuleGate
  employee: FakeEmployeeReportPort
  orgStructure: FakeOrgStructureReportPort
  attendance: FakeAttendanceReportPort
  leave: FakeLeaveReportPort
  training: FakeTrainingReportPort
  organization: FakeOrganizationPort
  scope: FakeScopeResolver
  clock: FakeClock
}

export function createFakeReportsDeps(
  initial: { snapshots?: HrReportSnapshot[] } = {}
): FakeReportsDeps {
  const snapshots = createFakeReportSnapshotRepository(initial.snapshots ?? [])
  const permissions = new FakePermissionChecker()
  const activityLog = new FakeActivityLog()
  const modules = new FakeModuleGate()
  const employee = new FakeEmployeeReportPort()
  const orgStructure = new FakeOrgStructureReportPort()
  const attendance = new FakeAttendanceReportPort()
  const leave = new FakeLeaveReportPort()
  const training = new FakeTrainingReportPort()
  const organization = new FakeOrganizationPort()
  const scope = new FakeScopeResolver()
  const clock = new FakeClock()

  const deps: ReportsServiceDeps = {
    snapshots,
    permissions,
    activityLog,
    modules,
    employee,
    orgStructure,
    attendance,
    leave,
    training,
    organization,
    scope,
    clock,
  }

  return {
    deps,
    snapshots,
    permissions,
    activityLog,
    modules,
    employee,
    orgStructure,
    attendance,
    leave,
    training,
    organization,
    scope,
    clock,
  }
}

/** A Result the spec can assert on without importing @avuny/utils types. */
export type SpecResult<T, E extends string> = Result<T, E>

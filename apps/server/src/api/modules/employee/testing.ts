import type { HrEmployee, NewHrEmployee, Tx } from "@avuny/db"
import type { ActivityLogOptions } from "../activity-log/index.js"
import type {
  EmployeeHeadcountAggregateRow,
  EmployeeJobHistoryValues,
  EmployeeListFilters,
  EmployeeOptionRow,
  EmployeeOptionsFilters,
  EmployeePatch,
  EmployeeReportFilter,
  EmployeeReportSummary,
  EmployeeRepository,
  EmployeeScopeFilter,
  EmployeeTurnoverAggregateRow,
} from "./employee.repository.js"
import {
  EMPLOYEE_CODE_PREFIX,
  formatEmployeeCode,
} from "./employee.repository.js"
import type {
  ActivityLog,
  ActivityLogEntry,
  EmployeeScope,
  ModuleGate,
  PartyPort,
  PermissionChecker,
  ScopeResolver,
} from "./employee.types.js"

export const EMPLOYEE_TEST_NOW = new Date("2026-01-01T00:00:00Z")

export function makeEmployeeRow(overrides: Partial<HrEmployee> = {}): HrEmployee {
  return {
    id: "employee-1",
    orgId: "org-1",
    code: "HR-EMP-000001",
    status: "DRAFT",
    firstNameEn: "Ada",
    lastNameEn: "Lovelace",
    firstNameAr: "أدا",
    lastNameAr: "لوفليس",
    // Synthetic test value (H9: test data is labeled TEST).
    nationalId: "TEST-NATIONAL-ID-0001",
    // Date columns are YYYY-MM-DD strings, never Date objects.
    birthDate: "1998-01-01",
    hireDate: "2026-01-01",
    terminationDate: null,
    departmentId: null,
    positionId: null,
    branchId: null,
    managerId: null,
    userId: null,
    partyId: null,
    createdAt: EMPLOYEE_TEST_NOW,
    updatedAt: EMPLOYEE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

const optionNameOf = (row: HrEmployee): string =>
  `${row.firstNameEn} ${row.lastNameEn}`.trim()

const scopeMatches = (
  row: HrEmployee,
  scope: EmployeeScopeFilter | undefined
): boolean => {
  if (!scope) return true
  if (row.id === scope.employeeId) return true
  return scope.kind === "direct-reports" && row.managerId === scope.employeeId
}

/**
 * In-memory EmployeeRepository for unit tests: org-scoped,
 * soft-delete aware; list/options filtering, ordering, code suffixes
 * and job history mirror the Drizzle repository.
 */
export function createFakeEmployeeRepository(
  initial: HrEmployee[] = []
): EmployeeRepository & {
  rows: Map<string, HrEmployee>
  jobHistory: EmployeeJobHistoryValues[]
} {
  const rows = new Map<string, HrEmployee>(initial.map((r) => [r.id, { ...r }]))
  const jobHistory: EmployeeJobHistoryValues[] = []
  let seq = initial.length + 1

  const alive = (orgId: string): HrEmployee[] =>
    [...rows.values()].filter((r) => r.orgId === orgId && r.deletedAt === null)

  /** HR reports (#476) scope/filter restriction over alive rows. */
  const reportRows = (
    orgId: string,
    filter: EmployeeReportFilter
  ): HrEmployee[] =>
    alive(orgId)
      .filter(
        (r) =>
          filter.employeeIds === null || filter.employeeIds.includes(r.id)
      )
      .filter((r) => !filter.departmentId || r.departmentId === filter.departmentId)
      .filter((r) => !filter.branchId || r.branchId === filter.branchId)

  const repo: EmployeeRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrEmployee, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrEmployee> {
      const row: HrEmployee = {
        id: `employee-${seq++}`,
        orgId,
        code: values.code,
        status: values.status ?? "DRAFT",
        firstNameEn: values.firstNameEn,
        lastNameEn: values.lastNameEn,
        firstNameAr: values.firstNameAr ?? null,
        lastNameAr: values.lastNameAr ?? null,
        nationalId: values.nationalId ?? null,
        birthDate: values.birthDate ?? null,
        hireDate: values.hireDate,
        terminationDate: values.terminationDate ?? null,
        departmentId: values.departmentId ?? null,
        positionId: values.positionId ?? null,
        branchId: values.branchId ?? null,
        managerId: values.managerId ?? null,
        userId: values.userId ?? null,
        partyId: values.partyId ?? null,
        createdAt: EMPLOYEE_TEST_NOW,
        updatedAt: EMPLOYEE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      rows.set(row.id, row)
      return { ...row }
    },

    async findById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrEmployee | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findByIds(
      orgId: string,
      ids: readonly string[],
      _tx?: Tx
    ): Promise<HrEmployee[]> {
      if (ids.length === 0) return []
      return alive(orgId)
        .filter((r) => ids.includes(r.id))
        .map((r) => ({ ...r }))
    },

    async findByUserId(
      orgId: string,
      userId: string,
      _tx?: Tx
    ): Promise<HrEmployee | null> {
      const row = alive(orgId).find((r) => r.userId === userId)
      return row ? { ...row } : null
    },

    async list(
      orgId: string,
      filters: EmployeeListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrEmployee[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = alive(orgId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter(
          (r) => !filters.departmentId || r.departmentId === filters.departmentId
        )
        .filter((r) => !filters.branchId || r.branchId === filters.branchId)
        .filter(
          (r) =>
            !q ||
            [
              r.firstNameEn,
              r.lastNameEn,
              r.firstNameAr,
              r.lastNameAr,
              r.code,
            ].some((v) => v?.toLowerCase().includes(q))
        )
        .filter((r) => scopeMatches(r, filters.scope))
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async listOptions(
      orgId: string,
      filters: EmployeeOptionsFilters,
      _tx?: Tx
    ): Promise<EmployeeOptionRow[]> {
      const q = filters.search?.toLowerCase()
      const sorted = alive(orgId)
        .filter(
          (r) =>
            !q ||
            [
              r.firstNameEn,
              r.lastNameEn,
              r.firstNameAr,
              r.lastNameAr,
              r.code,
            ].some((v) => v?.toLowerCase().includes(q))
        )
        .filter((r) => scopeMatches(r, filters.scope))
        .map((r) => ({
          id: r.id,
          name: optionNameOf(r),
          sortKey: optionNameOf(r).toLowerCase(),
        }))
        .sort(
          (a, b) =>
            a.sortKey.localeCompare(b.sortKey) || a.id.localeCompare(b.id)
        )
      const after = filters.after
      const windowed = after
        ? sorted.filter(
            (r) =>
              r.sortKey > after.name ||
              (r.sortKey === after.name && r.id > after.id)
          )
        : sorted
      return windowed.slice(0, filters.limit)
    },

    async update(
      orgId: string,
      id: string,
      patch: EmployeePatch,
      _tx?: Tx
    ): Promise<HrEmployee | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrEmployee = {
        ...row,
        ...patch,
        updatedAt: EMPLOYEE_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrEmployee | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrEmployee = {
        ...row,
        deletedAt: EMPLOYEE_TEST_NOW,
        updatedAt: EMPLOYEE_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async nextCodeSuffix(orgId: string, _tx?: Tx): Promise<number> {
      let max = 0
      for (const row of rows.values()) {
        if (row.orgId !== orgId) continue
        if (!row.code.startsWith(EMPLOYEE_CODE_PREFIX)) continue
        const match = row.code.match(/(\d+)$/)
        if (match) max = Math.max(max, Number.parseInt(match[1] ?? "0", 10))
      }
      return max + 1
    },

    async countDrafts(orgId: string, _tx?: Tx): Promise<number> {
      return alive(orgId).filter((r) => r.status === "DRAFT").length
    },

    async insertJobHistory(
      _orgId: string,
      values: EmployeeJobHistoryValues,
      _tx?: Tx
    ): Promise<void> {
      jobHistory.push({ ...values })
    },

    async countJobHistory(
      _orgId: string,
      employeeId: string,
      _tx?: Tx
    ): Promise<number> {
      return jobHistory.filter((h) => h.employeeId === employeeId).length
    },

    /* ------------------------------------------------- HR reports (#476) */

    async findDirectReportIds(
      orgId: string,
      managerEmployeeId: string,
      _tx?: Tx
    ): Promise<string[]> {
      return alive(orgId)
        .filter((r) => r.managerId === managerEmployeeId)
        .map((r) => r.id)
    },

    async findDirectReportUserIds(
      orgId: string,
      managerEmployeeId: string,
      _tx?: Tx
    ): Promise<string[]> {
      return alive(orgId)
        .filter((r) => r.managerId === managerEmployeeId)
        .flatMap((r) => (r.userId === null ? [] : [r.userId]))
    },

    async aggregateHeadcountForReport(
      orgId: string,
      filter: EmployeeReportFilter,
      _tx?: Tx
    ): Promise<EmployeeHeadcountAggregateRow[]> {
      const counted = ["ACTIVE", "ON_LEAVE", "SUSPENDED"]
      const groups = new Map<string, EmployeeHeadcountAggregateRow>()
      for (const row of reportRows(orgId, filter)) {
        if (!counted.includes(row.status)) continue
        const key = `${row.departmentId ?? ""}:${row.branchId ?? ""}:${row.status}`
        const group = groups.get(key)
        if (group) group.count += 1
        else
          groups.set(key, {
            departmentId: row.departmentId,
            branchId: row.branchId,
            status: row.status as EmployeeHeadcountAggregateRow["status"],
            count: 1,
          })
      }
      return [...groups.values()]
    },

    async countMovementForReport(
      orgId: string,
      filter: EmployeeReportFilter & { from: string; to: string },
      _tx?: Tx
    ): Promise<{ hires: number; terminations: number }> {
      // DRAFT never counts as movement (D-REP-8), mirroring the
      // Drizzle method: a draft's hire date is not a hire yet.
      const rows = reportRows(orgId, filter).filter(
        (r) => r.status !== "DRAFT"
      )
      const inPeriod = (date: string | null) =>
        date !== null && date >= filter.from && date <= filter.to
      return {
        hires: rows.filter((r) => inPeriod(r.hireDate)).length,
        terminations: rows.filter((r) => inPeriod(r.terminationDate)).length,
      }
    },

    async aggregateTurnoverForReport(
      orgId: string,
      filter: EmployeeReportFilter & { from: string; to: string },
      _tx?: Tx
    ): Promise<EmployeeTurnoverAggregateRow[]> {
      const opening = new Date(`${filter.from}T00:00:00Z`)
      opening.setUTCDate(opening.getUTCDate() - 1)
      const openingDate = opening.toISOString().slice(0, 10)
      const countedAt = (row: HrEmployee, date: string) =>
        row.status !== "DRAFT" &&
        // hireDate is notNull on the row; the SQL guard for a null
        // hire date has no fake counterpart.
        row.hireDate <= date &&
        (row.terminationDate === null || row.terminationDate > date)
      const groups = new Map<string, EmployeeTurnoverAggregateRow>()
      for (const row of reportRows(orgId, filter)) {
        const key = row.departmentId ?? ""
        let group = groups.get(key)
        if (!group) {
          group = {
            departmentId: row.departmentId,
            terminations: 0,
            openingHeadcount: 0,
            closingHeadcount: 0,
          }
          groups.set(key, group)
        }
        if (
          row.terminationDate !== null &&
          row.terminationDate >= filter.from &&
          row.terminationDate <= filter.to
        )
          group.terminations += 1
        if (countedAt(row, openingDate)) group.openingHeadcount += 1
        if (countedAt(row, filter.to)) group.closingHeadcount += 1
      }
      return [...groups.values()]
    },

    async listEmployeesForReport(
      orgId: string,
      filter: EmployeeReportFilter & { statuses: readonly string[] },
      _tx?: Tx
    ): Promise<EmployeeReportSummary[]> {
      if (filter.statuses.length === 0) return []
      return reportRows(orgId, filter)
        .filter((r) => filter.statuses.includes(r.status))
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((r) => ({
          id: r.id,
          name: optionNameOf(r),
          status: r.status,
          departmentId: r.departmentId,
          branchId: r.branchId,
          managerId: r.managerId,
        }))
    },
  }

  return { ...repo, rows, jobHistory }
}

// Re-exported so unit tests can assert on the generated code format.
export { formatEmployeeCode }

export class FakeActivityLog implements ActivityLog {
  entries: ActivityLogEntry[] = []
  /** Every successful call with its options, for `required`-mode assertions. */
  readonly calls: { entry: ActivityLogEntry; opts?: ActivityLogOptions }[] = []
  /**
   * Set to make the next `required` call throw once, recording nothing
   * (sensitive-read audit failure, D-SEC-3). Best-effort state-change
   * entries never throw, mirroring the production port, whose
   * best-effort mode swallows write failures.
   */
  failNext = false
  async log(entry: ActivityLogEntry, opts?: ActivityLogOptions): Promise<void> {
    if (this.failNext && opts?.required) {
      this.failNext = false
      throw new Error("FakeActivityLog: failNext")
    }
    this.entries.push(entry)
    this.calls.push({ entry, opts })
  }
}

/**
 * Per-key permission fake (lead's is allow-all-or-nothing; employee
 * needs per-key control because `get` checks `read_sensitive:employee`
 * independently of `read:employee`). With no denied keys, every check
 * passes. `deny("read_sensitive:employee")` models an actor without
 * the sensitive grant.
 */
export class FakePermissionChecker implements PermissionChecker {
  private _denied = new Set<string>()
  checks: { key: string; orgId?: string; resourceId?: string }[] = []
  deny(key: string) {
    this._denied.add(key)
  }
  allow(key: string) {
    this._denied.delete(key)
  }
  setAllow(allow: boolean) {
    if (allow) this._denied.clear()
    else this._denied.add("*")
  }
  async check(
    _subject: { userId: string },
    key: Parameters<PermissionChecker["check"]>[1],
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean> {
    this.checks.push({ key, orgId: ctx?.orgId, resourceId: ctx?.resourceId })
    if (this._denied.has("*")) return false
    return !this._denied.has(key)
  }
}

export class FakeModuleGate implements ModuleGate {
  private _states: Record<string, string>
  constructor(states: Record<string, string> = { hr_core: "enabled" }) {
    this._states = states
  }
  setState(module: string, state: string) {
    this._states[module] = state
  }
  async getModuleStates(
    _orgId: string
  ): Promise<Partial<Record<string, "enabled">>> {
    return this._states as Partial<Record<string, "enabled">>
  }
}

export class FakePartyPort implements PartyPort {
  assertCalls: { orgId: string; partyId: string }[] = []
  assertResult:
    | { ok: true }
    | {
        ok: false
        reason: "party_not_found" | "party_not_vendor" | "party_inactive"
      } = { ok: true }

  async assertActiveVendor(orgId: string, partyId: string) {
    this.assertCalls.push({ orgId, partyId })
    return this.assertResult
  }
}

/**
 * Fake scope resolver (D-EMP-8). Defaults to "all" with no linked
 * employee row; tests set a scope + employeeId to exercise
 * "own" / "direct-reports".
 */
export class FakeScopeResolver implements ScopeResolver {
  private _scope: EmployeeScope = "all"
  private _employeeId: string | null = null
  setScope(scope: EmployeeScope, employeeId: string | null = null) {
    this._scope = scope
    this._employeeId = employeeId
  }
  async resolve(
    _actorId: string,
    _orgId: string
  ): Promise<{ scope: EmployeeScope; employeeId: string | null }> {
    return { scope: this._scope, employeeId: this._employeeId }
  }
}

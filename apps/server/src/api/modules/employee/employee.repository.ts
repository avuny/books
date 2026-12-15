import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  hrEmployeeJobHistory,
  hrEmployees,
  type DB,
  type HrEmployee,
  type NewHrEmployee,
  type Tx,
} from "@avuny/db"
import type { EmployeeStatus } from "@avuny/contracts/employee"

// ── filter types ───────────────────────────────────────────────────────────

export type EmployeeScopeFilter = {
  kind: "own" | "direct-reports"
  /** The actor's own employee row id in this organization. */
  employeeId: string
}

export type EmployeeListFilters = {
  status?: EmployeeStatus
  departmentId?: string
  branchId?: string
  search?: string
  page: number
  pageSize: number
  /** D-EMP-8 scope narrowing; absent means "all". */
  scope?: EmployeeScopeFilter
}

export type EmployeeOptionsFilters = {
  search?: string
  after: { name: string; id: string } | null
  limit: number
  /** D-EMP-8 scope narrowing; absent means "all". */
  scope?: EmployeeScopeFilter
}

export type EmployeeOptionRow = { id: string; name: string; sortKey: string }

/** Fields the service may write through `update`. */
export type EmployeePatch = Partial<
  Pick<
    NewHrEmployee,
    | "firstNameEn"
    | "lastNameEn"
    | "firstNameAr"
    | "lastNameAr"
    | "nationalId"
    | "birthDate"
    | "hireDate"
    | "terminationDate"
    | "departmentId"
    | "positionId"
    | "branchId"
    | "managerId"
    | "userId"
    | "partyId"
    | "status"
  >
>

/**
 * One append-only job-history row (SPEC §4 R6). The field names are the
 * service-level ones the tests assert on (`field`, `previousValue`,
 * `newValue`); `insertJobHistory` maps them to the hr_employee_job_history
 * columns (`changed_field`, `old_value`, `new_value`). `effectiveDate` is
 * a YYYY-MM-DD string: the column is a Drizzle `date()`, not a timestamp.
 * The terminate reason is recorded here (`reason`), never on hr_employees.
 */
export type EmployeeJobHistoryValues = {
  employeeId: string
  /** Tracked field that changed: "status" | "departmentId" | "positionId" | "managerId". */
  field: string
  previousValue: string | null
  newValue: string | null
  effectiveDate: string
  reason: string | null
}


/**
 * HR reports (#476, D-REP-6/8/9) read aggregates. Reports reads
 * through these owning-repository methods via its employee port; it
 * never queries hr_employees itself and never calls the
 * permission-checked employee service for aggregation.
 * `employeeIds: null` is the whole organization; an array (possibly
 * empty) is the reports scope restriction (own / direct-reports).
 * Only slim, non-sensitive columns are selected (H7).
 */
export type EmployeeReportFilter = {
  employeeIds: readonly string[] | null
  departmentId: string | null
  branchId: string | null
}

export type EmployeeReportSummary = {
  id: string
  name: string
  status: string
  departmentId: string | null
  branchId: string | null
  managerId: string | null
}

export type EmployeeHeadcountAggregateRow = {
  departmentId: string | null
  branchId: string | null
  status: "ACTIVE" | "ON_LEAVE" | "SUSPENDED"
  count: number
}

export type EmployeeTurnoverAggregateRow = {
  departmentId: string | null
  terminations: number
  openingHeadcount: number
  closingHeadcount: number
}

// ── helpers ────────────────────────────────────────────────────────────────

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`)

/** Employee code format (SPEC §3 R1): HR-EMP-000001, per organization. */
export const EMPLOYEE_CODE_PREFIX = "HR-EMP-"

export function formatEmployeeCode(suffix: number): string {
  return `${EMPLOYEE_CODE_PREFIX}${String(suffix).padStart(6, "0")}`
}

/** Options display name: "First Last". */
const optionName = sql<string>`${hrEmployees.firstNameEn} || ' ' || ${hrEmployees.lastNameEn}`

function searchCondition(search: string | undefined): SQL | undefined {
  if (!search) return undefined
  const pattern = `%${escapeLike(search)}%`
  return or(
    ilike(hrEmployees.firstNameEn, pattern),
    ilike(hrEmployees.lastNameEn, pattern),
    ilike(hrEmployees.firstNameAr, pattern),
    ilike(hrEmployees.lastNameAr, pattern),
    ilike(hrEmployees.code, pattern)
  )
}

/**
 * D-EMP-8 scope predicate. "own" sees only the actor's own row;
 * "direct-reports" sees the actor's own row plus the employees whose
 * `manager_id` is the actor's row. Absent filter means "all".
 */
function scopeCondition(scope: EmployeeScopeFilter | undefined): SQL | undefined {
  if (!scope) return undefined
  if (scope.kind === "own") return eq(hrEmployees.id, scope.employeeId)
  return or(
    eq(hrEmployees.id, scope.employeeId),
    eq(hrEmployees.managerId, scope.employeeId)
  )
}

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const alive = (orgId: string) =>
  and(eq(hrEmployees.orgId, orgId), isNull(hrEmployees.deletedAt))

// ── factory ────────────────────────────────────────────────────────────────

export function createEmployeeRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  return {
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrEmployee, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrEmployee> {
      const [row] = await exec(tx)
        .insert(hrEmployees)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Employee insert returned no row")
      return row
    },

    async findById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrEmployee | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrEmployees)
        .where(and(alive(orgId), eq(hrEmployees.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    /**
     * SPEC §4 R4 — one organization member links to at most one employee
     * per organization. Returns the employee linked to this member, if any.
     */
    /**
     * Batch read for display-name resolution (onboarding DTOs): one
     * query for a page of rows, no N+1. Alive rows only, same as
     * findById; an empty input returns an empty array.
     */
    async findByIds(
      orgId: string,
      ids: readonly string[],
      tx?: Tx
    ): Promise<HrEmployee[]> {
      if (ids.length === 0) return []
      return exec(tx)
        .select()
        .from(hrEmployees)
        .where(and(alive(orgId), inArray(hrEmployees.id, [...ids])))
    },

    async findByUserId(
      orgId: string,
      userId: string,
      tx?: Tx
    ): Promise<HrEmployee | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrEmployees)
        .where(and(alive(orgId), eq(hrEmployees.userId, userId)))
        .limit(1)
      return row ?? null
    },

    async list(
      orgId: string,
      filters: EmployeeListFilters,
      tx?: Tx
    ): Promise<{ rows: HrEmployee[]; total: number }> {
      const search = searchCondition(filters.search)
      const where = and(
        alive(orgId),
        filters.status ? eq(hrEmployees.status, filters.status) : undefined,
        filters.departmentId
          ? eq(hrEmployees.departmentId, filters.departmentId)
          : undefined,
        filters.branchId
          ? eq(hrEmployees.branchId, filters.branchId)
          : undefined,
        search,
        scopeCondition(filters.scope)
      )

      const rows = await exec(tx)
        .select()
        .from(hrEmployees)
        .where(where)
        .orderBy(desc(hrEmployees.createdAt), desc(hrEmployees.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)

      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrEmployees)
        .where(where)

      return { rows, total: counted?.total ?? 0 }
    },

    async listOptions(
      orgId: string,
      filters: EmployeeOptionsFilters,
      tx?: Tx
    ): Promise<EmployeeOptionRow[]> {
      const sortKey = sql<string>`lower(${optionName})`
      const search = searchCondition(filters.search)
      const afterCursor = filters.after
        ? sql`(${sortKey}, ${hrEmployees.id}) > (${filters.after.name}::text, ${filters.after.id}::uuid)`
        : undefined

      return exec(tx)
        .select({ id: hrEmployees.id, name: optionName, sortKey })
        .from(hrEmployees)
        .where(and(alive(orgId), search, afterCursor, scopeCondition(filters.scope)))
        .orderBy(asc(sortKey), asc(hrEmployees.id))
        .limit(filters.limit)
    },

    async update(
      orgId: string,
      id: string,
      patch: EmployeePatch,
      tx?: Tx
    ): Promise<HrEmployee | null> {
      const [row] = await exec(tx)
        .update(hrEmployees)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(alive(orgId), eq(hrEmployees.id, id)))
        .returning()
      return row ?? null
    },

    /**
     * Soft-delete: sets `deleted_at`, never removes the row. Returns null
     * when the row is missing or already soft-deleted.
     */
    async softDelete(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrEmployee | null> {
      const [row] = await exec(tx)
        .update(hrEmployees)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(alive(orgId), eq(hrEmployees.id, id)))
        .returning()
      return row ?? null
    },

    /**
     * SPEC §3 R1 — the next free code suffix for this organization: the
     * highest existing `HR-EMP-######` suffix + 1, read inside the write
     * transaction with a row lock on the max row so two concurrent
     * creates in the same transaction serialize on it. Codes are never
     * reused: soft-deleted rows keep their code, so the max only grows.
     * (Caveat: the Neon HTTP driver has no real transactions — see
     * MANIFEST — so the unique index on (org_id, code) is the final
     * guard against a duplicate code.)
     */
    async nextCodeSuffix(orgId: string, tx?: Tx): Promise<number> {
      const [row] = await exec(tx)
        .select({ code: hrEmployees.code })
        .from(hrEmployees)
        .where(
          and(
            eq(hrEmployees.orgId, orgId),
            ilike(hrEmployees.code, `${EMPLOYEE_CODE_PREFIX}%`)
          )
        )
        .orderBy(desc(hrEmployees.code))
        .limit(1)
        .for("update")
      const match = row?.code.match(/(\d+)$/)
      return match ? Number.parseInt(match[1] ?? "0", 10) + 1 : 1
    },

    /** Number of DRAFT (unresolved) employees — a canDisable blocker. */
    async countDrafts(orgId: string, tx?: Tx): Promise<number> {
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrEmployees)
        .where(and(alive(orgId), eq(hrEmployees.status, "DRAFT")))
      return counted?.total ?? 0
    },

    /**
     * SPEC §4 R6 — append-only job history. One row per tracked change,
     * written in the same transaction as the change. There is
     * deliberately no update or delete for this table.
     */
    async insertJobHistory(
      orgId: string,
      values: EmployeeJobHistoryValues,
      tx?: Tx
    ): Promise<void> {
      // Map the service-level field names to the table columns:
      // field -> changed_field, previousValue -> old_value,
      // newValue -> new_value. effectiveDate is a YYYY-MM-DD string
      // (the column is a date(), not a timestamp).
      await exec(tx).insert(hrEmployeeJobHistory).values({
        orgId,
        employeeId: values.employeeId,
        changedField: values.field,
        oldValue: values.previousValue,
        newValue: values.newValue,
        effectiveDate: values.effectiveDate,
        reason: values.reason,
      })
    },

    /** Job-history rows for one employee — the delete guard reads this. */
    async countJobHistory(
      orgId: string,
      employeeId: string,
      tx?: Tx
    ): Promise<number> {
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrEmployeeJobHistory)
        .where(
          and(
            eq(hrEmployeeJobHistory.orgId, orgId),
            eq(hrEmployeeJobHistory.employeeId, employeeId)
          )
        )
      return counted?.total ?? 0
    },
    /* ------------------------------------------------- HR reports (#476) */

    /** Direct reports of one employee (manager_id, one level). */
    async findDirectReportIds(
      orgId: string,
      managerEmployeeId: string,
      tx?: Tx
    ): Promise<string[]> {
      const rows = await exec(tx)
        .select({ id: hrEmployees.id })
        .from(hrEmployees)
        .where(
          and(alive(orgId), eq(hrEmployees.managerId, managerEmployeeId))
        )
      return rows.map((r) => r.id)
    },

    /**
     * User ids of one employee's direct reports (manager_id, one
     * level), for the shared HR scope resolver's `created_by` set
     * (D-SEC-7, #464). Selects only `userId` — never full rows, which
     * carry sensitive fields a scope check must not read — and
     * excludes reports with no linked user.
     */
    async findDirectReportUserIds(
      orgId: string,
      managerEmployeeId: string,
      tx?: Tx
    ): Promise<string[]> {
      const rows = await exec(tx)
        .select({ userId: hrEmployees.userId })
        .from(hrEmployees)
        .where(
          and(
            alive(orgId),
            eq(hrEmployees.managerId, managerEmployeeId),
            isNotNull(hrEmployees.userId)
          )
        )
      return rows.flatMap((r) => (r.userId === null ? [] : [r.userId]))
    },

    /**
     * Live counted headcount (ACTIVE / ON_LEAVE / SUSPENDED,
     * D-REP-8) grouped by department, HR branch and status.
     */
    async aggregateHeadcountForReport(
      orgId: string,
      filter: EmployeeReportFilter,
      tx?: Tx
    ): Promise<EmployeeHeadcountAggregateRow[]> {
      if (filter.employeeIds !== null && filter.employeeIds.length === 0) {
        return []
      }
      const rows = await exec(tx)
        .select({
          departmentId: hrEmployees.departmentId,
          branchId: hrEmployees.branchId,
          status: hrEmployees.status,
          count: sql<number>`count(*)::int`,
        })
        .from(hrEmployees)
        .where(
          and(
            alive(orgId),
            inArray(hrEmployees.status, ["ACTIVE", "ON_LEAVE", "SUSPENDED"]),
            filter.employeeIds !== null
              ? inArray(hrEmployees.id, [...filter.employeeIds])
              : undefined,
            filter.departmentId
              ? eq(hrEmployees.departmentId, filter.departmentId)
              : undefined,
            filter.branchId
              ? eq(hrEmployees.branchId, filter.branchId)
              : undefined
          )
        )
        .groupBy(
          hrEmployees.departmentId,
          hrEmployees.branchId,
          hrEmployees.status
        )
      return rows.map((row) => ({
        departmentId: row.departmentId,
        branchId: row.branchId,
        status: row.status as EmployeeHeadcountAggregateRow["status"],
        count: row.count,
      }))
    },

    /**
     * Hires and terminations by hire/termination date in a period
     * (D-REP-8). DRAFT employees never count: a draft's hire date
     * is not a hire yet (the counted set excludes DRAFT), while an
     * employee hired and terminated inside the period counts in
     * both legs.
     */
    async countMovementForReport(
      orgId: string,
      filter: EmployeeReportFilter & { from: string; to: string },
      tx?: Tx
    ): Promise<{ hires: number; terminations: number }> {
      if (filter.employeeIds !== null && filter.employeeIds.length === 0) {
        return { hires: 0, terminations: 0 }
      }
      const scoped = and(
        alive(orgId),
        ne(hrEmployees.status, "DRAFT"),
        filter.employeeIds !== null
          ? inArray(hrEmployees.id, [...filter.employeeIds])
          : undefined,
        filter.departmentId
          ? eq(hrEmployees.departmentId, filter.departmentId)
          : undefined,
        filter.branchId ? eq(hrEmployees.branchId, filter.branchId) : undefined
      )
      const [row] = await exec(tx)
        .select({
          hires: sql<number>`count(*) filter (where ${hrEmployees.hireDate} >= ${filter.from} and ${hrEmployees.hireDate} <= ${filter.to})::int`,
          terminations: sql<number>`count(*) filter (where ${hrEmployees.terminationDate} >= ${filter.from} and ${hrEmployees.terminationDate} <= ${filter.to})::int`,
        })
        .from(hrEmployees)
        .where(scoped)
      return {
        hires: row?.hires ?? 0,
        terminations: row?.terminations ?? 0,
      }
    },

    /**
     * Turnover inputs by department (D-REP-9): terminations inside
     * the period, counted headcount the day before `from` (opening)
     * and on `to` (closing). Counted on a date means: not DRAFT,
     * hired on or before it (a null hire date counts as hired), and
     * not terminated on or before it. Department is the current
     * department; history is not reconstructed.
     */
    async aggregateTurnoverForReport(
      orgId: string,
      filter: EmployeeReportFilter & { from: string; to: string },
      tx?: Tx
    ): Promise<EmployeeTurnoverAggregateRow[]> {
      if (filter.employeeIds !== null && filter.employeeIds.length === 0) {
        return []
      }
      const opening = new Date(`${filter.from}T00:00:00Z`)
      opening.setUTCDate(opening.getUTCDate() - 1)
      const openingDate = opening.toISOString().slice(0, 10)
      const countedAt = (date: string) =>
        sql`(${hrEmployees.status} <> 'DRAFT' and (${hrEmployees.hireDate} is null or ${hrEmployees.hireDate} <= ${date}) and (${hrEmployees.terminationDate} is null or ${hrEmployees.terminationDate} > ${date}))`
      return exec(tx)
        .select({
          departmentId: hrEmployees.departmentId,
          terminations: sql<number>`count(*) filter (where ${hrEmployees.terminationDate} >= ${filter.from} and ${hrEmployees.terminationDate} <= ${filter.to})::int`,
          openingHeadcount: sql<number>`count(*) filter (where ${countedAt(openingDate)})::int`,
          closingHeadcount: sql<number>`count(*) filter (where ${countedAt(filter.to)})::int`,
        })
        .from(hrEmployees)
        .where(
          and(
            alive(orgId),
            filter.employeeIds !== null
              ? inArray(hrEmployees.id, [...filter.employeeIds])
              : undefined,
            filter.departmentId
              ? eq(hrEmployees.departmentId, filter.departmentId)
              : undefined,
            filter.branchId
              ? eq(hrEmployees.branchId, filter.branchId)
              : undefined
          )
        )
        .groupBy(hrEmployees.departmentId)
    },

    /**
     * Slim employee summaries for the given statuses (snapshot
     * capture, certificates). No sensitive columns are selected.
     */
    async listEmployeesForReport(
      orgId: string,
      filter: EmployeeReportFilter & { statuses: readonly string[] },
      tx?: Tx
    ): Promise<EmployeeReportSummary[]> {
      if (
        filter.statuses.length === 0 ||
        (filter.employeeIds !== null && filter.employeeIds.length === 0)
      ) {
        return []
      }
      return exec(tx)
        .select({
          id: hrEmployees.id,
          name: optionName,
          status: hrEmployees.status,
          departmentId: hrEmployees.departmentId,
          branchId: hrEmployees.branchId,
          managerId: hrEmployees.managerId,
        })
        .from(hrEmployees)
        .where(
          and(
            alive(orgId),
            inArray(hrEmployees.status, [...filter.statuses]),
            filter.employeeIds !== null
              ? inArray(hrEmployees.id, [...filter.employeeIds])
              : undefined,
            filter.departmentId
              ? eq(hrEmployees.departmentId, filter.departmentId)
              : undefined,
            filter.branchId
              ? eq(hrEmployees.branchId, filter.branchId)
              : undefined
          )
        )
        .orderBy(asc(hrEmployees.id))
    },

  }
}

export type EmployeeRepository = ReturnType<typeof createEmployeeRepository>

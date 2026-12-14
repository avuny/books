import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  hrAttendanceRecords,
  hrEmployees,
  hrHolidayCalendars,
  hrHolidays,
  hrLeaveLedger,
  hrLeavePolicies,
  hrLeaveRequests,
  hrLeaveTypes,
  hrShiftAssignments,
  hrShifts,
  organizations,
  type DB,
  type HrEmployee,
  type HrLeaveLedger,
  type HrLeavePolicy,
  type HrLeaveRequest,
  type HrLeaveType,
  type HrShift,
  type HrShiftAssignment,
  type NewHrLeaveLedger,
  type NewHrLeavePolicy,
  type NewHrLeaveRequest,
  type NewHrLeaveType,
  type Tx,
} from "@avuny/db"
import type {
  LeaveLedgerEntryType,
  LeaveRequestStatus,
  LeaveTypeStatus,
} from "@avuny/contracts/leave"
import { computeBalance } from "./leave.rules.js"

// ── filter types ───────────────────────────────────────────────────────────

export type LeaveTypeListFilters = {
  status?: LeaveTypeStatus
  search?: string
  page: number
  pageSize: number
}

export type LeavePolicyListFilters = {
  leaveTypeId?: string
  gradeId?: string
  branchId?: string
  effectiveOn?: string
  page: number
  pageSize: number
}

export type LeaveRequestListFilters = {
  employeeId?: string
  /** Scope narrowing: only these employee ids (absent means "all"). */
  employeeIds?: string[]
  leaveTypeId?: string
  status?: LeaveRequestStatus
  startDateFrom?: string
  startDateTo?: string
  page: number
  pageSize: number
}

export type LeaveLedgerListFilters = {
  employeeId?: string
  /** Scope narrowing: only these employee ids (absent means "all"). */
  employeeIds?: string[]
  leaveTypeId?: string
  entryType?: LeaveLedgerEntryType
  effectiveFrom?: string
  effectiveTo?: string
  page: number
  pageSize: number
}

/** Ledger sums per entry type (R1): signed integer half-day units. */
export type LeaveLedgerHalfUnitSums = {
  accrualHalfUnits: number
  usageHalfUnits: number
  adjustmentHalfUnits: number
  expiryHalfUnits: number
  carryOverHalfUnits: number
}

/** Fields the service may write through `update`. */
export type LeaveTypePatch = Partial<
  Pick<
    NewHrLeaveType,
    | "code"
    | "nameEn"
    | "nameAr"
    | "paid"
    | "requiresAttachment"
    | "maxConsecutiveDays"
    | "accrualRuleRef"
    | "carryOverRule"
    | "restriction"
    | "status"
  >
>

export type LeavePolicyPatch = Partial<
  Pick<
    NewHrLeavePolicy,
    | "gradeId"
    | "branchId"
    | "contractType"
    | "entitlementDays"
    | "effectiveFrom"
    | "effectiveTo"
  >
>

export type LeaveRequestPatch = Partial<
  Pick<
    NewHrLeaveRequest,
    | "leaveTypeId"
    | "startDate"
    | "endDate"
    | "halfDayStart"
    | "halfDayEnd"
    | "daysComputed"
    | "status"
    | "approverChain"
    | "decidedBy"
    | "decidedAt"
    | "decisionNote"
    | "reason"
  >
>


/**
 * HR reports (#476, D-REP-10/11) read aggregates. Reports reads
 * through these owning-repository methods via its leave port; it
 * never queries leave tables itself. `employeeIds: null` is the
 * whole organization; an array (possibly empty) is the reports
 * scope restriction.
 */
export type LeaveReportFilter = {
  employeeIds: readonly string[] | null
  departmentId: string | null
  branchId: string | null
}

export type LeaveReportBalance = {
  employeeId: string
  departmentId: string | null
  leaveTypeId: string
  leaveTypeNameEn: string | null
  leaveTypeNameAr: string | null
  balanceHalfUnits: number
}

// ── helpers ────────────────────────────────────────────────────────────────

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`)

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveType = (orgId: string) =>
  and(eq(hrLeaveTypes.orgId, orgId), isNull(hrLeaveTypes.deletedAt))
const alivePolicy = (orgId: string) =>
  and(eq(hrLeavePolicies.orgId, orgId), isNull(hrLeavePolicies.deletedAt))
const aliveRequest = (orgId: string) =>
  and(eq(hrLeaveRequests.orgId, orgId), isNull(hrLeaveRequests.deletedAt))
const aliveLedger = (orgId: string) => eq(hrLeaveLedger.orgId, orgId)
const aliveEmployee = (orgId: string) =>
  and(eq(hrEmployees.orgId, orgId), isNull(hrEmployees.deletedAt))
const aliveRecord = (orgId: string) =>
  and(
    eq(hrAttendanceRecords.orgId, orgId),
    isNull(hrAttendanceRecords.deletedAt)
  )

async function countRows(
  exec: DB | Tx,
  table:
    | typeof hrLeaveTypes
    | typeof hrLeavePolicies
    | typeof hrLeaveRequests
    | typeof hrLeaveLedger,
  where: SQL | undefined
): Promise<number> {
  const [counted] = await exec
    .select({ total: sql<number>`count(*)::int` })
    .from(table)
    .where(where)
  return counted?.total ?? 0
}

// ── factory ────────────────────────────────────────────────────────────────

export function createLeaveRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  return {
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    /* ------------------------------------------------------------ org */

    /** The organization time zone decides the business dates (H3). */
    async getOrgTimezone(orgId: string, tx?: Tx): Promise<string | null> {
      const [row] = await exec(tx)
        .select({ timezone: organizations.timezone })
        .from(organizations)
        .where(eq(organizations.id, orgId))
        .limit(1)
      return row?.timezone ?? null
    },

    /* ------------------------------------------------------------ employee (read-only) */

    /**
     * One employee row, for existence checks, the scope manager chain
     * and the approval chain (R4). The leave service never writes
     * employee rows: it only reads them (org-structure precedent).
     * NOTE: the employee service owns the ON_LEAVE status — leave does
     * not set it in v1 (see the report's open questions).
     */
    async findEmployeeById(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrEmployee | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrEmployees)
        .where(and(aliveEmployee(orgId), eq(hrEmployees.id, id)))
        .limit(1)
      return row ?? null
    },

    /** Direct reports of one employee (manager_id = the employee). */
    async findDirectReportIds(
      orgId: string,
      managerEmployeeId: string,
      tx?: Tx
    ): Promise<string[]> {
      const rows = await exec(tx)
        .select({ id: hrEmployees.id })
        .from(hrEmployees)
        .where(
          and(
            aliveEmployee(orgId),
            eq(hrEmployees.managerId, managerEmployeeId)
          )
        )
      return rows.map((r) => r.id)
    },

    /** ACTIVE employee ids, bounded (R6 accrual batch, H10). */
    async listActiveEmployeeIds(
      orgId: string,
      opts: { employeeIds?: string[]; limit: number },
      tx?: Tx
    ): Promise<string[]> {
      const rows = await exec(tx)
        .select({ id: hrEmployees.id })
        .from(hrEmployees)
        .where(
          and(
            aliveEmployee(orgId),
            eq(hrEmployees.status, "ACTIVE"),
            opts.employeeIds
              ? inArray(hrEmployees.id, opts.employeeIds)
              : undefined
          )
        )
        .orderBy(asc(hrEmployees.createdAt), asc(hrEmployees.id))
        .limit(opts.limit)
      return rows.map((r) => r.id)
    },

    /* ------------------------------------------------------------ attendance (read-only) */

    /**
     * R2 input — the shift in force for an employee on a work date:
     * the latest effective_from at or before the date whose range
     * covers it. Read-only: leave never writes shift rows.
     */
    async findAssignmentInForce(
      orgId: string,
      employeeId: string,
      workDate: string,
      tx?: Tx
    ): Promise<HrShiftAssignment | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrShiftAssignments)
        .where(
          and(
            eq(hrShiftAssignments.orgId, orgId),
            isNull(hrShiftAssignments.deletedAt),
            eq(hrShiftAssignments.employeeId, employeeId),
            lte(hrShiftAssignments.effectiveFrom, workDate),
            or(
              isNull(hrShiftAssignments.effectiveTo),
              gte(hrShiftAssignments.effectiveTo, workDate)
            )
          )
        )
        .orderBy(desc(hrShiftAssignments.effectiveFrom))
        .limit(1)
      return row ?? null
    },

    /** R2 input — one shift row, for its weekly-off days. Read-only. */
    async findShiftById(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrShift | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrShifts)
        .where(
          and(
            eq(hrShifts.orgId, orgId),
            isNull(hrShifts.deletedAt),
            eq(hrShifts.id, id)
          )
        )
        .limit(1)
      return row ?? null
    },

    /**
     * R2 / R6 input: holidays on one date in ACTIVE calendars of this
     * org. The service resolves the day type from these rows.
     * Read-only: leave never writes holiday rows.
     */
    async findHolidaysOnDate(
      orgId: string,
      date: string,
      tx?: Tx
    ): Promise<Array<{ date: string; paid: boolean }>> {
      return exec(tx)
        .select({ date: hrHolidays.date, paid: hrHolidays.paid })
        .from(hrHolidays)
        .innerJoin(
          hrHolidayCalendars,
          eq(hrHolidays.calendarId, hrHolidayCalendars.id)
        )
        .where(
          and(
            eq(hrHolidays.orgId, orgId),
            isNull(hrHolidays.deletedAt),
            eq(hrHolidays.date, date),
            eq(hrHolidayCalendars.status, "ACTIVE"),
            isNull(hrHolidayCalendars.deletedAt)
          )
        )
    },

    /**
     * R2 — holidays in a date range in ACTIVE calendars of this org,
     * so a whole request range resolves in one query instead of one
     * per day. Read-only: leave never writes holiday rows.
     */
    async findHolidaysInRange(
      orgId: string,
      fromDate: string,
      toDate: string,
      tx?: Tx
    ): Promise<Array<{ date: string; paid: boolean }>> {
      return exec(tx)
        .select({ date: hrHolidays.date, paid: hrHolidays.paid })
        .from(hrHolidays)
        .innerJoin(
          hrHolidayCalendars,
          eq(hrHolidays.calendarId, hrHolidayCalendars.id)
        )
        .where(
          and(
            eq(hrHolidays.orgId, orgId),
            isNull(hrHolidays.deletedAt),
            gte(hrHolidays.date, fromDate),
            lte(hrHolidays.date, toDate),
            eq(hrHolidayCalendars.status, "ACTIVE"),
            isNull(hrHolidayCalendars.deletedAt)
          )
        )
        .orderBy(asc(hrHolidays.date))
    },

    /**
     * R5 — attendance records for an employee in a date range, so an
     * approval can name the dates it excuses WITHOUT editing any
     * attendance row. Read-only: leave never writes attendance rows.
     */
    async findAttendanceRecordsInRange(
      orgId: string,
      employeeId: string,
      fromDate: string,
      toDate: string,
      tx?: Tx
    ): Promise<
      Array<{ id: string; workDate: string; status: string }>
    > {
      return exec(tx)
        .select({
          id: hrAttendanceRecords.id,
          workDate: hrAttendanceRecords.workDate,
          status: hrAttendanceRecords.status,
        })
        .from(hrAttendanceRecords)
        .where(
          and(
            aliveRecord(orgId),
            eq(hrAttendanceRecords.employeeId, employeeId),
            gte(hrAttendanceRecords.workDate, fromDate),
            lte(hrAttendanceRecords.workDate, toDate)
          )
        )
        .orderBy(asc(hrAttendanceRecords.workDate))
    },

    /* ------------------------------------------------------------ leave type */

    async insertLeaveType(
      orgId: string,
      values: Omit<NewHrLeaveType, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrLeaveType> {
      const [row] = await exec(tx)
        .insert(hrLeaveTypes)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Leave type insert returned no row")
      return row
    },

    async findLeaveTypeById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrLeaveType | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrLeaveTypes)
        .where(and(aliveType(orgId), eq(hrLeaveTypes.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    async findLeaveTypeByCode(
      orgId: string,
      code: string,
      tx?: Tx
    ): Promise<HrLeaveType | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrLeaveTypes)
        .where(and(aliveType(orgId), eq(hrLeaveTypes.code, code)))
        .limit(1)
      return row ?? null
    },

    async listLeaveTypes(
      orgId: string,
      filters: LeaveTypeListFilters,
      tx?: Tx
    ): Promise<{ rows: HrLeaveType[]; total: number }> {
      const search = filters.search
        ? (() => {
            const pattern = `%${escapeLike(filters.search as string)}%`
            return or(
              ilike(hrLeaveTypes.code, pattern),
              ilike(hrLeaveTypes.nameEn, pattern),
              ilike(hrLeaveTypes.nameAr, pattern)
            )
          })()
        : undefined
      const where = and(
        aliveType(orgId),
        filters.status ? eq(hrLeaveTypes.status, filters.status) : undefined,
        search
      )
      const rows = await exec(tx)
        .select()
        .from(hrLeaveTypes)
        .where(where)
        .orderBy(desc(hrLeaveTypes.createdAt), desc(hrLeaveTypes.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrLeaveTypes)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    async updateLeaveType(
      orgId: string,
      id: string,
      patch: LeaveTypePatch,
      tx?: Tx
    ): Promise<HrLeaveType | null> {
      const [row] = await exec(tx)
        .update(hrLeaveTypes)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(aliveType(orgId), eq(hrLeaveTypes.id, id)))
        .returning()
      return row ?? null
    },

    async softDeleteLeaveType(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrLeaveType | null> {
      const [row] = await exec(tx)
        .update(hrLeaveTypes)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(aliveType(orgId), eq(hrLeaveTypes.id, id)))
        .returning()
      return row ?? null
    },

    /** Policies still using a type — the delete guard reads this. */
    async countLeavePoliciesForType(
      orgId: string,
      leaveTypeId: string,
      tx?: Tx
    ): Promise<number> {
      return countRows(
        exec(tx),
        hrLeavePolicies,
        and(alivePolicy(orgId), eq(hrLeavePolicies.leaveTypeId, leaveTypeId))
      )
    },

    /** Requests still using a type — the delete guard reads this. */
    async countLeaveRequestsForType(
      orgId: string,
      leaveTypeId: string,
      tx?: Tx
    ): Promise<number> {
      return countRows(
        exec(tx),
        hrLeaveRequests,
        and(aliveRequest(orgId), eq(hrLeaveRequests.leaveTypeId, leaveTypeId))
      )
    },

    /** Ledger entries still using a type — the delete guard reads this. */
    async countLedgerEntriesForType(
      orgId: string,
      leaveTypeId: string,
      tx?: Tx
    ): Promise<number> {
      return countRows(
        exec(tx),
        hrLeaveLedger,
        and(aliveLedger(orgId), eq(hrLeaveLedger.leaveTypeId, leaveTypeId))
      )
    },

    /* ------------------------------------------------------------ leave policy */

    async insertLeavePolicy(
      orgId: string,
      values: Omit<NewHrLeavePolicy, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrLeavePolicy> {
      const [row] = await exec(tx)
        .insert(hrLeavePolicies)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Leave policy insert returned no row")
      return row
    },

    async findLeavePolicyById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrLeavePolicy | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrLeavePolicies)
        .where(and(alivePolicy(orgId), eq(hrLeavePolicies.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    /**
     * Any policy for the same leave type and the same scope
     * (grade / branch / contract type, null-safe: null means
     * org-wide) overlapping the given range. Scope nulls match only
     * nulls — a branch-scoped policy never overlaps an org-wide one.
     */
    async findOverlappingPolicy(
      orgId: string,
      leaveTypeId: string,
      gradeId: string | null,
      branchId: string | null,
      contractType: string | null,
      effectiveFrom: string,
      effectiveTo: string | null,
      excludeId?: string,
      tx?: Tx
    ): Promise<HrLeavePolicy | null> {
      const to = effectiveTo ?? "9999-12-31"
      const [row] = await exec(tx)
        .select()
        .from(hrLeavePolicies)
        .where(
          and(
            alivePolicy(orgId),
            eq(hrLeavePolicies.leaveTypeId, leaveTypeId),
            sql`${hrLeavePolicies.gradeId} IS NOT DISTINCT FROM ${gradeId}`,
            sql`${hrLeavePolicies.branchId} IS NOT DISTINCT FROM ${branchId}`,
            sql`${hrLeavePolicies.contractType} IS NOT DISTINCT FROM ${contractType}`,
            lte(hrLeavePolicies.effectiveFrom, to),
            or(
              isNull(hrLeavePolicies.effectiveTo),
              gte(hrLeavePolicies.effectiveTo, effectiveFrom)
            ),
            excludeId ? ne(hrLeavePolicies.id, excludeId) : undefined
          )
        )
        .limit(1)
      return row ?? null
    },

    async listLeavePolicies(
      orgId: string,
      filters: LeavePolicyListFilters,
      tx?: Tx
    ): Promise<{ rows: HrLeavePolicy[]; total: number }> {
      const where = and(
        alivePolicy(orgId),
        filters.leaveTypeId
          ? eq(hrLeavePolicies.leaveTypeId, filters.leaveTypeId)
          : undefined,
        filters.gradeId
          ? eq(hrLeavePolicies.gradeId, filters.gradeId)
          : undefined,
        filters.branchId
          ? eq(hrLeavePolicies.branchId, filters.branchId)
          : undefined,
        filters.effectiveOn
          ? and(
              lte(hrLeavePolicies.effectiveFrom, filters.effectiveOn),
              or(
                isNull(hrLeavePolicies.effectiveTo),
                gte(hrLeavePolicies.effectiveTo, filters.effectiveOn)
              )
            )
          : undefined
      )
      const rows = await exec(tx)
        .select()
        .from(hrLeavePolicies)
        .where(where)
        .orderBy(desc(hrLeavePolicies.createdAt), desc(hrLeavePolicies.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrLeavePolicies)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    async updateLeavePolicy(
      orgId: string,
      id: string,
      patch: LeavePolicyPatch,
      tx?: Tx
    ): Promise<HrLeavePolicy | null> {
      const [row] = await exec(tx)
        .update(hrLeavePolicies)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(alivePolicy(orgId), eq(hrLeavePolicies.id, id)))
        .returning()
      return row ?? null
    },

    async softDeleteLeavePolicy(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrLeavePolicy | null> {
      const [row] = await exec(tx)
        .update(hrLeavePolicies)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(alivePolicy(orgId), eq(hrLeavePolicies.id, id)))
        .returning()
      return row ?? null
    },

    /**
     * R6 — policies in force for an accrual period. The service
     * matches each policy to an employee (branch scope; grade and
     * contract-type scopes are skipped in v1 — the employee row
     * carries neither, see the report).
     */
    async findActivePoliciesInForce(
      orgId: string,
      periodStart: string,
      periodEnd: string,
      tx?: Tx
    ): Promise<HrLeavePolicy[]> {
      return exec(tx)
        .select()
        .from(hrLeavePolicies)
        .where(
          and(
            alivePolicy(orgId),
            lte(hrLeavePolicies.effectiveFrom, periodEnd),
            or(
              isNull(hrLeavePolicies.effectiveTo),
              gte(hrLeavePolicies.effectiveTo, periodStart)
            )
          )
        )
        .orderBy(asc(hrLeavePolicies.effectiveFrom))
    },

    /* ------------------------------------------------------------ leave request */

    async insertLeaveRequest(
      orgId: string,
      values: Omit<NewHrLeaveRequest, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrLeaveRequest> {
      const [row] = await exec(tx)
        .insert(hrLeaveRequests)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Leave request insert returned no row")
      return row
    },

    async findLeaveRequestById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrLeaveRequest | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrLeaveRequests)
        .where(and(aliveRequest(orgId), eq(hrLeaveRequests.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    /**
     * R3 — an APPROVED request for this employee overlapping the given
     * range. The service refuses a second approved overlap on this
     * lookup (no partial unique index — the attendance R5 precedent).
     */
    async findOverlappingApprovedRequest(
      orgId: string,
      employeeId: string,
      startDate: string,
      endDate: string,
      excludeId?: string,
      tx?: Tx
    ): Promise<HrLeaveRequest | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrLeaveRequests)
        .where(
          and(
            aliveRequest(orgId),
            eq(hrLeaveRequests.employeeId, employeeId),
            eq(hrLeaveRequests.status, "APPROVED"),
            lte(hrLeaveRequests.startDate, endDate),
            gte(hrLeaveRequests.endDate, startDate),
            excludeId ? ne(hrLeaveRequests.id, excludeId) : undefined
          )
        )
        .limit(1)
      return row ?? null
    },

    /**
     * R5 read path for consumers (payroll, reports): APPROVED requests
     * for an employee in a date range. The approved dates are the
     * excused-leave dates — derived here, never by editing attendance.
     */
    async findApprovedRequestsInRange(
      orgId: string,
      employeeId: string,
      fromDate: string,
      toDate: string,
      tx?: Tx
    ): Promise<HrLeaveRequest[]> {
      return exec(tx)
        .select()
        .from(hrLeaveRequests)
        .where(
          and(
            aliveRequest(orgId),
            eq(hrLeaveRequests.employeeId, employeeId),
            eq(hrLeaveRequests.status, "APPROVED"),
            lte(hrLeaveRequests.startDate, toDate),
            gte(hrLeaveRequests.endDate, fromDate)
          )
        )
        .orderBy(asc(hrLeaveRequests.startDate))
    },

    async listLeaveRequests(
      orgId: string,
      filters: LeaveRequestListFilters,
      tx?: Tx
    ): Promise<{ rows: HrLeaveRequest[]; total: number }> {
      const where = and(
        aliveRequest(orgId),
        filters.employeeId
          ? eq(hrLeaveRequests.employeeId, filters.employeeId)
          : undefined,
        filters.employeeIds
          ? inArray(hrLeaveRequests.employeeId, filters.employeeIds)
          : undefined,
        filters.leaveTypeId
          ? eq(hrLeaveRequests.leaveTypeId, filters.leaveTypeId)
          : undefined,
        filters.status
          ? eq(hrLeaveRequests.status, filters.status)
          : undefined,
        filters.startDateFrom
          ? gte(hrLeaveRequests.startDate, filters.startDateFrom)
          : undefined,
        filters.startDateTo
          ? lte(hrLeaveRequests.startDate, filters.startDateTo)
          : undefined
      )
      const rows = await exec(tx)
        .select()
        .from(hrLeaveRequests)
        .where(where)
        .orderBy(
          desc(hrLeaveRequests.startDate),
          desc(hrLeaveRequests.createdAt),
          desc(hrLeaveRequests.id)
        )
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrLeaveRequests)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    async updateLeaveRequest(
      orgId: string,
      id: string,
      patch: LeaveRequestPatch,
      tx?: Tx
    ): Promise<HrLeaveRequest | null> {
      const [row] = await exec(tx)
        .update(hrLeaveRequests)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(aliveRequest(orgId), eq(hrLeaveRequests.id, id)))
        .returning()
      return row ?? null
    },

    /** DRAFT requests — a canDisable blocker. */
    async countDraftRequests(orgId: string, tx?: Tx): Promise<number> {
      return countRows(
        exec(tx),
        hrLeaveRequests,
        and(aliveRequest(orgId), eq(hrLeaveRequests.status, "DRAFT"))
      )
    },

    /** PENDING requests — a canDisable blocker. */
    async countPendingRequests(orgId: string, tx?: Tx): Promise<number> {
      return countRows(
        exec(tx),
        hrLeaveRequests,
        and(aliveRequest(orgId), eq(hrLeaveRequests.status, "PENDING"))
      )
    },

    /* ------------------------------------------------------------ leave ledger */

    async insertLedgerEntry(
      orgId: string,
      values: Omit<NewHrLeaveLedger, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrLeaveLedger> {
      const [row] = await exec(tx)
        .insert(hrLeaveLedger)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Leave ledger insert returned no row")
      return row
    },

    /** R6 — the accrual row for one employee, type and period, if any. */
    async findLedgerByIdempotencyKey(
      orgId: string,
      idempotencyKey: string,
      tx?: Tx
    ): Promise<HrLeaveLedger | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrLeaveLedger)
        .where(
          and(
            aliveLedger(orgId),
            eq(hrLeaveLedger.idempotencyKey, idempotencyKey)
          )
        )
        .limit(1)
      return row ?? null
    },

    async listLedgerEntries(
      orgId: string,
      filters: LeaveLedgerListFilters,
      tx?: Tx
    ): Promise<{ rows: HrLeaveLedger[]; total: number }> {
      const where = and(
        aliveLedger(orgId),
        filters.employeeId
          ? eq(hrLeaveLedger.employeeId, filters.employeeId)
          : undefined,
        filters.employeeIds
          ? inArray(hrLeaveLedger.employeeId, filters.employeeIds)
          : undefined,
        filters.leaveTypeId
          ? eq(hrLeaveLedger.leaveTypeId, filters.leaveTypeId)
          : undefined,
        filters.entryType
          ? eq(hrLeaveLedger.kind, filters.entryType)
          : undefined,
        filters.effectiveFrom
          ? gte(hrLeaveLedger.effectiveDate, filters.effectiveFrom)
          : undefined,
        filters.effectiveTo
          ? lte(hrLeaveLedger.effectiveDate, filters.effectiveTo)
          : undefined
      )
      const rows = await exec(tx)
        .select()
        .from(hrLeaveLedger)
        .where(where)
        .orderBy(desc(hrLeaveLedger.createdAt), desc(hrLeaveLedger.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrLeaveLedger)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    /**
     * R1 — the ledger sums per entry type for one employee and leave
     * type, in signed integer half-day units (USAGE / EXPIRY rows
     * store negative days). The balance is derived from these sums,
     * never stored — see `computeBalance` in leave.rules.ts.
     */
    async sumLedgerHalfUnitsByKind(
      orgId: string,
      employeeId: string,
      leaveTypeId: string,
      tx?: Tx
    ): Promise<LeaveLedgerHalfUnitSums> {
      const rows = await exec(tx)
        .select({
          kind: hrLeaveLedger.kind,
          total: sql<string>`coalesce(sum(${hrLeaveLedger.days}), 0)`,
        })
        .from(hrLeaveLedger)
        .where(
          and(
            aliveLedger(orgId),
            eq(hrLeaveLedger.employeeId, employeeId),
            eq(hrLeaveLedger.leaveTypeId, leaveTypeId)
          )
        )
        .groupBy(hrLeaveLedger.kind)
      const sums: LeaveLedgerHalfUnitSums = {
        accrualHalfUnits: 0,
        usageHalfUnits: 0,
        adjustmentHalfUnits: 0,
        expiryHalfUnits: 0,
        carryOverHalfUnits: 0,
      }
      for (const row of rows) {
        // numeric(10, 2) days -> integer half-day units (days * 2).
        const value = Math.round(Number.parseFloat(row.total) * 2)
        if (row.kind === "ACCRUAL") sums.accrualHalfUnits = value
        else if (row.kind === "USAGE") sums.usageHalfUnits = value
        else if (row.kind === "ADJUSTMENT") sums.adjustmentHalfUnits = value
        else if (row.kind === "EXPIRY") sums.expiryHalfUnits = value
        else if (row.kind === "CARRY_OVER") sums.carryOverHalfUnits = value
      }
      return sums
    },
    /* ------------------------------------------------- HR reports (#476) */

    /**
     * Approved leave ranges overlapping a bounded period, for the
     * reports absence derivation (D-REP-10): a day covered by
     * approved leave is reported separately and is never absent.
     * Organization-scoped and scope/filter restricted.
     */
    async listApprovedLeaveForReport(
      orgId: string,
      filter: LeaveReportFilter & { from: string; to: string },
      tx?: Tx
    ): Promise<{ employeeId: string; startDate: string; endDate: string }[]> {
      if (filter.employeeIds !== null && filter.employeeIds.length === 0) {
        return []
      }
      return exec(tx)
        .select({
          employeeId: hrLeaveRequests.employeeId,
          startDate: hrLeaveRequests.startDate,
          endDate: hrLeaveRequests.endDate,
        })
        .from(hrLeaveRequests)
        .innerJoin(
          hrEmployees,
          and(
            aliveEmployee(orgId),
            eq(hrEmployees.id, hrLeaveRequests.employeeId)
          )
        )
        .where(
          and(
            aliveRequest(orgId),
            eq(hrLeaveRequests.status, "APPROVED"),
            lte(hrLeaveRequests.startDate, filter.to),
            gte(hrLeaveRequests.endDate, filter.from),
            filter.employeeIds !== null
              ? inArray(hrLeaveRequests.employeeId, [...filter.employeeIds])
              : undefined,
            filter.departmentId
              ? eq(hrEmployees.departmentId, filter.departmentId)
              : undefined,
            filter.branchId
              ? eq(hrEmployees.branchId, filter.branchId)
              : undefined
          )
        )
        .orderBy(asc(hrLeaveRequests.startDate))
    },

    /**
     * Leave-liability inputs (D-REP-11): per-employee, per-ACTIVE-
     * type ledger balances in exact half-units for counted
     * employees (ACTIVE / ON_LEAVE / SUSPENDED), grouped in one
     * query instead of the per-employee-per-type balance loop.
     * Balance semantics are the leave module's own `computeBalance`
     * over the signed per-kind sums — reused, not re-derived. An
     * `asOf` date cuts the ledger off at that effective date. The
     * caller keeps positive balances only and groups by type and
     * department. No money, no journal (D-HR-26).
     */
    async aggregateLeaveLiabilityForReport(
      orgId: string,
      filter: LeaveReportFilter & { asOf: string | null },
      tx?: Tx
    ): Promise<LeaveReportBalance[]> {
      if (filter.employeeIds !== null && filter.employeeIds.length === 0) {
        return []
      }
      const rows = await exec(tx)
        .select({
          employeeId: hrLeaveLedger.employeeId,
          departmentId: hrEmployees.departmentId,
          leaveTypeId: hrLeaveLedger.leaveTypeId,
          leaveTypeNameEn: hrLeaveTypes.nameEn,
          leaveTypeNameAr: hrLeaveTypes.nameAr,
          kind: hrLeaveLedger.kind,
          total: sql<string>`coalesce(sum(${hrLeaveLedger.days}), 0)`,
        })
        .from(hrLeaveLedger)
        .innerJoin(
          hrLeaveTypes,
          and(
            aliveType(orgId),
            eq(hrLeaveTypes.id, hrLeaveLedger.leaveTypeId),
            eq(hrLeaveTypes.status, "ACTIVE")
          )
        )
        .innerJoin(
          hrEmployees,
          and(
            aliveEmployee(orgId),
            eq(hrEmployees.id, hrLeaveLedger.employeeId),
            inArray(hrEmployees.status, ["ACTIVE", "ON_LEAVE", "SUSPENDED"])
          )
        )
        .where(
          and(
            aliveLedger(orgId),
            filter.asOf
              ? lte(hrLeaveLedger.effectiveDate, filter.asOf)
              : undefined,
            filter.employeeIds !== null
              ? inArray(hrLeaveLedger.employeeId, [...filter.employeeIds])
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
          hrLeaveLedger.employeeId,
          hrEmployees.departmentId,
          hrLeaveLedger.leaveTypeId,
          hrLeaveTypes.nameEn,
          hrLeaveTypes.nameAr,
          hrLeaveLedger.kind
        )
      const byEmployeeType = new Map<
        string,
        LeaveReportBalance & { sums: LeaveLedgerHalfUnitSums }
      >()
      for (const row of rows) {
        const key = `${row.employeeId}:${row.leaveTypeId}`
        let entry = byEmployeeType.get(key)
        if (!entry) {
          entry = {
            employeeId: row.employeeId,
            departmentId: row.departmentId,
            leaveTypeId: row.leaveTypeId,
            leaveTypeNameEn: row.leaveTypeNameEn,
            leaveTypeNameAr: row.leaveTypeNameAr,
            balanceHalfUnits: 0,
            sums: {
              accrualHalfUnits: 0,
              usageHalfUnits: 0,
              adjustmentHalfUnits: 0,
              expiryHalfUnits: 0,
              carryOverHalfUnits: 0,
            },
          }
          byEmployeeType.set(key, entry)
        }
        // numeric(10, 2) days -> integer half-day units (days * 2),
        // the sumLedgerHalfUnitsByKind conversion.
        const value = Math.round(Number.parseFloat(row.total) * 2)
        if (row.kind === "ACCRUAL") entry.sums.accrualHalfUnits = value
        else if (row.kind === "USAGE") entry.sums.usageHalfUnits = value
        else if (row.kind === "ADJUSTMENT") entry.sums.adjustmentHalfUnits = value
        else if (row.kind === "EXPIRY") entry.sums.expiryHalfUnits = value
        else if (row.kind === "CARRY_OVER") entry.sums.carryOverHalfUnits = value
      }
      return [...byEmployeeType.values()].map(({ sums, ...balance }) => ({
        ...balance,
        balanceHalfUnits: computeBalance(sums).balanceHalfUnits,
      }))
    },

  }
}

export type LeaveRepository = ReturnType<typeof createLeaveRepository>

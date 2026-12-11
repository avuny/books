import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lt,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  hrAttendanceCorrections,
  hrAttendanceRecords,
  hrEmployees,
  hrHolidayCalendars,
  hrHolidays,
  hrOvertimeRules,
  hrShiftAssignments,
  hrShifts,
  organizations,
  type DB,
  type HrAttendanceCorrection,
  type HrAttendanceRecord,
  type HrEmployee,
  type HrHoliday,
  type HrHolidayCalendar,
  type HrOvertimeRule,
  type HrShift,
  type HrShiftAssignment,
  type NewHrAttendanceCorrection,
  type NewHrAttendanceRecord,
  type NewHrHoliday,
  type NewHrHolidayCalendar,
  type NewHrOvertimeRule,
  type NewHrShift,
  type NewHrShiftAssignment,
  type Tx,
} from "@avuny/db"
import type {
  AttendanceDayType,
  AttendanceRecordStatus,
  AttendanceSource,
  AttendanceStatus,
} from "@avuny/contracts/attendance"

// ── filter types ───────────────────────────────────────────────────────────

export type ShiftListFilters = {
  status?: AttendanceStatus
  search?: string
  page: number
  pageSize: number
}

export type AttendanceOptionsFilters = {
  search?: string
  after: { name: string; id: string } | null
  limit: number
}

export type AttendanceOptionRow = { id: string; name: string; sortKey: string }

export type ShiftAssignmentListFilters = {
  employeeId?: string
  /** Scope narrowing: only these employee ids (absent means "all"). */
  employeeIds?: string[]
  shiftId?: string
  effectiveOn?: string
  page: number
  pageSize: number
}

export type AttendanceRecordListFilters = {
  employeeId?: string
  /** Scope narrowing: only these employee ids (absent means "all"). */
  employeeIds?: string[]
  workDateFrom?: string
  workDateTo?: string
  status?: AttendanceRecordStatus
  source?: AttendanceSource
  page: number
  pageSize: number
}

export type AttendanceCorrectionListFilters = {
  recordId?: string
  status?: string
  page: number
  pageSize: number
}

export type HolidayCalendarListFilters = {
  branchId?: string
  status?: AttendanceStatus
  search?: string
  page: number
  pageSize: number
}

export type HolidayListFilters = {
  calendarId?: string
  dateFrom?: string
  dateTo?: string
  search?: string
  page: number
  pageSize: number
}

export type OvertimeRuleListFilters = {
  dayType?: AttendanceDayType
  effectiveOn?: string
  page: number
  pageSize: number
}

/** Fields the service may write through `update`. */
export type ShiftPatch = Partial<
  Pick<
    NewHrShift,
    | "code"
    | "nameEn"
    | "nameAr"
    | "startTime"
    | "endTime"
    | "breakMinutes"
    | "graceMinutes"
    | "crossesMidnight"
    | "weeklyOffDays"
    | "status"
  >
>

export type ShiftAssignmentPatch = Partial<
  Pick<NewHrShiftAssignment, "shiftId" | "effectiveFrom" | "effectiveTo">
>

export type AttendanceRecordPatch = Partial<
  Pick<
    NewHrAttendanceRecord,
    | "workDate"
    | "checkInAt"
    | "checkOutAt"
    | "status"
    | "shiftId"
    | "lateMinutes"
    | "earlyMinutes"
    | "workedMinutes"
    | "overtimeMinutes"
  >
>

export type AttendanceCorrectionPatch = Partial<
  Pick<
    NewHrAttendanceCorrection,
    "status" | "decidedBy" | "decidedAt" | "decisionNote"
  >
>

export type HolidayCalendarPatch = Partial<
  Pick<NewHrHolidayCalendar, "code" | "nameEn" | "nameAr" | "branchId" | "status">
>

export type HolidayPatch = Partial<
  Pick<NewHrHoliday, "date" | "nameEn" | "nameAr" | "paid">
>

export type OvertimeRulePatch = Partial<
  Pick<
    NewHrOvertimeRule,
    | "dayType"
    | "multiplier"
    | "dailyCapMinutes"
    | "monthlyCapMinutes"
    | "effectiveFrom"
    | "effectiveTo"
  >
>


/**
 * HR reports (#476, D-REP-10) absence inputs. Reports derives
 * expected / attended / absent / approved-leave / late figures from
 * these bounded raw inputs in its pure rules; it never queries
 * attendance tables itself. `employeeIds: null` is the whole
 * organization; an array (possibly empty) is the reports scope
 * restriction. Department/branch are the employee's current HR
 * department / work unit.
 */
export type AttendanceReportFilter = {
  employeeIds: readonly string[] | null
  departmentId: string | null
  branchId: string | null
  from: string
  to: string
}

export type AttendanceAbsenceInputs = {
  assignments: {
    employeeId: string
    departmentId: string | null
    branchId: string | null
    status: string
    hireDate: string | null
    terminationDate: string | null
    weeklyOffDays: readonly number[]
    effectiveFrom: string
    effectiveTo: string | null
  }[]
  records: { employeeId: string; workDate: string; lateMinutes: number }[]
  holidayDates: string[]
}

// ── helpers ────────────────────────────────────────────────────────────────

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`)

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const aliveShift = (orgId: string) =>
  and(eq(hrShifts.orgId, orgId), isNull(hrShifts.deletedAt))
const aliveAssignment = (orgId: string) =>
  and(eq(hrShiftAssignments.orgId, orgId), isNull(hrShiftAssignments.deletedAt))
const aliveRecord = (orgId: string) =>
  and(eq(hrAttendanceRecords.orgId, orgId), isNull(hrAttendanceRecords.deletedAt))
const aliveCorrection = (orgId: string) =>
  and(
    eq(hrAttendanceCorrections.orgId, orgId),
    isNull(hrAttendanceCorrections.deletedAt)
  )
const aliveCalendar = (orgId: string) =>
  and(eq(hrHolidayCalendars.orgId, orgId), isNull(hrHolidayCalendars.deletedAt))
const aliveHoliday = (orgId: string) =>
  and(eq(hrHolidays.orgId, orgId), isNull(hrHolidays.deletedAt))
const aliveRule = (orgId: string) =>
  and(eq(hrOvertimeRules.orgId, orgId), isNull(hrOvertimeRules.deletedAt))
const aliveEmployee = (orgId: string) =>
  and(eq(hrEmployees.orgId, orgId), isNull(hrEmployees.deletedAt))

async function countRows(
  exec: DB | Tx,
  table:
    | typeof hrShifts
    | typeof hrShiftAssignments
    | typeof hrAttendanceRecords
    | typeof hrAttendanceCorrections
    | typeof hrHolidayCalendars
    | typeof hrHolidays
    | typeof hrOvertimeRules,
  where: SQL | undefined
): Promise<number> {
  const [counted] = await exec
    .select({ total: sql<number>`count(*)::int` })
    .from(table)
    .where(where)
  return counted?.total ?? 0
}

// ── factory ────────────────────────────────────────────────────────────────

export function createAttendanceRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  return {
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    /* ------------------------------------------------------------ org */

    /** R1 — the organization time zone decides the work date (H3). */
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
     * One employee row, for existence checks and the scope manager
     * chain. The attendance service never writes employee rows: it
     * only reads them (org-structure precedent).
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

    /* ------------------------------------------------------------ shift */

    async insertShift(
      orgId: string,
      values: Omit<NewHrShift, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrShift> {
      const [row] = await exec(tx)
        .insert(hrShifts)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Shift insert returned no row")
      return row
    },

    async findShiftById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrShift | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrShifts)
        .where(and(aliveShift(orgId), eq(hrShifts.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    async findShiftByCode(
      orgId: string,
      code: string,
      tx?: Tx
    ): Promise<HrShift | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrShifts)
        .where(and(aliveShift(orgId), eq(hrShifts.code, code)))
        .limit(1)
      return row ?? null
    },

    async listShifts(
      orgId: string,
      filters: ShiftListFilters,
      tx?: Tx
    ): Promise<{ rows: HrShift[]; total: number }> {
      const search = filters.search
        ? (() => {
            const pattern = `%${escapeLike(filters.search as string)}%`
            return or(
              ilike(hrShifts.code, pattern),
              ilike(hrShifts.nameEn, pattern),
              ilike(hrShifts.nameAr, pattern)
            )
          })()
        : undefined
      const where = and(
        aliveShift(orgId),
        filters.status ? eq(hrShifts.status, filters.status) : undefined,
        search
      )
      const rows = await exec(tx)
        .select()
        .from(hrShifts)
        .where(where)
        .orderBy(desc(hrShifts.createdAt), desc(hrShifts.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrShifts)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    async listShiftOptions(
      orgId: string,
      filters: AttendanceOptionsFilters,
      tx?: Tx
    ): Promise<AttendanceOptionRow[]> {
      const sortKey = sql<string>`lower(${hrShifts.nameEn})`
      const search = filters.search
        ? ilike(hrShifts.nameEn, `%${escapeLike(filters.search)}%`)
        : undefined
      const afterCursor = filters.after
        ? sql`(${sortKey}, ${hrShifts.id}) > (${filters.after.name}::text, ${filters.after.id}::uuid)`
        : undefined
      return exec(tx)
        .select({ id: hrShifts.id, name: hrShifts.nameEn, sortKey })
        .from(hrShifts)
        .where(and(aliveShift(orgId), search, afterCursor))
        .orderBy(asc(sortKey), asc(hrShifts.id))
        .limit(filters.limit)
    },

    async updateShift(
      orgId: string,
      id: string,
      patch: ShiftPatch,
      tx?: Tx
    ): Promise<HrShift | null> {
      const [row] = await exec(tx)
        .update(hrShifts)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(aliveShift(orgId), eq(hrShifts.id, id)))
        .returning()
      return row ?? null
    },

    async softDeleteShift(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrShift | null> {
      const [row] = await exec(tx)
        .update(hrShifts)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(aliveShift(orgId), eq(hrShifts.id, id)))
        .returning()
      return row ?? null
    },

    /** Assignments still using a shift — the delete guard reads this. */
    async countShiftAssignments(
      orgId: string,
      shiftId: string,
      tx?: Tx
    ): Promise<number> {
      return countRows(
        exec(tx),
        hrShiftAssignments,
        and(
          aliveAssignment(orgId),
          eq(hrShiftAssignments.shiftId, shiftId)
        )
      )
    },

    /* ------------------------------------------------------------ shift assignment */

    async insertShiftAssignment(
      orgId: string,
      values: Omit<NewHrShiftAssignment, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrShiftAssignment> {
      const [row] = await exec(tx)
        .insert(hrShiftAssignments)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Shift assignment insert returned no row")
      return row
    },

    async findShiftAssignmentById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrShiftAssignment | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrShiftAssignments)
        .where(and(aliveAssignment(orgId), eq(hrShiftAssignments.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    /**
     * The shift in force for an employee on a work date: the latest
     * effective_from at or before the date whose range covers it.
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
            aliveAssignment(orgId),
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

    /** Any assignment for this employee overlapping the given range. */
    async findOverlappingAssignment(
      orgId: string,
      employeeId: string,
      effectiveFrom: string,
      effectiveTo: string | null,
      excludeId?: string,
      tx?: Tx
    ): Promise<HrShiftAssignment | null> {
      const to = effectiveTo ?? "9999-12-31"
      const [row] = await exec(tx)
        .select()
        .from(hrShiftAssignments)
        .where(
          and(
            aliveAssignment(orgId),
            eq(hrShiftAssignments.employeeId, employeeId),
            lte(hrShiftAssignments.effectiveFrom, to),
            or(
              isNull(hrShiftAssignments.effectiveTo),
              gte(hrShiftAssignments.effectiveTo, effectiveFrom)
            ),
            excludeId ? ne(hrShiftAssignments.id, excludeId) : undefined
          )
        )
        .limit(1)
      return row ?? null
    },

    async listShiftAssignments(
      orgId: string,
      filters: ShiftAssignmentListFilters,
      tx?: Tx
    ): Promise<{ rows: HrShiftAssignment[]; total: number }> {
      const where = and(
        aliveAssignment(orgId),
        filters.employeeId
          ? eq(hrShiftAssignments.employeeId, filters.employeeId)
          : undefined,
        filters.employeeIds
          ? inArray(hrShiftAssignments.employeeId, filters.employeeIds)
          : undefined,
        filters.shiftId
          ? eq(hrShiftAssignments.shiftId, filters.shiftId)
          : undefined,
        filters.effectiveOn
          ? and(
              lte(hrShiftAssignments.effectiveFrom, filters.effectiveOn),
              or(
                isNull(hrShiftAssignments.effectiveTo),
                gte(hrShiftAssignments.effectiveTo, filters.effectiveOn)
              )
            )
          : undefined
      )
      const rows = await exec(tx)
        .select()
        .from(hrShiftAssignments)
        .where(where)
        .orderBy(desc(hrShiftAssignments.createdAt), desc(hrShiftAssignments.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrShiftAssignments)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    async updateShiftAssignment(
      orgId: string,
      id: string,
      patch: ShiftAssignmentPatch,
      tx?: Tx
    ): Promise<HrShiftAssignment | null> {
      const [row] = await exec(tx)
        .update(hrShiftAssignments)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(aliveAssignment(orgId), eq(hrShiftAssignments.id, id)))
        .returning()
      return row ?? null
    },

    async softDeleteShiftAssignment(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrShiftAssignment | null> {
      const [row] = await exec(tx)
        .update(hrShiftAssignments)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(aliveAssignment(orgId), eq(hrShiftAssignments.id, id)))
        .returning()
      return row ?? null
    },

    /* ------------------------------------------------------------ attendance record */

    async insertAttendanceRecord(
      orgId: string,
      values: Omit<NewHrAttendanceRecord, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrAttendanceRecord> {
      const [row] = await exec(tx)
        .insert(hrAttendanceRecords)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Attendance record insert returned no row")
      return row
    },

    async findAttendanceRecordById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrAttendanceRecord | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrAttendanceRecords)
        .where(and(aliveRecord(orgId), eq(hrAttendanceRecords.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    /**
     * R5 — the open check-in for one employee and work date, if any.
     * There is deliberately no partial unique index (DB phase); the
     * service refuses a second open check-in on this lookup.
     */
    async findOpenAttendanceRecord(
      orgId: string,
      employeeId: string,
      workDate: string,
      tx?: Tx
    ): Promise<HrAttendanceRecord | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrAttendanceRecords)
        .where(
          and(
            aliveRecord(orgId),
            eq(hrAttendanceRecords.employeeId, employeeId),
            eq(hrAttendanceRecords.workDate, workDate),
            eq(hrAttendanceRecords.status, "OPEN")
          )
        )
        .limit(1)
      return row ?? null
    },

    async listAttendanceRecords(
      orgId: string,
      filters: AttendanceRecordListFilters,
      tx?: Tx
    ): Promise<{ rows: HrAttendanceRecord[]; total: number }> {
      const where = and(
        aliveRecord(orgId),
        filters.employeeId
          ? eq(hrAttendanceRecords.employeeId, filters.employeeId)
          : undefined,
        filters.employeeIds
          ? inArray(hrAttendanceRecords.employeeId, filters.employeeIds)
          : undefined,
        filters.workDateFrom
          ? gte(hrAttendanceRecords.workDate, filters.workDateFrom)
          : undefined,
        filters.workDateTo
          ? lte(hrAttendanceRecords.workDate, filters.workDateTo)
          : undefined,
        filters.status
          ? eq(hrAttendanceRecords.status, filters.status)
          : undefined,
        filters.source
          ? eq(hrAttendanceRecords.source, filters.source)
          : undefined
      )
      const rows = await exec(tx)
        .select()
        .from(hrAttendanceRecords)
        .where(where)
        .orderBy(
          desc(hrAttendanceRecords.workDate),
          desc(hrAttendanceRecords.createdAt),
          desc(hrAttendanceRecords.id)
        )
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrAttendanceRecords)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    async updateAttendanceRecord(
      orgId: string,
      id: string,
      patch: AttendanceRecordPatch,
      tx?: Tx
    ): Promise<HrAttendanceRecord | null> {
      const [row] = await exec(tx)
        .update(hrAttendanceRecords)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(aliveRecord(orgId), eq(hrAttendanceRecords.id, id)))
        .returning()
      return row ?? null
    },

    /**
     * Overtime already stored for this employee in the calendar month
     * containing `workDate` (closed/corrected records only — OPEN
     * records store no overtime yet). The monthly cap (R4) reads this.
     */
    async sumOvertimeMinutesInMonth(
      orgId: string,
      employeeId: string,
      workDate: string,
      excludeRecordId?: string,
      tx?: Tx
    ): Promise<number> {
      const monthStart = workDate.slice(0, 7) + "-01"
      const [year, month] = monthStart.split("-").map(Number)
      const nextMonth =
        month === 12
          ? `${(year ?? 0) + 1}-01-01`
          : `${year}-${String((month ?? 0) + 1).padStart(2, "0")}-01`
      const [row] = await exec(tx)
        .select({
          total: sql<number>`coalesce(sum(${hrAttendanceRecords.overtimeMinutes}), 0)::int`,
        })
        .from(hrAttendanceRecords)
        .where(
          and(
            aliveRecord(orgId),
            eq(hrAttendanceRecords.employeeId, employeeId),
            gte(hrAttendanceRecords.workDate, monthStart),
            lt(hrAttendanceRecords.workDate, nextMonth),
            inArray(hrAttendanceRecords.status, ["CLOSED", "CORRECTED"]),
            excludeRecordId
              ? ne(hrAttendanceRecords.id, excludeRecordId)
              : undefined
          )
        )
      return row?.total ?? 0
    },

    /* ------------------------------------------------------------ attendance correction */

    async insertAttendanceCorrection(
      orgId: string,
      values: Omit<NewHrAttendanceCorrection, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrAttendanceCorrection> {
      const [row] = await exec(tx)
        .insert(hrAttendanceCorrections)
        .values({ ...values, orgId })
        .returning()
      if (!row)
        throw new Error("Attendance correction insert returned no row")
      return row
    },

    async findAttendanceCorrectionById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrAttendanceCorrection | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrAttendanceCorrections)
        .where(
          and(aliveCorrection(orgId), eq(hrAttendanceCorrections.id, id))
        )
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    async listAttendanceCorrections(
      orgId: string,
      filters: AttendanceCorrectionListFilters,
      tx?: Tx
    ): Promise<{ rows: HrAttendanceCorrection[]; total: number }> {
      const where = and(
        aliveCorrection(orgId),
        filters.recordId
          ? eq(hrAttendanceCorrections.recordId, filters.recordId)
          : undefined,
        filters.status
          ? eq(hrAttendanceCorrections.status, filters.status)
          : undefined
      )
      const rows = await exec(tx)
        .select()
        .from(hrAttendanceCorrections)
        .where(where)
        .orderBy(
          desc(hrAttendanceCorrections.createdAt),
          desc(hrAttendanceCorrections.id)
        )
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrAttendanceCorrections)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    async updateAttendanceCorrection(
      orgId: string,
      id: string,
      patch: AttendanceCorrectionPatch,
      tx?: Tx
    ): Promise<HrAttendanceCorrection | null> {
      const [row] = await exec(tx)
        .update(hrAttendanceCorrections)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(aliveCorrection(orgId), eq(hrAttendanceCorrections.id, id)))
        .returning()
      return row ?? null
    },

    /** PENDING corrections — an AC5 canDisable blocker. */
    async countPendingCorrections(orgId: string, tx?: Tx): Promise<number> {
      return countRows(
        exec(tx),
        hrAttendanceCorrections,
        and(
          aliveCorrection(orgId),
          eq(hrAttendanceCorrections.status, "PENDING")
        )
      )
    },

    /* ------------------------------------------------------------ holiday calendar */

    async insertHolidayCalendar(
      orgId: string,
      values: Omit<NewHrHolidayCalendar, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrHolidayCalendar> {
      const [row] = await exec(tx)
        .insert(hrHolidayCalendars)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Holiday calendar insert returned no row")
      return row
    },

    async findHolidayCalendarById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrHolidayCalendar | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrHolidayCalendars)
        .where(and(aliveCalendar(orgId), eq(hrHolidayCalendars.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    async findHolidayCalendarByCode(
      orgId: string,
      code: string,
      tx?: Tx
    ): Promise<HrHolidayCalendar | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrHolidayCalendars)
        .where(and(aliveCalendar(orgId), eq(hrHolidayCalendars.code, code)))
        .limit(1)
      return row ?? null
    },

    async listHolidayCalendars(
      orgId: string,
      filters: HolidayCalendarListFilters,
      tx?: Tx
    ): Promise<{ rows: HrHolidayCalendar[]; total: number }> {
      const search = filters.search
        ? (() => {
            const pattern = `%${escapeLike(filters.search as string)}%`
            return or(
              ilike(hrHolidayCalendars.code, pattern),
              ilike(hrHolidayCalendars.nameEn, pattern),
              ilike(hrHolidayCalendars.nameAr, pattern)
            )
          })()
        : undefined
      const where = and(
        aliveCalendar(orgId),
        filters.branchId
          ? eq(hrHolidayCalendars.branchId, filters.branchId)
          : undefined,
        filters.status
          ? eq(hrHolidayCalendars.status, filters.status)
          : undefined,
        search
      )
      const rows = await exec(tx)
        .select()
        .from(hrHolidayCalendars)
        .where(where)
        .orderBy(desc(hrHolidayCalendars.createdAt), desc(hrHolidayCalendars.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrHolidayCalendars)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    async listHolidayCalendarOptions(
      orgId: string,
      filters: AttendanceOptionsFilters,
      tx?: Tx
    ): Promise<AttendanceOptionRow[]> {
      const sortKey = sql<string>`lower(${hrHolidayCalendars.nameEn})`
      const search = filters.search
        ? ilike(hrHolidayCalendars.nameEn, `%${escapeLike(filters.search)}%`)
        : undefined
      const afterCursor = filters.after
        ? sql`(${sortKey}, ${hrHolidayCalendars.id}) > (${filters.after.name}::text, ${filters.after.id}::uuid)`
        : undefined
      return exec(tx)
        .select({ id: hrHolidayCalendars.id, name: hrHolidayCalendars.nameEn, sortKey })
        .from(hrHolidayCalendars)
        .where(and(aliveCalendar(orgId), search, afterCursor))
        .orderBy(asc(sortKey), asc(hrHolidayCalendars.id))
        .limit(filters.limit)
    },

    async updateHolidayCalendar(
      orgId: string,
      id: string,
      patch: HolidayCalendarPatch,
      tx?: Tx
    ): Promise<HrHolidayCalendar | null> {
      const [row] = await exec(tx)
        .update(hrHolidayCalendars)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(aliveCalendar(orgId), eq(hrHolidayCalendars.id, id)))
        .returning()
      return row ?? null
    },

    async softDeleteHolidayCalendar(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrHolidayCalendar | null> {
      const [row] = await exec(tx)
        .update(hrHolidayCalendars)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(aliveCalendar(orgId), eq(hrHolidayCalendars.id, id)))
        .returning()
      return row ?? null
    },

    /** Holidays still using a calendar — the delete guard reads this. */
    async countHolidaysInCalendar(
      orgId: string,
      calendarId: string,
      tx?: Tx
    ): Promise<number> {
      return countRows(
        exec(tx),
        hrHolidays,
        and(
          aliveHoliday(orgId),
          eq(hrHolidays.calendarId, calendarId)
        )
      )
    },

    /* ------------------------------------------------------------ holiday */

    async insertHoliday(
      orgId: string,
      values: Omit<NewHrHoliday, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrHoliday> {
      const [row] = await exec(tx)
        .insert(hrHolidays)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Holiday insert returned no row")
      return row
    },

    async findHolidayById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrHoliday | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrHolidays)
        .where(and(aliveHoliday(orgId), eq(hrHolidays.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    async findHolidayByCalendarDate(
      orgId: string,
      calendarId: string,
      date: string,
      tx?: Tx
    ): Promise<HrHoliday | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrHolidays)
        .where(
          and(
            aliveHoliday(orgId),
            eq(hrHolidays.calendarId, calendarId),
            eq(hrHolidays.date, date)
          )
        )
        .limit(1)
      return row ?? null
    },

    /**
     * R6 input: holidays on one date in ACTIVE calendars of this org.
     * The service resolves the day type from these rows.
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
            aliveHoliday(orgId),
            eq(hrHolidays.date, date),
            eq(hrHolidayCalendars.status, "ACTIVE"),
            isNull(hrHolidayCalendars.deletedAt)
          )
        )
    },

    async listHolidays(
      orgId: string,
      filters: HolidayListFilters,
      tx?: Tx
    ): Promise<{ rows: HrHoliday[]; total: number }> {
      const search = filters.search
        ? (() => {
            const pattern = `%${escapeLike(filters.search as string)}%`
            return or(
              ilike(hrHolidays.nameEn, pattern),
              ilike(hrHolidays.nameAr, pattern)
            )
          })()
        : undefined
      const where = and(
        aliveHoliday(orgId),
        filters.calendarId
          ? eq(hrHolidays.calendarId, filters.calendarId)
          : undefined,
        filters.dateFrom ? gte(hrHolidays.date, filters.dateFrom) : undefined,
        filters.dateTo ? lte(hrHolidays.date, filters.dateTo) : undefined,
        search
      )
      const rows = await exec(tx)
        .select()
        .from(hrHolidays)
        .where(where)
        .orderBy(desc(hrHolidays.date), desc(hrHolidays.createdAt))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrHolidays)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    async updateHoliday(
      orgId: string,
      id: string,
      patch: HolidayPatch,
      tx?: Tx
    ): Promise<HrHoliday | null> {
      const [row] = await exec(tx)
        .update(hrHolidays)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(aliveHoliday(orgId), eq(hrHolidays.id, id)))
        .returning()
      return row ?? null
    },

    async softDeleteHoliday(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrHoliday | null> {
      const [row] = await exec(tx)
        .update(hrHolidays)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(aliveHoliday(orgId), eq(hrHolidays.id, id)))
        .returning()
      return row ?? null
    },

    /* ------------------------------------------------------------ overtime rule */

    async insertOvertimeRule(
      orgId: string,
      values: Omit<NewHrOvertimeRule, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrOvertimeRule> {
      const [row] = await exec(tx)
        .insert(hrOvertimeRules)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Overtime rule insert returned no row")
      return row
    },

    async findOvertimeRuleById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<HrOvertimeRule | null> {
      const baseQuery = exec(tx)
        .select()
        .from(hrOvertimeRules)
        .where(and(aliveRule(orgId), eq(hrOvertimeRules.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    /** The rule in force for a day type on a work date (R4). */
    async findOvertimeRuleInForce(
      orgId: string,
      dayType: AttendanceDayType,
      workDate: string,
      tx?: Tx
    ): Promise<HrOvertimeRule | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrOvertimeRules)
        .where(
          and(
            aliveRule(orgId),
            eq(hrOvertimeRules.dayType, dayType),
            lte(hrOvertimeRules.effectiveFrom, workDate),
            or(
              isNull(hrOvertimeRules.effectiveTo),
              gte(hrOvertimeRules.effectiveTo, workDate)
            )
          )
        )
        .orderBy(desc(hrOvertimeRules.effectiveFrom))
        .limit(1)
      return row ?? null
    },

    /** Any rule for this day type overlapping the given range. */
    async findOverlappingOvertimeRule(
      orgId: string,
      dayType: AttendanceDayType,
      effectiveFrom: string,
      effectiveTo: string | null,
      excludeId?: string,
      tx?: Tx
    ): Promise<HrOvertimeRule | null> {
      const to = effectiveTo ?? "9999-12-31"
      const [row] = await exec(tx)
        .select()
        .from(hrOvertimeRules)
        .where(
          and(
            aliveRule(orgId),
            eq(hrOvertimeRules.dayType, dayType),
            lte(hrOvertimeRules.effectiveFrom, to),
            or(
              isNull(hrOvertimeRules.effectiveTo),
              gte(hrOvertimeRules.effectiveTo, effectiveFrom)
            ),
            excludeId ? ne(hrOvertimeRules.id, excludeId) : undefined
          )
        )
        .limit(1)
      return row ?? null
    },

    async listOvertimeRules(
      orgId: string,
      filters: OvertimeRuleListFilters,
      tx?: Tx
    ): Promise<{ rows: HrOvertimeRule[]; total: number }> {
      const where = and(
        aliveRule(orgId),
        filters.dayType
          ? eq(hrOvertimeRules.dayType, filters.dayType)
          : undefined,
        filters.effectiveOn
          ? and(
              lte(hrOvertimeRules.effectiveFrom, filters.effectiveOn),
              or(
                isNull(hrOvertimeRules.effectiveTo),
                gte(hrOvertimeRules.effectiveTo, filters.effectiveOn)
              )
            )
          : undefined
      )
      const rows = await exec(tx)
        .select()
        .from(hrOvertimeRules)
        .where(where)
        .orderBy(desc(hrOvertimeRules.createdAt), desc(hrOvertimeRules.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(hrOvertimeRules)
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    async updateOvertimeRule(
      orgId: string,
      id: string,
      patch: OvertimeRulePatch,
      tx?: Tx
    ): Promise<HrOvertimeRule | null> {
      const [row] = await exec(tx)
        .update(hrOvertimeRules)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(aliveRule(orgId), eq(hrOvertimeRules.id, id)))
        .returning()
      return row ?? null
    },

    async softDeleteOvertimeRule(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrOvertimeRule | null> {
      const [row] = await exec(tx)
        .update(hrOvertimeRules)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(aliveRule(orgId), eq(hrOvertimeRules.id, id)))
        .returning()
      return row ?? null
    },
    /* ------------------------------------------------- HR reports (#476) */

    /**
     * Absence derivation inputs for a bounded period (D-REP-10):
     * shift assignments overlapping the period joined to their shift
     * (weekly-off days) and employee (department, HR branch, status,
     * hire/termination dates), attendance records inside the period
     * (work date + late minutes only), and active-calendar holiday
     * dates inside the period (the findHolidaysOnDate rule: any
     * ACTIVE calendar of the organization). All reads are
     * organization-scoped and scope/filter restricted; the caller
     * bounds the period to 92 days.
     */
    async listAbsenceInputsForReport(
      orgId: string,
      filter: AttendanceReportFilter,
      tx?: Tx
    ): Promise<AttendanceAbsenceInputs> {
      if (filter.employeeIds !== null && filter.employeeIds.length === 0) {
        return { assignments: [], records: [], holidayDates: [] }
      }
      const employeeScope = and(
        filter.employeeIds !== null
          ? inArray(hrEmployees.id, [...filter.employeeIds])
          : undefined,
        filter.departmentId
          ? eq(hrEmployees.departmentId, filter.departmentId)
          : undefined,
        filter.branchId ? eq(hrEmployees.branchId, filter.branchId) : undefined
      )
      const assignments = await exec(tx)
        .select({
          employeeId: hrShiftAssignments.employeeId,
          departmentId: hrEmployees.departmentId,
          branchId: hrEmployees.branchId,
          status: hrEmployees.status,
          hireDate: hrEmployees.hireDate,
          terminationDate: hrEmployees.terminationDate,
          weeklyOffDays: hrShifts.weeklyOffDays,
          effectiveFrom: hrShiftAssignments.effectiveFrom,
          effectiveTo: hrShiftAssignments.effectiveTo,
        })
        .from(hrShiftAssignments)
        .innerJoin(
          hrShifts,
          and(
            eq(hrShifts.orgId, orgId),
            eq(hrShifts.id, hrShiftAssignments.shiftId),
            isNull(hrShifts.deletedAt)
          )
        )
        .innerJoin(
          hrEmployees,
          and(
            aliveEmployee(orgId),
            eq(hrEmployees.id, hrShiftAssignments.employeeId)
          )
        )
        .where(
          and(
            aliveAssignment(orgId),
            lte(hrShiftAssignments.effectiveFrom, filter.to),
            or(
              isNull(hrShiftAssignments.effectiveTo),
              gte(hrShiftAssignments.effectiveTo, filter.from)
            ),
            employeeScope
          )
        )
      const records = await exec(tx)
        .select({
          employeeId: hrAttendanceRecords.employeeId,
          workDate: hrAttendanceRecords.workDate,
          lateMinutes: hrAttendanceRecords.lateMinutes,
        })
        .from(hrAttendanceRecords)
        .innerJoin(
          hrEmployees,
          and(
            aliveEmployee(orgId),
            eq(hrEmployees.id, hrAttendanceRecords.employeeId)
          )
        )
        .where(
          and(
            aliveRecord(orgId),
            gte(hrAttendanceRecords.workDate, filter.from),
            lte(hrAttendanceRecords.workDate, filter.to),
            employeeScope
          )
        )
      const holidays = await exec(tx)
        .select({ date: hrHolidays.date })
        .from(hrHolidays)
        .innerJoin(
          hrHolidayCalendars,
          and(
            eq(hrHolidayCalendars.orgId, orgId),
            eq(hrHolidays.calendarId, hrHolidayCalendars.id)
          )
        )
        .where(
          and(
            aliveHoliday(orgId),
            gte(hrHolidays.date, filter.from),
            lte(hrHolidays.date, filter.to),
            eq(hrHolidayCalendars.status, "ACTIVE"),
            isNull(hrHolidayCalendars.deletedAt)
          )
        )
      return {
        assignments: assignments.map((row) => ({
          ...row,
          weeklyOffDays: row.weeklyOffDays ?? [],
        })),
        // late_minutes is nullable; the report input is not — an
        // uncomputed lateness counts as 0 late minutes.
        records: records.map((row) => ({
          ...row,
          lateMinutes: row.lateMinutes ?? 0,
        })),
        holidayDates: [...new Set(holidays.map((row) => row.date))],
      }
    },

  }
}

export type AttendanceRepository = ReturnType<typeof createAttendanceRepository>

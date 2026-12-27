import { randomUUID } from "node:crypto"
import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm"
import {
  hrAttendanceRecords,
  hrEmployees,
  hrHolidayCalendars,
  hrHolidays,
  hrLeaveLedger,
  hrLeaveTypes,
  hrShiftAssignments,
  hrShifts,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  type TestApp,
} from "../../test-support/index.js"

/**
 * HR-trio EXPLAIN evidence (dashboard SPEC 10, issue #220).
 *
 * The three HR widgets (hr_headcount / hr_absence / hr_leave_liability)
 * were consistently the slowest lines in the parallel-load harness
 * (three-run set on #220), and the index-coverage code read predicted
 * heap reads on the org-wide report shapes. This test seeds
 * harness-scale HR data in the CI test database and logs
 * EXPLAIN (ANALYZE, BUFFERS) plans for the five query shapes behind
 * those widgets, so the prediction is checked against real plans
 * instead of asserted from code.
 *
 * The query builders below hand-mirror the repository queries
 * (aggregateHeadcountForReport in employee.repository.ts,
 * listAbsenceInputsForReport in attendance.repository.ts,
 * aggregateLeaveLiabilityForReport in leave.repository.ts) with the
 * org-wide dashboard filter: no employee/department/branch narrowing.
 * They are mirrors, not imports, because the repositories execute
 * immediately and expose no query object to explain. If a repository
 * query changes shape, this mirror must change with it.
 *
 * Plans are evidence, not a budget: the test asserts only that every
 * plan came back. No index is created here; candidate indexes stay
 * proposals on #220 until a plan proves one is needed.
 */
const EMPLOYEES = 300
const DEPARTMENTS = 10
const BRANCHES = 5
const ATTENDANCE_DAYS = 60
const LEAVE_TYPES = 3
const LEDGER_MONTHS = 12
const FROM = "2026-11-01"
const TO = "2026-11-30"
const AS_OF = "2026-12-31"

const chunk = <T,>(rows: T[], size = 1000): T[][] => {
  const out: T[][] = []
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size))
  return out
}

const day = (base: string, offset: number) => {
  const d = new Date(`${base}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + offset)
  return d.toISOString().slice(0, 10)
}

describe("dashboard HR widget query plans (EXPLAIN evidence)", { timeout: 300_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  it("logs EXPLAIN plans for the HR report query shapes at harness scale", async () => {
    const { org } = await createUserWithOrganization(t.app)
    const orgId = org.id
    const departmentIds = Array.from({ length: DEPARTMENTS }, () => randomUUID())
    const branchIds = Array.from({ length: BRANCHES }, () => randomUUID())

    const employees = Array.from({ length: EMPLOYEES }, (_, i) => ({
      id: randomUUID(),
      orgId,
      code: `EXP-${i}`,
      status: i % 10 === 9 ? "ON_LEAVE" : "ACTIVE",
      firstNameEn: "Explain",
      lastNameEn: `Employee${i}`,
      firstNameAr: "شرح",
      lastNameAr: `موظف${i}`,
      hireDate: "2024-01-01",
      departmentId: departmentIds[i % DEPARTMENTS]!,
      branchId: branchIds[i % BRANCHES]!,
    }))
    for (const rows of chunk(employees)) await db.insert(hrEmployees).values(rows)

    const shiftId = randomUUID()
    await db.insert(hrShifts).values({
      id: shiftId,
      orgId,
      code: "EXP-SHIFT",
      status: "ACTIVE",
      nameEn: "Explain shift",
      nameAr: "وردية",
      startTime: "09:00",
      endTime: "17:00",
      weeklyOffDays: [5, 6],
    })
    const assignments = employees.map((e) => ({
      id: randomUUID(),
      orgId,
      employeeId: e.id,
      shiftId,
      effectiveFrom: "2026-01-01",
      effectiveTo: null,
    }))
    for (const rows of chunk(assignments)) {
      await db.insert(hrShiftAssignments).values(rows)
    }

    const records = employees.flatMap((e) =>
      Array.from({ length: ATTENDANCE_DAYS }, (_, d) => {
        const workDate = day("2026-10-15", d)
        return {
          id: randomUUID(),
          orgId,
          employeeId: e.id,
          workDate,
          checkInAt: new Date(`${workDate}T09:00:00Z`),
          checkOutAt: new Date(`${workDate}T17:00:00Z`),
          source: "WEB",
          status: "CLOSED",
          shiftId,
          lateMinutes: d % 7,
        }
      })
    )
    for (const rows of chunk(records)) {
      await db.insert(hrAttendanceRecords).values(rows)
    }

    const leaveTypes = Array.from({ length: LEAVE_TYPES }, (_, i) => ({
      id: randomUUID(),
      orgId,
      code: `EXP-LEAVE-${i}`,
      status: "ACTIVE",
      nameEn: `Explain leave ${i}`,
      nameAr: `إجازة ${i}`,
      paid: true,
    }))
    await db.insert(hrLeaveTypes).values(leaveTypes)
    const ledger = employees.flatMap((e) =>
      leaveTypes.flatMap((type) =>
        Array.from({ length: LEDGER_MONTHS }, (_, m) => ({
          id: randomUUID(),
          orgId,
          employeeId: e.id,
          leaveTypeId: type.id,
          kind: m % 3 === 2 ? "USAGE" : "ACCRUAL",
          days: m % 3 === 2 ? "-1.00" : "1.75",
          reason: "explain seed",
          effectiveDate: day("2026-01-01", m * 30),
        }))
      )
    )
    for (const rows of chunk(ledger)) await db.insert(hrLeaveLedger).values(rows)

    const calendarId = randomUUID()
    await db.insert(hrHolidayCalendars).values({
      id: calendarId,
      orgId,
      code: "EXP-CAL",
      status: "ACTIVE",
      nameEn: "Explain calendar",
      nameAr: "تقويم",
    })
    await db.insert(hrHolidays).values(
      Array.from({ length: 20 }, (_, i) => ({
        id: randomUUID(),
        orgId,
        calendarId,
        date: day("2026-01-01", i * 18),
        nameEn: `Holiday ${i}`,
        nameAr: `عطلة ${i}`,
        paid: true,
      }))
    )

    // Fresh stats so the planner sees the seeded scale, as it would
    // after autovacuum on a real org.
    for (const table of [
      "hr_employees",
      "hr_shift_assignments",
      "hr_attendance_records",
      "hr_leave_ledger",
      "hr_leave_types",
      "hr_holidays",
    ]) {
      await db.execute(sql.raw(`ANALYZE ${table}`))
    }

    const aliveEmployee = and(
      eq(hrEmployees.orgId, orgId),
      isNull(hrEmployees.deletedAt)
    )

    const queries = [
      {
        label: "hr_headcount aggregateHeadcount",
        query: db
          .select({
            departmentId: hrEmployees.departmentId,
            branchId: hrEmployees.branchId,
            status: hrEmployees.status,
            count: sql<number>`count(*)::int`,
          })
          .from(hrEmployees)
          .where(
            and(
              aliveEmployee,
              inArray(hrEmployees.status, ["ACTIVE", "ON_LEAVE", "SUSPENDED"])
            )
          )
          .groupBy(
            hrEmployees.departmentId,
            hrEmployees.branchId,
            hrEmployees.status
          ),
      },
      {
        label: "hr_absence assignments",
        query: db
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
            and(aliveEmployee, eq(hrEmployees.id, hrShiftAssignments.employeeId))
          )
          .where(
            and(
              eq(hrShiftAssignments.orgId, orgId),
              isNull(hrShiftAssignments.deletedAt),
              lte(hrShiftAssignments.effectiveFrom, TO),
              or(
                isNull(hrShiftAssignments.effectiveTo),
                gte(hrShiftAssignments.effectiveTo, FROM)
              )
            )
          ),
      },
      {
        label: "hr_absence records",
        query: db
          .select({
            employeeId: hrAttendanceRecords.employeeId,
            workDate: hrAttendanceRecords.workDate,
            lateMinutes: hrAttendanceRecords.lateMinutes,
          })
          .from(hrAttendanceRecords)
          .innerJoin(
            hrEmployees,
            and(aliveEmployee, eq(hrEmployees.id, hrAttendanceRecords.employeeId))
          )
          .where(
            and(
              eq(hrAttendanceRecords.orgId, orgId),
              isNull(hrAttendanceRecords.deletedAt),
              gte(hrAttendanceRecords.workDate, FROM),
              lte(hrAttendanceRecords.workDate, TO)
            )
          ),
      },
      {
        label: "hr_absence holidays",
        query: db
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
              eq(hrHolidays.orgId, orgId),
              isNull(hrHolidays.deletedAt),
              gte(hrHolidays.date, FROM),
              lte(hrHolidays.date, TO),
              eq(hrHolidayCalendars.status, "ACTIVE"),
              isNull(hrHolidayCalendars.deletedAt)
            )
          ),
      },
      {
        label: "hr_leave_liability aggregateLeaveLiability",
        query: db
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
              eq(hrLeaveTypes.orgId, orgId),
              isNull(hrLeaveTypes.deletedAt),
              eq(hrLeaveTypes.id, hrLeaveLedger.leaveTypeId),
              eq(hrLeaveTypes.status, "ACTIVE")
            )
          )
          .innerJoin(
            hrEmployees,
            and(
              aliveEmployee,
              eq(hrEmployees.id, hrLeaveLedger.employeeId),
              inArray(hrEmployees.status, ["ACTIVE", "ON_LEAVE", "SUSPENDED"])
            )
          )
          .where(
            and(
              eq(hrLeaveLedger.orgId, orgId),
              lte(hrLeaveLedger.effectiveDate, AS_OF)
            )
          )
          .groupBy(
            hrLeaveLedger.employeeId,
            hrEmployees.departmentId,
            hrLeaveLedger.leaveTypeId,
            hrLeaveTypes.nameEn,
            hrLeaveTypes.nameAr,
            hrLeaveLedger.kind
          ),
      },
    ]

    console.log(
      `[dashboard-hr-explain] ${JSON.stringify({
        seeded: {
          employees: employees.length,
          assignments: assignments.length,
          attendanceRecords: records.length,
          leaveLedger: ledger.length,
          leaveTypes: leaveTypes.length,
          holidays: 20,
        },
        filter: { from: FROM, to: TO, asOf: AS_OF, scope: "org-wide" },
      })}`
    )

    for (const { label, query } of queries) {
      const { sql: text, params } = query.toSQL()
      // Params here are test-controlled literals (org uuid, dates,
      // status enums); inline them escaped so EXPLAIN sees the exact
      // statement shape the repository sends.
      const inlined = text.replace(/\$(\d+)/g, (_, n: string) => {
        const value = params[Number(n) - 1]
        return `'${String(value).replaceAll("'", "''")}'`
      })
      const result = (await db.execute(
        sql.raw(`EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) ${inlined}`)
      )) as unknown as
        | { rows?: Record<string, unknown>[] }
        | Record<string, unknown>[]
      const rows = Array.isArray(result) ? result : (result.rows ?? [])
      const plan = rows
        .map((row) => String(Object.values(row)[0] ?? ""))
        .join("\n")
      console.log(`[dashboard-hr-explain] ${label}\n${plan}`)
      expect(plan.length, `${label} plan`).toBeGreaterThan(0)
      expect(plan, `${label} plan`).toContain("Planning Time")
    }
  })
})

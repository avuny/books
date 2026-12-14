import { sql } from "drizzle-orm"
import {
    check,
    date,
    index,
    integer,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    ATTENDANCE_MINUTES_MIN,
    ATTENDANCE_RECORD_STATUSES,
    ATTENDANCE_SOURCES,
} from "@avuny/contracts/attendance"
import {
    pk,
    softDelete,
    timestamps,
    timestamptz,
} from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const recordStatusList = sql.raw(
    ATTENDANCE_RECORD_STATUSES.map((s) => `'${s}'`).join(", ")
)
const sourceList = sql.raw(
    ATTENDANCE_SOURCES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_ATTENDANCE_RECORDS: one record per employee per work date
 * (HR 03, #466).
 *
 * Flow: Created OPEN at check-in (web or mobile manual clocking,
 * D-HR-5); becomes CLOSED at check-out, when the computed fields
 * (late / early / worked / overtime minutes) are stored from the
 * shift in force on that date, so later shift edits do not change
 * history (SPEC §4 R2). A CLOSED record changes only through an
 * approved correction, which moves it to CORRECTED and keeps the
 * original values (SPEC §4 R3, H8). Records are corrected, never
 * deleted (soft delete exists only for the standard delete path).
 *
 * Integrity:
 *  - ux_hr_attendance_record_org_id (org_id, id) is the composite FK
 *    target for the attendance corrections that reference a record.
 *  - employee_id is a SOFT reference to hr_employees.id: a plain uuid
 *    with NO foreign key. The owning service validates that the
 *    employee exists in the same organization; a missing employee is a
 *    service-layer error, never a DB failure (D-EMP-1).
 *  - shift_id is the shift in force on the work date, snapshotted at
 *    close: a SOFT reference to hr_shifts.id, a plain uuid with NO
 *    foreign key (D-EMP-1). Null while the record is OPEN.
 *  - work_date is a business-day date (YYYY-MM-DD, H3: the
 *    organization time zone decides the work date, never UTC — SPEC
 *    §4 R1).
 *  - source is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum. WEB / MOBILE are the clock-in channels;
 *    MANUAL rows come from manager-entered corrections and IMPORT rows
 *    from the import-export platform (D-HR-5).
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - The computed minute fields are null while the record is OPEN and
 *    stored at close (R2); each is >= 0 when set.
 *  - Indexes cover the list filters (org_id, status), the monthly
 *    timesheet lookup (org_id, employee_id, work_date) and the list
 *    ordering (org_id, created_at).
 *
 * Not expressible here:
 *  - A second open check-in for one employee and date is refused with
 *    HR_ATTENDANCE_ALREADY_CHECKED_IN, 409 (SPEC §4 R5, service rule).
 *  - A check-out at or before the check-in is refused with
 *    HR_ATTENDANCE_CHECK_OUT_BEFORE_CHECK_IN, 422 (service rule).
 *  - The OPEN -> CLOSED -> CORRECTED transitions and the
 *    correction-only path out of CLOSED are service-enforced (R3).
 *  - Scope (own / direct reports / all, AC4) is applied in the
 *    service, never here.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrAttendanceRecords = pgTable(
    "hr_attendance_records",
    {
        id: pk(),
        orgId: orgRef(),
        employeeId: uuid("employee_id").notNull(),
        workDate: date("work_date").notNull(),
        checkInAt: timestamptz("check_in_at").notNull(),
        checkOutAt: timestamptz("check_out_at"),
        source: text("source").notNull().default("WEB"),
        status: text("status").notNull().default("OPEN"),
        shiftId: uuid("shift_id"),
        lateMinutes: integer("late_minutes"),
        earlyMinutes: integer("early_minutes"),
        workedMinutes: integer("worked_minutes"),
        overtimeMinutes: integer("overtime_minutes"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_attendance_record_org_id").on(t.orgId, t.id),
        index("ix_hr_attendance_record_org_status").on(t.orgId, t.status),
        index("ix_hr_attendance_record_org_employee_date").on(
            t.orgId,
            t.employeeId,
            t.workDate
        ),
        index("ix_hr_attendance_record_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_attendance_record_status",
            sql`${t.status} IN (${recordStatusList})`
        ),
        check(
            "ck_hr_attendance_record_source",
            sql`${t.source} IN (${sourceList})`
        ),
        check(
            "ck_hr_attendance_record_late_minutes",
            sql`${t.lateMinutes} IS NULL OR ${t.lateMinutes} >= ${sql.raw(String(ATTENDANCE_MINUTES_MIN))}`
        ),
        check(
            "ck_hr_attendance_record_early_minutes",
            sql`${t.earlyMinutes} IS NULL OR ${t.earlyMinutes} >= ${sql.raw(String(ATTENDANCE_MINUTES_MIN))}`
        ),
        check(
            "ck_hr_attendance_record_worked_minutes",
            sql`${t.workedMinutes} IS NULL OR ${t.workedMinutes} >= ${sql.raw(String(ATTENDANCE_MINUTES_MIN))}`
        ),
        check(
            "ck_hr_attendance_record_overtime_minutes",
            sql`${t.overtimeMinutes} IS NULL OR ${t.overtimeMinutes} >= ${sql.raw(String(ATTENDANCE_MINUTES_MIN))}`
        ),
    ]
)
export type HrAttendanceRecord = typeof hrAttendanceRecords.$inferSelect
export type NewHrAttendanceRecord = typeof hrAttendanceRecords.$inferInsert

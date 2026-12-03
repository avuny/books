import { sql } from "drizzle-orm"
import {
    boolean,
    check,
    index,
    integer,
    pgTable,
    text,
    unique,
} from "drizzle-orm/pg-core"
import {
    ATTENDANCE_MINUTES_MIN,
    ATTENDANCE_MINUTES_PER_DAY,
    ATTENDANCE_NAME_MAX_LENGTH,
    ATTENDANCE_NAME_MIN_LENGTH,
    ATTENDANCE_SHIFT_CODE_MAX_LENGTH,
    ATTENDANCE_SHIFT_CODE_MIN_LENGTH,
    ATTENDANCE_STATUSES,
} from "@avuny/contracts/attendance"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    ATTENDANCE_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_SHIFTS: one record per work shift of the organization (HR 03, #466).
 *
 * Flow: Created ACTIVE from the Shifts page (or API); moves
 * ACTIVE <-> INACTIVE through `update.status`. There is no DRAFT
 * status anywhere in attendance. Never hard-deleted in normal flows
 * (soft delete); delete is rejected while shift assignments still use
 * the shift (SPEC §4 R2, HR_SHIFT_REFERENCED).
 *
 * Integrity:
 *  - ux_hr_shift_org_id (org_id, id) is the composite FK target for
 *    the attendance child references.
 *  - ux_hr_shift_org_code (org_id, code) enforces the code's
 *    uniqueness per organization; the code is client-supplied.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - start_time / end_time are HH:mm text (contracts
 *    AttendanceTimeOfDaySchema). `end_time` at or before `start_time`
 *    means the shift crosses midnight, so `crosses_midnight` must be
 *    true then — enforced by the contracts superRefine and re-checked
 *    by the service after a patch, not by a DB CHECK (see below).
 *  - break_minutes / grace_minutes are whole minutes, 0..1440.
 *  - weekly_off_days is an integer array of weekday numbers
 *    (0 = Sunday … 6 = Saturday, matching `Date.getDay()`); the
 *    empty array is the default (no weekly day off).
 *  - Indexes cover the list filters (org_id, status) and the list
 *    ordering (org_id, created_at).
 *
 * Not expressible here:
 *  - The crosses-midnight rule (end_time <= start_time requires
 *    crosses_midnight) runs in the service after every write.
 *  - Weekly-off-day values (0..6, no repeats) are validated by the
 *    contracts schema; the DB stores the array as given.
 *  - The delete guard (SPEC R2: assignments still use the shift) is
 *    service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrShifts = pgTable(
    "hr_shifts",
    {
        id: pk(),
        orgId: orgRef(),
        code: text("code").notNull(),
        status: text("status").notNull().default("ACTIVE"),
        nameEn: text("name_en").notNull(),
        nameAr: text("name_ar").notNull(),
        startTime: text("start_time").notNull(),
        endTime: text("end_time").notNull(),
        breakMinutes: integer("break_minutes").notNull().default(0),
        graceMinutes: integer("grace_minutes").notNull().default(0),
        crossesMidnight: boolean("crosses_midnight").notNull().default(false),
        weeklyOffDays: integer("weekly_off_days")
            .array()
            .notNull()
            .default(sql`'{}'::integer[]`),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_shift_org_id").on(t.orgId, t.id),
        unique("ux_hr_shift_org_code").on(t.orgId, t.code),
        index("ix_hr_shift_org_status").on(t.orgId, t.status),
        index("ix_hr_shift_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_shift_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_shift_code_len",
            lengthBetween(
                t.code,
                ATTENDANCE_SHIFT_CODE_MIN_LENGTH,
                ATTENDANCE_SHIFT_CODE_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_shift_name_en_len",
            lengthBetween(
                t.nameEn,
                ATTENDANCE_NAME_MIN_LENGTH,
                ATTENDANCE_NAME_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_shift_name_ar_len",
            lengthBetween(
                t.nameAr,
                ATTENDANCE_NAME_MIN_LENGTH,
                ATTENDANCE_NAME_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_shift_break_minutes",
            sql`${t.breakMinutes} >= ${sql.raw(String(ATTENDANCE_MINUTES_MIN))} AND ${t.breakMinutes} <= ${sql.raw(String(ATTENDANCE_MINUTES_PER_DAY))}`
        ),
        check(
            "ck_hr_shift_grace_minutes",
            sql`${t.graceMinutes} >= ${sql.raw(String(ATTENDANCE_MINUTES_MIN))} AND ${t.graceMinutes} <= ${sql.raw(String(ATTENDANCE_MINUTES_PER_DAY))}`
        ),
    ]
)
export type HrShift = typeof hrShifts.$inferSelect
export type NewHrShift = typeof hrShifts.$inferInsert

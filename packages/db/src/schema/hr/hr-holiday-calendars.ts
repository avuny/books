import { sql } from "drizzle-orm"
import { check, index, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import {
    ATTENDANCE_HOLIDAY_CALENDAR_CODE_MAX_LENGTH,
    ATTENDANCE_HOLIDAY_CALENDAR_CODE_MIN_LENGTH,
    ATTENDANCE_NAME_MAX_LENGTH,
    ATTENDANCE_NAME_MIN_LENGTH,
    ATTENDANCE_STATUSES,
} from "@avuny/contracts/attendance"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    ATTENDANCE_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_HOLIDAY_CALENDARS: one record per holiday calendar of the
 * organization (HR 03, #466).
 *
 * Flow: Created ACTIVE from the Holidays page (or API); moves
 * ACTIVE <-> INACTIVE through `update.status`. There is no DRAFT
 * status anywhere in attendance. Never hard-deleted in normal flows
 * (soft delete); delete is rejected while holidays still use the
 * calendar (HR_HOLIDAY_CALENDAR_REFERENCED).
 *
 * Integrity:
 *  - ux_hr_holiday_calendar_org_id (org_id, id) is the composite FK
 *    target for the holidays that belong to a calendar.
 *  - ux_hr_holiday_calendar_org_code (org_id, code) enforces the
 *    code's uniqueness per organization; the code is client-supplied.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - branch_id is a SOFT reference to hr_branches.id: a plain uuid
 *    with NO foreign key. Null means the calendar applies to the
 *    whole organization; set it to assign the calendar to one branch.
 *    The owning service validates that the branch exists in the same
 *    organization (D-EMP-1).
 *  - Indexes cover the list filters (org_id, status), the branch's
 *    calendars (org_id, branch_id) and the list ordering
 *    (org_id, created_at).
 *
 * Not expressible here:
 *  - The delete guard (holidays still use the calendar) is
 *    service-enforced.
 *  - Holiday and weekly-off handling is resolved by one function used
 *    by attendance, leave and payroll (SPEC §4 R6); the function lives
 *    in the attendance server module, not here.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrHolidayCalendars = pgTable(
    "hr_holiday_calendars",
    {
        id: pk(),
        orgId: orgRef(),
        code: text("code").notNull(),
        status: text("status").notNull().default("ACTIVE"),
        nameEn: text("name_en").notNull(),
        nameAr: text("name_ar").notNull(),
        branchId: uuid("branch_id"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_holiday_calendar_org_id").on(t.orgId, t.id),
        unique("ux_hr_holiday_calendar_org_code").on(t.orgId, t.code),
        index("ix_hr_holiday_calendar_org_status").on(t.orgId, t.status),
        index("ix_hr_holiday_calendar_org_branch").on(t.orgId, t.branchId),
        index("ix_hr_holiday_calendar_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_holiday_calendar_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_holiday_calendar_code_len",
            lengthBetween(
                t.code,
                ATTENDANCE_HOLIDAY_CALENDAR_CODE_MIN_LENGTH,
                ATTENDANCE_HOLIDAY_CALENDAR_CODE_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_holiday_calendar_name_en_len",
            lengthBetween(
                t.nameEn,
                ATTENDANCE_NAME_MIN_LENGTH,
                ATTENDANCE_NAME_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_holiday_calendar_name_ar_len",
            lengthBetween(
                t.nameAr,
                ATTENDANCE_NAME_MIN_LENGTH,
                ATTENDANCE_NAME_MAX_LENGTH
            )
        ),
    ]
)
export type HrHolidayCalendar = typeof hrHolidayCalendars.$inferSelect
export type NewHrHolidayCalendar = typeof hrHolidayCalendars.$inferInsert

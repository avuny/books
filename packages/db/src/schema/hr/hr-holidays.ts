import {
    boolean,
    check,
    date,
    index,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    ATTENDANCE_NAME_MAX_LENGTH,
    ATTENDANCE_NAME_MIN_LENGTH,
} from "@avuny/contracts/attendance"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

/**
 * HR_HOLIDAYS: one record per holiday date in a calendar (HR 03, #466).
 *
 * Flow: Created from the Holidays page (or API) with a date, a name
 * and a paid flag. `paid` marks a paid holiday, which leave and
 * payroll read through the shared holiday function (SPEC §4 R6).
 * Never hard-deleted in normal flows (soft delete).
 *
 * Integrity:
 *  - ux_hr_holiday_org_id (org_id, id) is the composite FK target for
 *    future HR children of a holiday row.
 *  - ux_hr_holiday_org_calendar_date (org_id, calendar_id, date)
 *    enforces one holiday per date per calendar; a second holiday on
 *    the same date in the same calendar is refused with
 *    HR_HOLIDAY_DATE_CONFLICT, 409.
 *  - calendar_id is a SOFT reference to hr_holiday_calendars.id: a
 *    plain uuid with NO foreign key. The owning service validates that
 *    the calendar exists in the same organization (D-EMP-1).
 *  - date is a business-day date (YYYY-MM-DD, H3: dates use the
 *    organization time zone, never UTC).
 *  - Indexes cover the calendar's holidays (org_id, calendar_id), the
 *    date lookup (org_id, date) and the list ordering
 *    (org_id, created_at).
 *
 * Not expressible here:
 *  - Holiday and weekly-off handling is resolved by one function used
 *    by attendance, leave and payroll (SPEC §4 R6); the function lives
 *    in the attendance server module, not here.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrHolidays = pgTable(
    "hr_holidays",
    {
        id: pk(),
        orgId: orgRef(),
        calendarId: uuid("calendar_id").notNull(),
        date: date("date").notNull(),
        nameEn: text("name_en").notNull(),
        nameAr: text("name_ar").notNull(),
        paid: boolean("paid").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_holiday_org_id").on(t.orgId, t.id),
        unique("ux_hr_holiday_org_calendar_date").on(
            t.orgId,
            t.calendarId,
            t.date
        ),
        index("ix_hr_holiday_org_calendar").on(t.orgId, t.calendarId),
        index("ix_hr_holiday_org_date").on(t.orgId, t.date),
        index("ix_hr_holiday_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_holiday_name_en_len",
            lengthBetween(
                t.nameEn,
                ATTENDANCE_NAME_MIN_LENGTH,
                ATTENDANCE_NAME_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_holiday_name_ar_len",
            lengthBetween(
                t.nameAr,
                ATTENDANCE_NAME_MIN_LENGTH,
                ATTENDANCE_NAME_MAX_LENGTH
            )
        ),
    ]
)
export type HrHoliday = typeof hrHolidays.$inferSelect
export type NewHrHoliday = typeof hrHolidays.$inferInsert

import { sql } from "drizzle-orm"
import {
    check,
    date,
    index,
    integer,
    numeric,
    pgTable,
    text,
    unique,
} from "drizzle-orm/pg-core"
import {
    ATTENDANCE_DAY_TYPES,
    ATTENDANCE_MINUTES_MIN,
    ATTENDANCE_OVERTIME_MULTIPLIER_MIN,
} from "@avuny/contracts/attendance"
import { pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const dayTypeList = sql.raw(
    ATTENDANCE_DAY_TYPES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_OVERTIME_RULES: one record per overtime rule set of the
 * organization (HR 03, #466).
 *
 * Flow: Created from the attendance settings (or API) with a day type,
 * a multiplier and caps, effective from a date; effective_to null
 * means the rule is open-ended. Overtime uses the rule set in force on
 * the work date (SPEC §4 R4). A change never rewrites history — it
 * ends the old rule and adds a new row. Never hard-deleted in normal
 * flows (soft delete).
 *
 * Integrity:
 *  - ux_hr_overtime_rule_org_id (org_id, id) is the composite FK
 *    target for future HR children of a rule row.
 *  - day_type is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum: WORKDAY, WEEKLY_OFF or HOLIDAY.
 *  - multiplier and caps are RULE DATA, not constants and not code
 *    (SPEC §4 R4, H9): the multiplier is a plain positive number and
 *    the caps are minutes (null = no cap). No statutory figure appears
 *    here or in any test used as truth. The multiplier is stored as
 *    numeric(10, 4) — exact decimal, never a float — and Drizzle
 *    returns it as a string, so the server mapper parses it to a
 *    number (the contracts DTO is `z.number()`).
 *  - effective_from / effective_to are business-day dates (YYYY-MM-DD,
 *    H3: dates use the organization time zone, never UTC).
 *  - Indexes cover the rule-in-force lookup (org_id, day_type,
 *    effective_from) and the list ordering (org_id, created_at).
 *
 * Not expressible here:
 *  - Overlapping rules for one day type are refused with
 *    HR_OVERTIME_RULE_OVERLAP, 409 (service rule).
 *  - effective_to on or after effective_from is validated by the
 *    contracts schema and re-checked by the service after a patch.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrOvertimeRules = pgTable(
    "hr_overtime_rules",
    {
        id: pk(),
        orgId: orgRef(),
        dayType: text("day_type").notNull(),
        multiplier: numeric("multiplier", {
            precision: 10,
            scale: 4,
        }).notNull(),
        dailyCapMinutes: integer("daily_cap_minutes"),
        monthlyCapMinutes: integer("monthly_cap_minutes"),
        effectiveFrom: date("effective_from").notNull(),
        effectiveTo: date("effective_to"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_overtime_rule_org_id").on(t.orgId, t.id),
        index("ix_hr_overtime_rule_org_day_type_effective").on(
            t.orgId,
            t.dayType,
            t.effectiveFrom
        ),
        index("ix_hr_overtime_rule_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_overtime_rule_day_type",
            sql`${t.dayType} IN (${dayTypeList})`
        ),
        check(
            "ck_hr_overtime_rule_multiplier",
            sql`${t.multiplier} > ${sql.raw(String(ATTENDANCE_OVERTIME_MULTIPLIER_MIN))}`
        ),
        check(
            "ck_hr_overtime_rule_daily_cap_minutes",
            sql`${t.dailyCapMinutes} IS NULL OR ${t.dailyCapMinutes} >= ${sql.raw(String(ATTENDANCE_MINUTES_MIN))}`
        ),
        check(
            "ck_hr_overtime_rule_monthly_cap_minutes",
            sql`${t.monthlyCapMinutes} IS NULL OR ${t.monthlyCapMinutes} >= ${sql.raw(String(ATTENDANCE_MINUTES_MIN))}`
        ),
    ]
)
export type HrOvertimeRule = typeof hrOvertimeRules.$inferSelect
export type NewHrOvertimeRule = typeof hrOvertimeRules.$inferInsert

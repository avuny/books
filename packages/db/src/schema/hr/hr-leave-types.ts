import { sql } from "drizzle-orm"
import {
    boolean,
    check,
    index,
    integer,
    jsonb,
    pgTable,
    text,
    unique,
} from "drizzle-orm/pg-core"
import {
    LEAVE_ACCRUAL_RULE_REF_MAX_LENGTH,
    LEAVE_NAME_MAX_LENGTH,
    LEAVE_NAME_MIN_LENGTH,
    LEAVE_TYPE_CODE_MAX_LENGTH,
    LEAVE_TYPE_CODE_MIN_LENGTH,
    LEAVE_TYPE_STATUSES,
} from "@avuny/contracts/leave"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    LEAVE_TYPE_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * Carry-over rule for a leave type, stored as data (SPEC §3). The
 * modes and the cap unit are the contracts values
 * (LEAVE_CARRY_OVER_MODES; the cap is in integer half-day units, 1 =
 * half a day, 2 = one day): NONE carries nothing forward, CARRY_ALL
 * carries the whole remaining balance, CARRY_UP_TO_DAYS caps the
 * carried amount at `maxHalfUnits`. expiresAfterMonths, when set,
 * drops carried days that old. The shape is validated by the contracts
 * schema; the database stores it as JSONB.
 */
export type LeaveCarryOverRule = {
    mode: "NONE" | "CARRY_ALL" | "CARRY_UP_TO_DAYS"
    maxHalfUnits?: number
    expiresAfterMonths?: number
}

/**
 * Gender / tenure restriction for a leave type, stored as data
 * (SPEC §3). Every field is optional: an empty object means the type
 * applies to every employee. The value space (for example the gender
 * codes) is defined by the contracts schema, not here.
 */
export type LeaveTypeRestriction = {
    gender?: "MALE" | "FEMALE"
    minTenureMonths?: number
    maxTenureMonths?: number
}

/**
 * HR_LEAVE_TYPES: one record per leave type of the organization
 * (HR 04, #467).
 *
 * Flow: Created DRAFT from the Leave types page (or API); moves
 * DRAFT -> ACTIVE once the figures are confirmed, ACTIVE <->
 * INACTIVE through `update.status`. Statutory leave types are seeded
 * as DRAFT only and stay DRAFT until an accountant verifies the
 * figures and Khaled approves them (D-HR-8); no statutory type is
 * ever seeded with active figures, and this migration seeds no rows
 * at all. Never hard-deleted in normal flows (soft delete); delete
 * is rejected while policies or requests still use the type
 * (service rule).
 *
 * Integrity:
 *  - ux_hr_leave_type_org_id (org_id, id) is the composite FK target
 *    for the leave child references.
 *  - ux_hr_leave_type_org_code (org_id, code) enforces the code's
 *    uniqueness per organization; the code is client-supplied.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum. New types start DRAFT (D-HR-8).
 *  - name_en / name_ar are the bilingual display names (attendance
 *    precedent: hr_shifts); code is the stable identifier.
 *  - paid has no default: the caller states it explicitly.
 *  - accrual_rule_ref names the accrual rule the R6 job applies
 *    (for example a monthly rule code); null means the type does
 *    not accrue. It is a reference, not an enum.
 *  - carry_over_rule and restriction are JSONB data, not code
 *    (SPEC §3, H9): the carry-over rule carries its cap and expiry,
 *    the restriction carries gender / tenure / contract scope.
 *  - Indexes cover the list filters (org_id, status) and the list
 *    ordering (org_id, created_at).
 *
 * Not expressible here:
 *  - The DRAFT -> ACTIVE transition requires the accountant /
 *    Khaled approval (D-HR-8, service rule); the database cannot
 *    tell a statutory type from a company type.
 *  - The delete guard (policies or requests using the type) is
 *    service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrLeaveTypes = pgTable(
    "hr_leave_types",
    {
        id: pk(),
        orgId: orgRef(),
        code: text("code").notNull(),
        status: text("status").notNull().default("DRAFT"),
        nameEn: text("name_en").notNull(),
        nameAr: text("name_ar").notNull(),
        paid: boolean("paid").notNull(),
        requiresAttachment: boolean("requires_attachment")
            .notNull()
            .default(false),
        maxConsecutiveDays: integer("max_consecutive_days"),
        accrualRuleRef: text("accrual_rule_ref"),
        carryOverRule: jsonb("carry_over_rule")
            .$type<LeaveCarryOverRule>()
            .notNull()
            .default({ mode: "NONE" }),
        restriction: jsonb("restriction")
            .$type<LeaveTypeRestriction>()
            .notNull()
            .default({}),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_leave_type_org_id").on(t.orgId, t.id),
        unique("ux_hr_leave_type_org_code").on(t.orgId, t.code),
        index("ix_hr_leave_type_org_status").on(t.orgId, t.status),
        index("ix_hr_leave_type_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_leave_type_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_leave_type_code_len",
            lengthBetween(
                t.code,
                LEAVE_TYPE_CODE_MIN_LENGTH,
                LEAVE_TYPE_CODE_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_leave_type_name_en_len",
            lengthBetween(
                t.nameEn,
                LEAVE_NAME_MIN_LENGTH,
                LEAVE_NAME_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_leave_type_name_ar_len",
            lengthBetween(
                t.nameAr,
                LEAVE_NAME_MIN_LENGTH,
                LEAVE_NAME_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_leave_type_max_consecutive_days",
            sql`${t.maxConsecutiveDays} IS NULL OR ${t.maxConsecutiveDays} >= 1`
        ),
        check(
            "ck_hr_leave_type_accrual_rule_ref_len",
            lengthBetween(
                t.accrualRuleRef,
                1,
                LEAVE_ACCRUAL_RULE_REF_MAX_LENGTH
            )
        ),
    ]
)
export type HrLeaveType = typeof hrLeaveTypes.$inferSelect
export type NewHrLeaveType = typeof hrLeaveTypes.$inferInsert

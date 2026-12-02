import { sql } from "drizzle-orm"
import {
    bigint,
    check,
    index,
    integer,
    pgTable,
    text,
    unique,
} from "drizzle-orm/pg-core"
import {
    ORG_STRUCTURE_BAND_MIN,
    ORG_STRUCTURE_CODE_MAX_LENGTH,
    ORG_STRUCTURE_GRADE_RANK_MIN,
    ORG_STRUCTURE_NAME_MAX_LENGTH,
    ORG_STRUCTURE_STATUSES,
} from "@avuny/contracts/org-structure"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    ORG_STRUCTURE_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_GRADES: one record per grade of the organization (HR 02, #465).
 *
 * Flow: Created ACTIVE from the Positions screen's Grades tab (or
 * API); moves ACTIVE <-> INACTIVE through `update.status`. There is
 * no DRAFT status anywhere in org structure. Never hard-deleted in
 * normal flows (soft delete); delete is rejected while positions
 * still use the grade (SPEC §4 R2).
 *
 * Integrity:
 *  - ux_hr_grade_org_id (org_id, id) is the composite FK target for
 *    the org-structure child references.
 *  - ux_hr_grade_org_code (org_id, code) enforces the code's
 *    uniqueness per organization; the code is client-supplied.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - rank orders grades within the organization (1 = first).
 *  - salary_band_min / salary_band_max are money in minor units
 *    (bigint, mode "number"): optional, and min must not exceed max
 *    when both are set. They are SENSITIVE (H7 / D-ORG-10): stored
 *    as plain bigint, omitted from lists, null on read without
 *    `read_sensitive:hr_grade`, never logged. No field-encryption
 *    helper exists in the repo (D-EMP-2 / D-HR-3 fallback).
 *  - Indexes cover the list filters (org_id, status) and the list
 *    ordering (org_id, created_at).
 *
 * Not expressible here:
 *  - The delete guard (SPEC R2: positions using the grade) is
 *    service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrGrades = pgTable(
    "hr_grades",
    {
        id: pk(),
        orgId: orgRef(),
        code: text("code").notNull(),
        status: text("status").notNull().default("ACTIVE"),
        name: text("name").notNull(),
        rank: integer("rank").notNull(),
        salaryBandMin: bigint("salary_band_min", { mode: "number" }),
        salaryBandMax: bigint("salary_band_max", { mode: "number" }),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_grade_org_id").on(t.orgId, t.id),
        unique("ux_hr_grade_org_code").on(t.orgId, t.code),
        index("ix_hr_grade_org_status").on(t.orgId, t.status),
        index("ix_hr_grade_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_grade_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_grade_code_len",
            lengthBetween(t.code, 1, ORG_STRUCTURE_CODE_MAX_LENGTH)
        ),
        check(
            "ck_hr_grade_name_len",
            lengthBetween(t.name, 1, ORG_STRUCTURE_NAME_MAX_LENGTH)
        ),
        check(
            "ck_hr_grade_rank",
            sql`${t.rank} >= ${sql.raw(String(ORG_STRUCTURE_GRADE_RANK_MIN))}`
        ),
        check(
            "ck_hr_grade_salary_band_min",
            sql`${t.salaryBandMin} IS NULL OR ${t.salaryBandMin} >= ${sql.raw(String(ORG_STRUCTURE_BAND_MIN))}`
        ),
        check(
            "ck_hr_grade_salary_band_max",
            sql`${t.salaryBandMax} IS NULL OR ${t.salaryBandMax} >= ${sql.raw(String(ORG_STRUCTURE_BAND_MIN))}`
        ),
        check(
            "ck_hr_grade_salary_band_order",
            sql`${t.salaryBandMin} IS NULL OR ${t.salaryBandMax} IS NULL OR ${t.salaryBandMin} <= ${t.salaryBandMax}`
        ),
    ]
)
export type HrGrade = typeof hrGrades.$inferSelect
export type NewHrGrade = typeof hrGrades.$inferInsert

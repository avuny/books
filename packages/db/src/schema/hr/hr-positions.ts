import { sql } from "drizzle-orm"
import {
    check,
    index,
    integer,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    ORG_STRUCTURE_CODE_MAX_LENGTH,
    ORG_STRUCTURE_HEADCOUNT_MIN,
    ORG_STRUCTURE_STATUSES,
    ORG_STRUCTURE_TITLE_MAX_LENGTH,
} from "@avuny/contracts/org-structure"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    ORG_STRUCTURE_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_POSITIONS: one record per position (job title) of the
 * organization (HR 02, #465).
 *
 * Flow: Created ACTIVE from the Positions page (or API); moves
 * ACTIVE <-> INACTIVE through `update.status`. There is no DRAFT
 * status anywhere in org structure. Never hard-deleted in normal
 * flows (soft delete); delete is rejected while employees still hold
 * the position (SPEC §4 R2).
 *
 * Integrity:
 *  - ux_hr_position_org_id (org_id, id) is the composite FK target
 *    for the org-structure child references.
 *  - ux_hr_position_org_code (org_id, code) enforces the code's
 *    uniqueness per organization; the code is client-supplied.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - department_id / grade_id are SOFT references: plain uuids with
 *    NO foreign key into hr_departments / hr_grades. A supplied link
 *    must exist in this organization (service-layer error, never a
 *    DB failure).
 *  - headcount_planned is advice only (SPEC R3): exceeding it warns,
 *    never blocks. NULL means no headcount is planned.
 *  - Indexes cover the list filters (org_id, status), the R2 checks
 *    (org_id, department_id) / (org_id, grade_id) and the list
 *    ordering (org_id, created_at).
 *
 * Not expressible here:
 *  - The delete guard (SPEC R2: employees holding the position) is
 *    service-enforced.
 *  - The vacancy count (headcount_planned minus ACTIVE holders,
 *    floored at 0) is computed by the service at read time.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrPositions = pgTable(
    "hr_positions",
    {
        id: pk(),
        orgId: orgRef(),
        code: text("code").notNull(),
        status: text("status").notNull().default("ACTIVE"),
        titleEn: text("title_en").notNull(),
        titleAr: text("title_ar").notNull(),
        departmentId: uuid("department_id"),
        gradeId: uuid("grade_id"),
        headcountPlanned: integer("headcount_planned"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_position_org_id").on(t.orgId, t.id),
        unique("ux_hr_position_org_code").on(t.orgId, t.code),
        index("ix_hr_position_org_status").on(t.orgId, t.status),
        index("ix_hr_position_org_created").on(t.orgId, t.createdAt),
        index("ix_hr_position_org_department").on(t.orgId, t.departmentId),
        index("ix_hr_position_org_grade").on(t.orgId, t.gradeId),
        check(
            "ck_hr_position_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_position_code_len",
            lengthBetween(t.code, 1, ORG_STRUCTURE_CODE_MAX_LENGTH)
        ),
        check(
            "ck_hr_position_title_en_len",
            lengthBetween(t.titleEn, 1, ORG_STRUCTURE_TITLE_MAX_LENGTH)
        ),
        check(
            "ck_hr_position_title_ar_len",
            lengthBetween(t.titleAr, 1, ORG_STRUCTURE_TITLE_MAX_LENGTH)
        ),
        check(
            "ck_hr_position_headcount_planned",
            sql`${t.headcountPlanned} IS NULL OR ${t.headcountPlanned} >= ${sql.raw(String(ORG_STRUCTURE_HEADCOUNT_MIN))}`
        ),
    ]
)
export type HrPosition = typeof hrPositions.$inferSelect
export type NewHrPosition = typeof hrPositions.$inferInsert

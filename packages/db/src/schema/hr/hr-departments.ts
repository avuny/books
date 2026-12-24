import { sql } from "drizzle-orm"
import { check, index, jsonb, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import {
    ORG_STRUCTURE_CODE_MAX_LENGTH,
    ORG_STRUCTURE_NAME_MAX_LENGTH,
    ORG_STRUCTURE_STATUSES,
} from "@avuny/contracts/org-structure"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    ORG_STRUCTURE_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_DEPARTMENTS: one record per department or sub-department of the
 * organization (HR 02, #465).
 *
 * Flow: Created ACTIVE from the Departments page (or API); moves
 * ACTIVE <-> INACTIVE through `update.status`. There is no DRAFT
 * status anywhere in org structure. Never hard-deleted in normal
 * flows (soft delete); delete is rejected while the department is
 * still referenced (SPEC §4 R2).
 *
 * Integrity:
 *  - ux_hr_department_org_id (org_id, id) is the composite FK target
 *    for the org-structure child references.
 *  - ux_hr_department_org_code (org_id, code) enforces the code's
 *    uniqueness per organization; the code is client-supplied.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - parent_id is a SOFT self-reference: a plain uuid with NO foreign
 *    key into hr_departments. A cycle is a service-layer error
 *    (SPEC R1), checked inside the write transaction, never a DB
 *    failure.
 *  - head_employee_id is a SOFT reference: a plain uuid with NO
 *    foreign key into hr_employees. When a department head employee
 *    is terminated, the link is cleared (D-ORG-9, PROGRESS.md) — by
 *    the terminate path, not by this table.
 *  - Indexes cover the list filters (org_id, status), the org-chart
 *    walk (org_id, parent_id) and the list ordering
 *    (org_id, created_at).
 *
 * Not expressible here:
 *  - The parent cycle check (SPEC R1) runs in the service inside the
 *    write transaction.
 *  - The delete guard (SPEC R2: employees, positions or child
 *    departments still reference the row) is service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrDepartments = pgTable(
    "hr_departments",
    {
        id: pk(),
        orgId: orgRef(),
        code: text("code").notNull(),
        status: text("status").notNull().default("ACTIVE"),
        nameEn: text("name_en").notNull(),
        nameAr: text("name_ar").notNull(),
        /**
         * Translations of the name, keyed by locale (#1946 pilot). The English
         * base stays in `nameEn` until the pilot's second PR renames it; the map
         * holds the other locales only and is merged with the shared helper
         * (`mergeTranslationPatch`), never read-modify-written.
         */
        nameTranslations: jsonb("name_translations")
            .$type<Record<string, string>>()
            .notNull()
            .default({}),
        parentId: uuid("parent_id"),
        headEmployeeId: uuid("head_employee_id"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_department_org_id").on(t.orgId, t.id),
        unique("ux_hr_department_org_code").on(t.orgId, t.code),
        index("ix_hr_department_org_status").on(t.orgId, t.status),
        index("ix_hr_department_org_created").on(t.orgId, t.createdAt),
        index("ix_hr_department_org_parent").on(t.orgId, t.parentId),
        /**
         * Sort and search on the resolved Arabic name (#1946 pilot decision).
         * An expression index rather than a generated column: a generated
         * per-locale column would end `_ar`, which the i18n guard fails.
         */
        index("ix_hr_department_org_name_ar").on(
            t.orgId,
            sql`lower(coalesce(${t.nameTranslations}->>'ar', ${t.nameEn}))`
        ),
        check(
            "ck_hr_department_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_department_code_len",
            lengthBetween(t.code, 1, ORG_STRUCTURE_CODE_MAX_LENGTH)
        ),
        check(
            "ck_hr_department_name_en_len",
            lengthBetween(t.nameEn, 1, ORG_STRUCTURE_NAME_MAX_LENGTH)
        ),
        check(
            "ck_hr_department_name_ar_len",
            lengthBetween(t.nameAr, 1, ORG_STRUCTURE_NAME_MAX_LENGTH)
        ),
    ]
)
export type HrDepartment = typeof hrDepartments.$inferSelect
export type NewHrDepartment = typeof hrDepartments.$inferInsert

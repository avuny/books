import { sql } from "drizzle-orm"
import { check, index, pgTable, text, unique } from "drizzle-orm/pg-core"
import {
    ORG_STRUCTURE_ADDRESS_MAX_LENGTH,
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
 * HR_BRANCHES: one record per HR branch (work unit) of the
 * organization (HR 02, #465, D-HR-4: HR-only work units, they do not
 * replace warehouses).
 *
 * Flow: Created ACTIVE from the Departments screen's Branches tab (or
 * API); moves ACTIVE <-> INACTIVE through `update.status`. There is
 * no DRAFT status anywhere in org structure. Never hard-deleted in
 * normal flows (soft delete). Unlike departments, positions and
 * grades, a branch delete is NOT blocked by employees referencing it
 * (SPEC §4 R2 lists department, position and grade only — D-ORG-7):
 * the employee's branch_id is a soft reference and dangles, exactly
 * as the employee service already tolerates for unvalidated links
 * (D-EMP-1).
 *
 * Integrity:
 *  - ux_hr_branch_org_id (org_id, id) is the composite FK target for
 *    the org-structure child references.
 *  - ux_hr_branch_org_code (org_id, code) enforces the code's
 *    uniqueness per organization; the code is client-supplied.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - Indexes cover the list filters (org_id, status) and the list
 *    ordering (org_id, created_at).
 *
 * Not expressible here:
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrBranches = pgTable(
    "hr_branches",
    {
        id: pk(),
        orgId: orgRef(),
        code: text("code").notNull(),
        status: text("status").notNull().default("ACTIVE"),
        name: text("name").notNull(),
        address: text("address"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_branch_org_id").on(t.orgId, t.id),
        unique("ux_hr_branch_org_code").on(t.orgId, t.code),
        index("ix_hr_branch_org_status").on(t.orgId, t.status),
        index("ix_hr_branch_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_branch_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_branch_code_len",
            lengthBetween(t.code, 1, ORG_STRUCTURE_CODE_MAX_LENGTH)
        ),
        check(
            "ck_hr_branch_name_len",
            lengthBetween(t.name, 1, ORG_STRUCTURE_NAME_MAX_LENGTH)
        ),
        check(
            "ck_hr_branch_address_len",
            lengthBetween(t.address, 0, ORG_STRUCTURE_ADDRESS_MAX_LENGTH)
        ),
    ]
)
export type HrBranch = typeof hrBranches.$inferSelect
export type NewHrBranch = typeof hrBranches.$inferInsert

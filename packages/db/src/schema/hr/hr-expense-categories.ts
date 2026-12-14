import { sql } from "drizzle-orm"
import {
    bigint,
    boolean,
    check,
    index,
    pgTable,
    text,
    unique,
} from "drizzle-orm/pg-core"
import {
    EXPENSE_CATEGORY_CODE_MAX_LENGTH,
    EXPENSE_CATEGORY_CODE_MIN_LENGTH,
    EXPENSE_CATEGORY_STATUSES,
    EXPENSE_MAPPING_KEY_MAX_LENGTH,
    EXPENSE_NAME_MAX_LENGTH,
    EXPENSE_NAME_MIN_LENGTH,
} from "@avuny/contracts/expenses"
import {
    lengthBetween,
    pk,
    softDelete,
    timestamps,
} from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    EXPENSE_CATEGORY_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_EXPENSE_CATEGORIES: one record per expense category (HR 07, #470).
 *
 * Flow: Categories are seeded empty and set by the organization
 * (D-HR-15, APPROVED 2026-12-01); a new category starts DRAFT
 * (D-HR-8: no statutory figure is ever activated) and becomes usable
 * when ACTIVE. INACTIVE is how a referenced category is retired
 * instead of deleted. `expense_mapping_key` names the accounting
 * mapping key the category's claims post to; null means the
 * GENERAL_EXPENSES default (ACCOUNTING.md §3.4) — the service
 * resolves the default before posting, never the template.
 * `approval_threshold_minor` is the amount above which extra
 * approval is required (SPEC §4 R2: thresholds are data, never
 * code); null means no threshold. `requires_receipt` is the
 * leave-precedent boolean flag: the receipt itself lives in the
 * attachments module, never in HR tables.
 *
 * Integrity:
 *  - ux_hr_expense_category_org_id (org_id, id) is the composite FK
 *    target for future HR children of a category row.
 *  - ux_hr_expense_category_org_code (org_id, code): the code is
 *    unique per organization; duplicates are refused with
 *    HR_EXPENSE_CATEGORY_CODE_CONFLICT, 409 (service rule).
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - Indexes cover the status filter (org_id, status) and the list
 *    ordering (org_id, created_at).
 *
 * Not expressible here:
 *  - Deleting a category that claim lines still reference is refused
 *    with HR_EXPENSE_CATEGORY_REFERENCED, 409 (service rule).
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrExpenseCategories = pgTable(
    "hr_expense_categories",
    {
        id: pk(),
        orgId: orgRef(),
        code: text("code").notNull(),
        status: text("status").notNull().default("DRAFT"),
        nameEn: text("name_en").notNull(),
        nameAr: text("name_ar").notNull(),
        descriptionEn: text("description_en"),
        descriptionAr: text("description_ar"),
        expenseMappingKey: text("expense_mapping_key"),
        requiresReceipt: boolean("requires_receipt")
            .notNull()
            .default(false),
        approvalThresholdMinor: bigint("approval_threshold_minor", {
            mode: "number",
        }),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_expense_category_org_id").on(t.orgId, t.id),
        unique("ux_hr_expense_category_org_code").on(t.orgId, t.code),
        index("ix_hr_expense_category_org_status").on(t.orgId, t.status),
        index("ix_hr_expense_category_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_expense_category_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_expense_category_code_len",
            lengthBetween(
                t.code,
                EXPENSE_CATEGORY_CODE_MIN_LENGTH,
                EXPENSE_CATEGORY_CODE_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_expense_category_name_en_len",
            lengthBetween(
                t.nameEn,
                EXPENSE_NAME_MIN_LENGTH,
                EXPENSE_NAME_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_expense_category_name_ar_len",
            lengthBetween(
                t.nameAr,
                EXPENSE_NAME_MIN_LENGTH,
                EXPENSE_NAME_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_expense_category_mapping_key_len",
            lengthBetween(t.expenseMappingKey, 1, EXPENSE_MAPPING_KEY_MAX_LENGTH)
        ),
        check(
            "ck_hr_expense_category_threshold",
            sql`${t.approvalThresholdMinor} IS NULL OR ${t.approvalThresholdMinor} > 0`
        ),
    ]
)
export type HrExpenseCategory = typeof hrExpenseCategories.$inferSelect
export type NewHrExpenseCategory = typeof hrExpenseCategories.$inferInsert

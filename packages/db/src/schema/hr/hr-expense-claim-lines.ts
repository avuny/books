import { sql } from "drizzle-orm"
import {
    check,
    date,
    index,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    EXPENSE_DESCRIPTION_MAX_LENGTH,
    EXPENSE_DESCRIPTION_MIN_LENGTH,
} from "@avuny/contracts/expenses"
import {
    lengthBetween,
    money,
    pk,
    softDelete,
    timestamps,
} from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

/**
 * HR_EXPENSE_CLAIM_LINES: one record per receipt line of a claim
 * (HR 07, #470).
 *
 * Flow: Lines are created with the claim and replaced wholesale when
 * a DRAFT claim is edited (a sent `lines` array replaces the stored
 * set). The claim total is the sum of its lines, computed by the
 * service at write time. The receipt itself is an attachment row
 * pointing at the claim (`target_type = "hr_expense_claim"` +
 * `target_id = claim id`); no file bytes and no attachment id live
 * in HR tables.
 *
 * Integrity:
 *  - ux_hr_expense_claim_line_org_id (org_id, id) is the unique
 *    target a future HR child's SOFT reference would resolve
 *    against by convention: no foreign key enforces it today, and
 *    no child of a line row exists yet.
 *  - claim_id is a SOFT reference to hr_expense_claims.id and
 *    expense_category_id a SOFT reference to
 *    hr_expense_categories.id: plain uuids with NO foreign key.
 *    The owning service validates that both exist in the same
 *    organization (D-EMP-1).
 *  - expense_date is a business-day date (YYYY-MM-DD, H3: dates use
 *    the organization time zone, never UTC).
 *  - amount_minor is bigint minor units (H2) in the claim's
 *    currency, always positive.
 *  - Indexes cover the claim's lines (org_id, claim_id) and the
 *    list ordering (org_id, created_at).
 */
export const hrExpenseClaimLines = pgTable(
    "hr_expense_claim_lines",
    {
        id: pk(),
        orgId: orgRef(),
        claimId: uuid("claim_id").notNull(),
        expenseCategoryId: uuid("expense_category_id").notNull(),
        expenseDate: date("expense_date").notNull(),
        description: text("description").notNull(),
        amountMinor: money("amount_minor"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_expense_claim_line_org_id").on(t.orgId, t.id),
        index("ix_hr_expense_claim_line_org_claim").on(t.orgId, t.claimId),
        index("ix_hr_expense_claim_line_org_created").on(
            t.orgId,
            t.createdAt
        ),
        check(
            "ck_hr_expense_claim_line_amount",
            sql`${t.amountMinor} > 0`
        ),
        check(
            "ck_hr_expense_claim_line_description_len",
            lengthBetween(
                t.description,
                EXPENSE_DESCRIPTION_MIN_LENGTH,
                EXPENSE_DESCRIPTION_MAX_LENGTH
            )
        ),
    ]
)
export type HrExpenseClaimLine = typeof hrExpenseClaimLines.$inferSelect
export type NewHrExpenseClaimLine = typeof hrExpenseClaimLines.$inferInsert

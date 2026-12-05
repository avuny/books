import { sql } from "drizzle-orm"
import {
    check,
    date,
    index,
    integer,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import { EXPENSE_LOAN_INSTALLMENT_STATUSES } from "@avuny/contracts/expenses"
import { money, pk, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    EXPENSE_LOAN_INSTALLMENT_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_LOAN_INSTALLMENTS: one record per payroll deduction line of a
 * loan (HR 07, #470).
 *
 * Flow: Installments are created by the service at loan approval —
 * never by the client — one PENDING row per installment starting at
 * the loan's `first_due_date`. A payroll run marks an installment
 * PAID in the same transaction as its approval and records the run
 * in `payroll_run_id` (SPEC §4 R3). The schedule is append-only
 * (H8): installments are never edited or deleted, so this table has
 * NO `deleted_at` (leave-ledger precedent) — a correction is a new
 * loan decision, not a rewritten row.
 *
 * Integrity:
 *  - ux_hr_loan_installment_org_id (org_id, id) is the composite FK
 *    target for future HR children of an installment row.
 *  - ux_hr_loan_installment_org_loan_sequence (org_id, loan_id,
 *    sequence): one row per sequence number of a loan.
 *  - loan_id is a SOFT reference to hr_loans.id: a plain uuid with
 *    NO foreign key. The owning service validates that it exists in
 *    the same organization (D-EMP-1).
 *  - payroll_run_id is a SOFT reference to the payroll run: a plain
 *    uuid with NO foreign key (payroll #469 is not merged yet).
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - due_date is a business-day date (YYYY-MM-DD, H3: dates use the
 *    organization time zone, never UTC).
 *  - amount_minor is bigint minor units (H2), always positive.
 *  - Indexes cover the loan's schedule (org_id, loan_id), the
 *    payroll due lookup (org_id, loan_id, due_date) and the list
 *    ordering (org_id, created_at).
 *
 * Not expressible here:
 *  - Installments reduce the balance only when payroll posts
 *    (SPEC §8 AC2, service + payroll rule).
 *  - A payroll run marks the installment paid in the same
 *    transaction as its approval (SPEC §4 R3).
 */
export const hrLoanInstallments = pgTable(
    "hr_loan_installments",
    {
        id: pk(),
        orgId: orgRef(),
        loanId: uuid("loan_id").notNull(),
        sequence: integer("sequence").notNull(),
        dueDate: date("due_date").notNull(),
        amountMinor: money("amount_minor"),
        status: text("status").notNull().default("PENDING"),
        paidAt: timestamptz("paid_at"),
        payrollRunId: uuid("payroll_run_id"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_hr_loan_installment_org_id").on(t.orgId, t.id),
        unique("ux_hr_loan_installment_org_loan_sequence").on(
            t.orgId,
            t.loanId,
            t.sequence
        ),
        index("ix_hr_loan_installment_org_loan").on(t.orgId, t.loanId),
        index("ix_hr_loan_installment_org_loan_due").on(
            t.orgId,
            t.loanId,
            t.dueDate
        ),
        index("ix_hr_loan_installment_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_loan_installment_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_loan_installment_amount",
            sql`${t.amountMinor} > 0`
        ),
        check(
            "ck_hr_loan_installment_sequence",
            sql`${t.sequence} >= 1`
        ),
    ]
)
export type HrLoanInstallment = typeof hrLoanInstallments.$inferSelect
export type NewHrLoanInstallment = typeof hrLoanInstallments.$inferInsert

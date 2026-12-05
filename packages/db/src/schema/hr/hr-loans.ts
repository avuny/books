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
import {
    EXPENSE_DECISION_NOTE_MAX_LENGTH,
    EXPENSE_LOAN_INSTALLMENTS_MAX,
    EXPENSE_LOAN_INSTALLMENTS_MIN,
    EXPENSE_LOAN_STATUSES,
    EXPENSE_PURPOSE_MAX_LENGTH,
    EXPENSE_PURPOSE_MIN_LENGTH,
} from "@avuny/contracts/expenses"
import {
    currency,
    isCurrency,
    lengthBetween,
    money,
    pk,
    softDelete,
    timestamps,
    timestamptz,
} from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    EXPENSE_LOAN_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_LOANS: one record per employee loan (HR 07, #470).
 *
 * Flow: Created DRAFT; submitted to SUBMITTED, then decided exactly
 * once — APPROVED or REJECTED — by an approver who is never the
 * requester (SPEC §4 R2, H12). Approving creates the installment
 * schedule (hr_loan_installments, one PENDING row per installment
 * starting at `first_due_date`). Disbursing an APPROVED loan posts
 * `employee_loan_disbursed` (Dr EMPLOYEE_LOANS, Cr CASH or BANK)
 * and moves it to DISBURSED; the installments are then consumed by
 * payroll as deduction lines, and the loan is REPAID when the
 * outstanding balance reaches zero. No interest in v1 (D-HR-14,
 * APPROVED 2026-12-01). Never hard-deleted in normal flows (soft
 * delete); loans are financial history (D-EXP-1: no delete action,
 * leave D-LVE-1 precedent).
 *
 * Integrity:
 *  - ux_hr_loan_org_id (org_id, id) is the composite FK target for
 *    the installments (hr_loan_installments.loan_id).
 *  - employee_id is a SOFT reference to hr_employees.id: a plain
 *    uuid with NO foreign key. The owning service validates that it
 *    exists in the same organization (D-EMP-1).
 *  - decided_by is a SOFT reference to the user who decided: a
 *    plain uuid with NO foreign key (the actor may be a system
 *    process with no users row).
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - currency is the organization currency only (H2: one currency,
 *    no FX in v1), a three-letter ISO-4217 code.
 *  - principal_minor is bigint minor units (H2), always positive.
 *    Installment amounts are derived at approval — equal
 *    installments, rounding half up on the final minor unit (H2),
 *    the last installment taking the remainder.
 *  - first_due_date is a business-day date (YYYY-MM-DD, H3: dates
 *    use the organization time zone, never UTC).
 *  - disbursed_at is null until the loan is DISBURSED.
 *  - requested_by is the user who created the loan (a plain uuid,
 *    no FK): self-approval is refused on it (H12).
 *  - Indexes cover the employee's loans (org_id, employee_id),
 *    the approvals inbox (org_id, status) and the list ordering
 *    (org_id, created_at).
 *
 * Not expressible here:
 *  - The single-decision rule, the status transitions and the
 *    DRAFT / SUBMITTED disable blockers (SPEC §2) are service-enforced.
 *  - Self-approval is refused with HR_LOAN_SELF_APPROVAL, 403
 *    (SPEC §4 R2, AC3, H12).
 *  - Installments reduce the balance only when payroll posts
 *    (SPEC §8 AC2, service + payroll rule).
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrLoans = pgTable(
    "hr_loans",
    {
        id: pk(),
        orgId: orgRef(),
        employeeId: uuid("employee_id").notNull(),
        principalMinor: money("principal_minor"),
        installmentCount: integer("installment_count").notNull(),
        currency: currency(),
        purpose: text("purpose").notNull(),
        firstDueDate: date("first_due_date").notNull(),
        status: text("status").notNull().default("DRAFT"),
        requestedBy: uuid("requested_by").notNull(),
        decidedBy: uuid("decided_by"),
        decisionNote: text("decision_note"),
        decidedAt: timestamptz("decided_at"),
        disbursedAt: timestamptz("disbursed_at"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_loan_org_id").on(t.orgId, t.id),
        index("ix_hr_loan_org_employee").on(t.orgId, t.employeeId),
        index("ix_hr_loan_org_status").on(t.orgId, t.status),
        index("ix_hr_loan_org_created").on(t.orgId, t.createdAt),
        check("ck_hr_loan_status", sql`${t.status} IN (${statusList})`),
        check("ck_hr_loan_currency", isCurrency(t.currency)),
        check(
            "ck_hr_loan_principal",
            sql`${t.principalMinor} > 0`
        ),
        check(
            "ck_hr_loan_installment_count",
            sql`${t.installmentCount} BETWEEN ${sql.raw(String(EXPENSE_LOAN_INSTALLMENTS_MIN))} AND ${sql.raw(String(EXPENSE_LOAN_INSTALLMENTS_MAX))}`
        ),
        check(
            "ck_hr_loan_purpose_len",
            lengthBetween(
                t.purpose,
                EXPENSE_PURPOSE_MIN_LENGTH,
                EXPENSE_PURPOSE_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_loan_decision_note_len",
            lengthBetween(t.decisionNote, 0, EXPENSE_DECISION_NOTE_MAX_LENGTH)
        ),
    ]
)
export type HrLoan = typeof hrLoans.$inferSelect
export type NewHrLoan = typeof hrLoans.$inferInsert

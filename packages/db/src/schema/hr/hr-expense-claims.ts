import { sql } from "drizzle-orm"
import {
    check,
    index,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    EXPENSE_CLAIM_STATUSES,
    EXPENSE_DECISION_NOTE_MAX_LENGTH,
    EXPENSE_NOTE_MAX_LENGTH,
    EXPENSE_REIMBURSEMENT_METHODS,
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
    EXPENSE_CLAIM_STATUSES.map((s) => `'${s}'`).join(", ")
)
const reimbursementMethodList = sql.raw(
    EXPENSE_REIMBURSEMENT_METHODS.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_EXPENSE_CLAIMS: one record per expense claim (HR 07, #470).
 *
 * Flow: Created DRAFT from the claim form (or API); submitted to
 * SUBMITTED, then decided exactly once — APPROVED or REJECTED — by
 * an approver who is never the claimant (SPEC §4 R2, H12). An
 * APPROVED claim posts `expense_claim_approved` (Dr expense account
 * of the category, Cr EXPENSE_CLAIMS_PAYABLE) and is REIMBURSED
 * once the money is paid back — through payroll (inside the payroll
 * journal) or as a standalone payment (event
 * `expense_reimbursement`). A requester may CANCEL their own DRAFT
 * or SUBMITTED claim. A decided claim cannot change state again.
 * Never hard-deleted in normal flows (soft delete); claims are
 * financial history (D-EXP-1: no delete action, leave D-LVE-1
 * precedent).
 *
 * Integrity:
 *  - ux_hr_expense_claim_org_id (org_id, id) is the unique target
 *    the claim lines' SOFT claim_id reference resolves against by
 *    convention: claim_id is a plain uuid with NO foreign key (see
 *    hr-expense-claim-lines.ts). The owning service validates that
 *    the claim exists in the same organization (D-EMP-1).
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
 *  - total_amount_minor is bigint minor units (H2) — the sum of the
 *    claim's lines, computed by the service at write time (leave
 *    `days_computed` precedent). It is never sent by the client and
 *    never edited directly.
 *  - reimbursement_method is null until the claim is REIMBURSED.
 *  - requested_by is the user who created the claim (a plain uuid,
 *    no FK): self-approval is refused on it (H12).
 *  - Indexes cover the employee's claims (org_id, employee_id),
 *    the approvals inbox (org_id, status) and the list ordering
 *    (org_id, created_at).
 *
 * Not expressible here:
 *  - The single-decision rule, the status transitions and the
 *    DRAFT / SUBMITTED disable blockers (SPEC §2) are service-enforced.
 *  - Self-approval is refused with
 *    HR_EXPENSE_CLAIM_SELF_APPROVAL, 403 (SPEC §4 R2, AC3, H12).
 *  - Reimbursement through payroll is refused with
 *    HR_EXPENSE_CLAIM_PAYROLL_REIMBURSEMENT_REFUSED, 409, until
 *    payroll (#469) merges (AC4 open item).
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrExpenseClaims = pgTable(
    "hr_expense_claims",
    {
        id: pk(),
        orgId: orgRef(),
        employeeId: uuid("employee_id").notNull(),
        currency: currency(),
        totalAmountMinor: money("total_amount_minor"),
        status: text("status").notNull().default("DRAFT"),
        note: text("note"),
        requestedBy: uuid("requested_by").notNull(),
        decidedBy: uuid("decided_by"),
        decisionNote: text("decision_note"),
        decidedAt: timestamptz("decided_at"),
        reimbursedAt: timestamptz("reimbursed_at"),
        reimbursementMethod: text("reimbursement_method"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_expense_claim_org_id").on(t.orgId, t.id),
        index("ix_hr_expense_claim_org_employee").on(t.orgId, t.employeeId),
        index("ix_hr_expense_claim_org_status").on(t.orgId, t.status),
        index("ix_hr_expense_claim_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_expense_claim_status",
            sql`${t.status} IN (${statusList})`
        ),
        check("ck_hr_expense_claim_currency", isCurrency(t.currency)),
        check(
            "ck_hr_expense_claim_total_amount",
            sql`${t.totalAmountMinor} > 0`
        ),
        check(
            "ck_hr_expense_claim_note_len",
            lengthBetween(t.note, 0, EXPENSE_NOTE_MAX_LENGTH)
        ),
        check(
            "ck_hr_expense_claim_decision_note_len",
            lengthBetween(t.decisionNote, 0, EXPENSE_DECISION_NOTE_MAX_LENGTH)
        ),
        check(
            "ck_hr_expense_claim_reimbursement_method",
            sql`${t.reimbursementMethod} IS NULL OR ${t.reimbursementMethod} IN (${reimbursementMethodList})`
        ),
    ]
)
export type HrExpenseClaim = typeof hrExpenseClaims.$inferSelect
export type NewHrExpenseClaim = typeof hrExpenseClaims.$inferInsert

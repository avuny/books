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
    EXPENSE_ADVANCE_STATUSES,
    EXPENSE_DECISION_NOTE_MAX_LENGTH,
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
    EXPENSE_ADVANCE_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_ADVANCES: one record per cash advance / custody given to an
 * employee (HR 07, #470).
 *
 * Flow: Created DRAFT; submitted to SUBMITTED, then decided exactly
 * once — APPROVED or REJECTED — by an approver who is never the
 * requester (SPEC §4 R2, H12). Giving an APPROVED advance posts
 * `employee_advance_given` (Dr EMPLOYEE_ADVANCES, Cr CASH or BANK)
 * and moves it to GIVEN. Settling a GIVEN advance against receipts
 * posts `employee_advance_settled` (Dr expense account of the
 * category, Cr EMPLOYEE_ADVANCES); recovery through payroll moves
 * it to RECOVERED inside the payroll journal. A decided advance
 * cannot change state again. Never hard-deleted in normal flows
 * (soft delete); advances are financial history (D-EXP-1: no delete
 * action, leave D-LVE-1 precedent).
 *
 * Integrity:
 *  - ux_hr_advance_org_id (org_id, id) is the composite FK target
 *    for future HR children of an advance row.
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
 *  - amount_minor / settled_amount_minor are bigint minor units
 *    (H2). `settled_amount_minor` starts at 0 and tracks partial
 *    settlement; the status flips to SETTLED only when it reaches
 *    the advance amount, so settled never exceeds the amount.
 *  - given_at is null until the advance is GIVEN; settled_at is
 *    null until it is SETTLED.
 *  - requested_by is the user who created the advance (a plain
 *    uuid, no FK): self-approval is refused on it (H12).
 *  - Indexes cover the employee's advances (org_id, employee_id),
 *    the approvals inbox (org_id, status) and the list ordering
 *    (org_id, created_at).
 *
 * Not expressible here:
 *  - The single-decision rule, the status transitions and the
 *    DRAFT / SUBMITTED disable blockers (SPEC §2) are service-enforced.
 *  - Self-approval is refused with HR_ADVANCE_SELF_APPROVAL, 403
 *    (SPEC §4 R2, AC3, H12).
 *  - A settlement above the remaining balance is refused with
 *    HR_ADVANCE_SETTLEMENT_EXCEEDS_BALANCE, 409 (service rule).
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrAdvances = pgTable(
    "hr_advances",
    {
        id: pk(),
        orgId: orgRef(),
        employeeId: uuid("employee_id").notNull(),
        amountMinor: money("amount_minor"),
        settledAmountMinor: money("settled_amount_minor").default(0),
        currency: currency(),
        purpose: text("purpose").notNull(),
        status: text("status").notNull().default("DRAFT"),
        requestedBy: uuid("requested_by").notNull(),
        decidedBy: uuid("decided_by"),
        decisionNote: text("decision_note"),
        decidedAt: timestamptz("decided_at"),
        givenAt: timestamptz("given_at"),
        settledAt: timestamptz("settled_at"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_advance_org_id").on(t.orgId, t.id),
        index("ix_hr_advance_org_employee").on(t.orgId, t.employeeId),
        index("ix_hr_advance_org_status").on(t.orgId, t.status),
        index("ix_hr_advance_org_created").on(t.orgId, t.createdAt),
        check("ck_hr_advance_status", sql`${t.status} IN (${statusList})`),
        check("ck_hr_advance_currency", isCurrency(t.currency)),
        check("ck_hr_advance_amount", sql`${t.amountMinor} > 0`),
        check(
            "ck_hr_advance_settled_amount",
            sql`${t.settledAmountMinor} >= 0 AND ${t.settledAmountMinor} <= ${t.amountMinor}`
        ),
        check(
            "ck_hr_advance_purpose_len",
            lengthBetween(
                t.purpose,
                EXPENSE_PURPOSE_MIN_LENGTH,
                EXPENSE_PURPOSE_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_advance_decision_note_len",
            lengthBetween(t.decisionNote, 0, EXPENSE_DECISION_NOTE_MAX_LENGTH)
        ),
    ]
)
export type HrAdvance = typeof hrAdvances.$inferSelect
export type NewHrAdvance = typeof hrAdvances.$inferInsert

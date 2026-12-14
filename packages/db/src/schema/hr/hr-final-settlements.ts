import { sql } from "drizzle-orm"
import { check, index, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import {
    FINAL_SETTLEMENT_APPROVAL_NOTE_MAX_LENGTH,
    FINAL_SETTLEMENT_STATUSES,
} from "@avuny/contracts/onboarding"
import { lengthBetween, pk, softDelete, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    FINAL_SETTLEMENT_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_FINAL_SETTLEMENTS: one record per final settlement for a leaving
 * employee (HR 09, #473).
 *
 * Flow: Created DRAFT (a settlement may be prepared while the employee
 * is ACTIVE, D-ONB-1); lines are proposed in hr_final_settlement_lines.
 * REVIEWED and APPROVED require the employee to be TERMINATED
 * (service-enforced). Approval requires an approval note when an
 * unrecovered balance remains (SPEC §4 R3, D-ONB-1). POSTED posts
 * through accounting as a `final_settlement` event — which does not
 * exist yet, so the post endpoint refuses with
 * HR_FINAL_SETTLEMENT_POSTING_UNAVAILABLE until the accounting owner
 * lands SALARIES_PAYABLE + the event + the template (D-ONB-2, D-HR-11).
 * An approved settlement is never a payout by itself: it becomes a
 * payroll adjustment line or a payment through existing services
 * (SPEC §1, out of scope: automatic payout).
 *
 * Money: no amounts are stored on this row. Totals (earnings,
 * deductions, recoveries, net, unrecovered) are derived from the
 * lines at read time, so the settlement can never drift from its
 * lines (H2: money is bigint minor units, on the line rows).
 *
 * Integrity:
 *  - ux_hr_final_settlement_org_id (org_id, id) is the composite FK
 *    target for the settlement lines.
 *  - employee_id is a SOFT reference to hr_employees.id: a plain uuid
 *    with NO foreign key. The owning service validates that the
 *    employee exists in the same organization (D-EMP-1).
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - reviewed_by / reviewed_at, approved_by / approved_at and
 *    posted_at are null until the matching transition; all are plain
 *    uuids with NO foreign key for the actor columns.
 *  - created_by is the user who created the settlement (a plain uuid,
 *    no FK): self-approval is refused on it (H12).
 *  - Indexes cover the employee's settlements (org_id, employee_id)
 *    and the review inbox (org_id, status).
 *
 * Not expressible here:
 *  - The terminated-employee requirement for review/approve, the
 *    approval-note requirement with an unrecovered balance, the
 *    self-approval refusal and the posting refusal are
 *    service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrFinalSettlements = pgTable(
    "hr_final_settlements",
    {
        id: pk(),
        orgId: orgRef(),
        employeeId: uuid("employee_id").notNull(),
        status: text("status").notNull().default("DRAFT"),
        approvalNote: text("approval_note"),
        reviewedBy: uuid("reviewed_by"),
        reviewedAt: timestamptz("reviewed_at"),
        approvedBy: uuid("approved_by"),
        approvedAt: timestamptz("approved_at"),
        postedAt: timestamptz("posted_at"),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_final_settlement_org_id").on(t.orgId, t.id),
        index("ix_hr_final_settlement_org_employee").on(t.orgId, t.employeeId),
        index("ix_hr_final_settlement_org_status").on(t.orgId, t.status),
        check(
            "ck_hr_final_settlement_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_final_settlement_approval_note_len",
            lengthBetween(
                t.approvalNote,
                0,
                FINAL_SETTLEMENT_APPROVAL_NOTE_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_final_settlement_reviewed_at",
            sql`(${t.status} IN ('REVIEWED', 'APPROVED', 'POSTED') AND ${t.reviewedAt} IS NOT NULL) OR (${t.status} = 'DRAFT' AND ${t.reviewedAt} IS NULL)`
        ),
        check(
            "ck_hr_final_settlement_approved_at",
            sql`(${t.status} IN ('APPROVED', 'POSTED') AND ${t.approvedAt} IS NOT NULL) OR (${t.status} IN ('DRAFT', 'REVIEWED') AND ${t.approvedAt} IS NULL)`
        ),
        check(
            "ck_hr_final_settlement_posted_at",
            sql`(${t.status} = 'POSTED' AND ${t.postedAt} IS NOT NULL) OR (${t.status} <> 'POSTED' AND ${t.postedAt} IS NULL)`
        ),
    ]
)
export type HrFinalSettlement = typeof hrFinalSettlements.$inferSelect
export type NewHrFinalSettlement = typeof hrFinalSettlements.$inferInsert

import { date, index, pgTable, unique, uuid } from "drizzle-orm/pg-core"
import { pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

/**
 * HR_SHIFT_ASSIGNMENTS: one record per assignment of a shift to an
 * employee for an effective date range (HR 03, #466).
 *
 * Flow: Created from the Shift planner (or API) with an effective_from
 * date; effective_to null means the assignment is open-ended. A change
 * never updates a row's history in place for past dates — it ends the
 * old assignment and adds a new row. Never hard-deleted in normal
 * flows (soft delete).
 *
 * Integrity:
 *  - ux_hr_shift_assignment_org_id (org_id, id) is the composite FK
 *    target for future HR children of an assignment row.
 *  - employee_id is a SOFT reference to hr_employees.id: a plain uuid
 *    with NO foreign key. The owning service validates that the
 *    employee exists in the same organization; a missing employee is a
 *    service-layer error, never a DB failure (D-EMP-1).
 *  - shift_id is a SOFT reference to hr_shifts.id: a plain uuid with
 *    NO foreign key. The owning service validates that the shift
 *    exists in the same organization (D-EMP-1).
 *  - effective_from / effective_to are business-day dates (YYYY-MM-DD,
 *    H3: dates use the organization time zone, never UTC).
 *  - Indexes cover the shift-in-force lookup (org_id, employee_id,
 *    effective_from), the shift's assignments (org_id, shift_id) and
 *    the list ordering (org_id, created_at).
 *
 * Not expressible here:
 *  - Overlapping assignments for one employee are refused with
 *    HR_SHIFT_ASSIGNMENT_OVERLAP, 409 (service rule).
 *  - effective_to on or after effective_from is validated by the
 *    contracts schema and re-checked by the service after a patch.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrShiftAssignments = pgTable(
    "hr_shift_assignments",
    {
        id: pk(),
        orgId: orgRef(),
        employeeId: uuid("employee_id").notNull(),
        shiftId: uuid("shift_id").notNull(),
        effectiveFrom: date("effective_from").notNull(),
        effectiveTo: date("effective_to"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_shift_assignment_org_id").on(t.orgId, t.id),
        index("ix_hr_shift_assignment_org_employee_effective").on(
            t.orgId,
            t.employeeId,
            t.effectiveFrom
        ),
        index("ix_hr_shift_assignment_org_shift").on(t.orgId, t.shiftId),
        index("ix_hr_shift_assignment_org_created").on(t.orgId, t.createdAt),
    ]
)
export type HrShiftAssignment = typeof hrShiftAssignments.$inferSelect
export type NewHrShiftAssignment = typeof hrShiftAssignments.$inferInsert

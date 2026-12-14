import { date, index, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import { pk, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

/**
 * HR_EMPLOYEE_JOB_HISTORY: append-only log of position, department,
 * manager and status changes with effective date and reason (SPEC §3,
 * R6, AC5). One row per tracked change.
 *
 * Integrity:
 *  - ux_hr_employee_job_history_org_id (org_id, id) is the composite
 *    FK target for future HR children of a history row.
 *  - employee_id is a SOFT reference to hr_employees.id: a plain uuid
 *    with NO foreign key. The owning service validates that the
 *    employee exists in the same organization; a missing employee is a
 *    service-layer error, never a DB failure (D-EMP-1).
 *  - actor_id is a SOFT reference to the user who made the change: a
 *    plain uuid with NO foreign key (the actor may be a system process
 *    with no users row).
 *  - changed_field names the employee column that changed (e.g.
 *    "position_id", "department_id", "manager_id", "status");
 *    old_value / new_value carry the previous and new values as text.
 *  - No softDelete: history rows are never deleted.
 *
 * Not expressible here:
 *  - Append-only: no route updates or deletes a history row, ever
 *    (AC5; enforced in the service — there is no update/delete
 *    endpoint and the repository exposes insert + list only).
 *  - Every tracked change writes its row in the same transaction as
 *    the change itself (SPEC R6).
 */
export const hrEmployeeJobHistory = pgTable(
    "hr_employee_job_history",
    {
        id: pk(),
        orgId: orgRef(),
        employeeId: uuid("employee_id").notNull(),
        effectiveDate: date("effective_date").notNull(),
        changedField: text("changed_field").notNull(),
        oldValue: text("old_value"),
        newValue: text("new_value"),
        reason: text("reason"),
        actorId: uuid("actor_id"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_hr_employee_job_history_org_id").on(t.orgId, t.id),
        index("ix_hr_employee_job_history_org_employee_effective").on(
            t.orgId,
            t.employeeId,
            t.effectiveDate
        ),
    ]
)
export type HrEmployeeJobHistory = typeof hrEmployeeJobHistory.$inferSelect
export type NewHrEmployeeJobHistory =
    typeof hrEmployeeJobHistory.$inferInsert

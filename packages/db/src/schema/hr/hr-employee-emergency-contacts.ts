import { index, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import { pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

/**
 * HR_EMPLOYEE_EMERGENCY_CONTACTS: emergency contacts for an employee
 * (SPEC §3). A contact belongs to exactly one employee; contacts are
 * soft-deleted, never hard-deleted, in normal flows.
 *
 * Integrity:
 *  - ux_hr_employee_emergency_contact_org_id (org_id, id) is the
 *    composite FK target for future HR children of a contact row.
 *  - employee_id is a SOFT reference to hr_employees.id: a plain uuid
 *    with NO foreign key. The owning service validates that the
 *    employee exists in the same organization; a missing employee is a
 *    service-layer error, never a DB failure (D-EMP-1).
 *
 * Not expressible here:
 *  - At most one primary contact per employee (if a primary flag is
 *    added later) is service-enforced; no such column exists in v1.
 */
export const hrEmployeeEmergencyContacts = pgTable(
    "hr_employee_emergency_contacts",
    {
        id: pk(),
        orgId: orgRef(),
        employeeId: uuid("employee_id").notNull(),
        name: text("name").notNull(),
        relationship: text("relationship").notNull(),
        phone: text("phone").notNull(),
        email: text("email"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_employee_emergency_contact_org_id").on(t.orgId, t.id),
        index("ix_hr_employee_emergency_contact_org_employee").on(
            t.orgId,
            t.employeeId
        ),
    ]
)
export type HrEmployeeEmergencyContact =
    typeof hrEmployeeEmergencyContacts.$inferSelect
export type NewHrEmployeeEmergencyContact =
    typeof hrEmployeeEmergencyContacts.$inferInsert

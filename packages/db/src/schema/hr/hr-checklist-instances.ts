import { sql } from "drizzle-orm"
import { check, date, index, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import {
    CHECKLIST_INSTANCE_NOTES_MAX_LENGTH,
    CHECKLIST_INSTANCE_STATUSES,
} from "@avuny/contracts/onboarding"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    CHECKLIST_INSTANCE_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_CHECKLIST_INSTANCES: one record per onboarding/offboarding checklist
 * run for one employee (HR 09, #473).
 *
 * Flow: Created from a template (NOT_STARTED); the first completed item
 * moves it to IN_PROGRESS; completing every item moves it to COMPLETED.
 * A cancelled instance never completes. Completing an offboarding
 * checklist does NOT terminate the employee — termination is a separate
 * permissioned action (SPEC §4 R4, AC4).
 *
 * Integrity:
 *  - ux_hr_checklist_instance_org_id (org_id, id) is the composite FK
 *    target for the instance items and asset handovers.
 *  - employee_id is a SOFT reference to hr_employees.id: a plain uuid
 *    with NO foreign key. The owning service validates that the employee
 *    exists in the same organization (D-EMP-1). A terminated employee
 *    keeps their offboarding instance (and the record itself is never
 *    rewritten by a termination).
 *  - template_id is a SOFT reference to hr_checklist_templates.id:
 *    a plain uuid with NO foreign key. The template snapshot (items,
 *    type, name) is copied into the instance rows at creation, so a
 *    template deleted afterwards leaves the instance intact.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - start_date / due_date are business-day dates (YYYY-MM-DD, H3:
 *    dates use the organization time zone, never UTC).
 *  - completed_at is null until the instance is COMPLETED.
 *  - completed_by is null until the instance is COMPLETED (the user
 *    who completed the last item).
 *  - created_by is the user who started the instance (a plain uuid,
 *    no FK).
 *  - The one-active-instance-per-employee-and-template rule is
 *    service-enforced (no partial unique index can express it across
 *    NOT_STARTED/IN_PROGRESS only).
 *  - Indexes cover the employee's checklists (org_id, employee_id),
 *    the template's instances (org_id, template_id) and the open work
 *    list (org_id, status, due_date).
 *
 * Not expressible here:
 *  - The template-exists and employee-exists validations, the
 *    snapshot at creation, and the status transitions are
 *    service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrChecklistInstances = pgTable(
    "hr_checklist_instances",
    {
        id: pk(),
        orgId: orgRef(),
        templateId: uuid("template_id").notNull(),
        employeeId: uuid("employee_id").notNull(),
        status: text("status").notNull().default("NOT_STARTED"),
        startDate: date("start_date").notNull(),
        dueDate: date("due_date"),
        notes: text("notes"),
        completedAt: date("completed_at"),
        completedBy: uuid("completed_by"),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_checklist_instance_org_id").on(t.orgId, t.id),
        index("ix_hr_checklist_instance_org_employee").on(t.orgId, t.employeeId),
        index("ix_hr_checklist_instance_org_template").on(t.orgId, t.templateId),
        index("ix_hr_checklist_instance_org_status_due").on(
            t.orgId,
            t.status,
            t.dueDate
        ),
        check(
            "ck_hr_checklist_instance_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_checklist_instance_notes_len",
            lengthBetween(t.notes, 0, CHECKLIST_INSTANCE_NOTES_MAX_LENGTH)
        ),
        check(
            "ck_hr_checklist_instance_completed_at",
            sql`(${t.status} = 'COMPLETED' AND ${t.completedAt} IS NOT NULL) OR (${t.status} <> 'COMPLETED' AND ${t.completedAt} IS NULL)`
        ),
        check(
            "ck_hr_checklist_instance_completed_by",
            sql`(${t.status} = 'COMPLETED' AND ${t.completedBy} IS NOT NULL) OR (${t.status} <> 'COMPLETED' AND ${t.completedBy} IS NULL)`
        ),
        check(
            "ck_hr_checklist_instance_due_date",
            sql`${t.dueDate} IS NULL OR ${t.dueDate} >= ${t.startDate}`
        ),
    ]
)
export type HrChecklistInstance = typeof hrChecklistInstances.$inferSelect
export type NewHrChecklistInstance = typeof hrChecklistInstances.$inferInsert

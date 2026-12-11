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
    CERTIFICATION_REMINDER_LEAD_DAYS_MAX,
    CERTIFICATION_REMINDER_LEAD_DAYS_MIN,
    CERTIFICATION_REMINDER_STATUSES,
} from "@avuny/contracts/training"
import { pk, softDelete, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    CERTIFICATION_REMINDER_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_CERTIFICATION_REMINDERS: one in-app expiry reminder per
 * certification and lead time (HR 11, #475, D-TRN-11, D-HR-19
 * in-app only in v1). Nested rows: no registry resource of their
 * own; they surface on the Certifications screen.
 *
 * Flow: The reminder job (manual run endpoint until a scheduler
 * surface exists) creates a row when today in the organization time
 * zone reaches expires_on - lead_days, idempotent on re-run (AC3),
 * in a bounded batch, never while the module is off. Lead times are
 * org settings via the settings port; unset default is [30, 7] days
 * (TRAINING_REMINDER_DEFAULT_LEAD_DAYS), org-editable data, never a
 * statutory figure. Recipients are the employee (employee_id) and
 * HR (the in-app list). An expiry-date change creates new-key
 * reminders; revoked/renewed certifications stop pending ones
 * (status CANCELLED). Pending rows block disabling (D-TRN-12).
 *
 * Integrity:
 *  - ux_hr_certification_reminder_org_id (org_id, id) is the
 *    composite FK target for future HR children.
 *  - ux_hr_certification_reminder_org_cert_lead_expiry
 *    (org_id, certification_id, lead_days, expires_on) is the
 *    idempotency key (AC3): re-running the job inserts nothing new.
 *  - certification_id is a SOFT reference to hr_certifications.id
 *    and employee_id a SOFT reference to hr_employees.id: plain
 *    uuids with NO foreign keys (D-EMP-1, D-REC-1).
 *  - status is text + a CHECK built from the contracts constants,
 *    not a pgEnum.
 *  - created_by is nullable: job-created rows have no human actor;
 *    the manual run records its actor.
 *  - Indexes cover the certification view (org_id, certification_id),
 *    the employee view (org_id, employee_id, status) and the pending
 *    scan (org_id, status, expires_on).
 *
 * Not expressible here:
 *  - The due-date computation, bounded batch and module-off refusal
 *    are service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrCertificationReminders = pgTable(
    "hr_certification_reminders",
    {
        id: pk(),
        orgId: orgRef(),
        certificationId: uuid("certification_id").notNull(),
        employeeId: uuid("employee_id").notNull(),
        leadDays: integer("lead_days").notNull(),
        expiresOn: date("expires_on").notNull(),
        status: text("status").notNull().default("PENDING"),
        notifiedAt: timestamptz("notified_at"),
        createdBy: uuid("created_by"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_certification_reminder_org_id").on(t.orgId, t.id),
        unique("ux_hr_certification_reminder_org_cert_lead_expiry").on(
            t.orgId,
            t.certificationId,
            t.leadDays,
            t.expiresOn
        ),
        index("ix_hr_certification_reminder_org_cert").on(
            t.orgId,
            t.certificationId
        ),
        index("ix_hr_certification_reminder_org_employee").on(
            t.orgId,
            t.employeeId,
            t.status
        ),
        index("ix_hr_certification_reminder_org_status_expires").on(
            t.orgId,
            t.status,
            t.expiresOn
        ),
        check(
            "ck_hr_certification_reminder_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_certification_reminder_lead_days",
            sql`${t.leadDays} BETWEEN ${sql.raw(String(CERTIFICATION_REMINDER_LEAD_DAYS_MIN))} AND ${sql.raw(String(CERTIFICATION_REMINDER_LEAD_DAYS_MAX))}`
        ),
    ]
)
export type HrCertificationReminder =
    typeof hrCertificationReminders.$inferSelect
export type NewHrCertificationReminder =
    typeof hrCertificationReminders.$inferInsert

import { sql } from "drizzle-orm"
import {
    check,
    index,
    pgTable,
    text,
    unique,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core"
import {
    ENROLLMENT_NOTES_MAX_LENGTH,
    ENROLLMENT_RESULTS,
    ENROLLMENT_STATUSES,
} from "@avuny/contracts/training"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    ENROLLMENT_STATUSES.map((s) => `'${s}'`).join(", ")
)
const resultList = sql.raw(
    ENROLLMENT_RESULTS.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_ENROLLMENTS: one employee enrolled in one session (HR 11, #475,
 * D-TRN-4).
 *
 * Flow: Created ENROLLED by HR/manager with the create grant (no
 * self-enrolment, waitlist or approval flow in v1), then ATTENDED /
 * ABSENT / CANCELLED through PATCH; cancelling logs
 * hr_enrollment.cancelled and frees the seat. Seat-consuming =
 * ENROLLED + ATTENDED. `result` (PASSED/FAILED) is only recorded
 * with ATTENDED. Inactive employees cannot be newly enrolled.
 * Overlapping sessions are allowed.
 *
 * Integrity:
 *  - ux_hr_enrollment_org_id (org_id, id) is the composite FK target
 *    for future HR children of an enrollment row.
 *  - ux_hr_enrollment_org_session_employee_active is a partial
 *    unique index on (org_id, session_id, employee_id) where the
 *    enrollment is non-CANCELLED and not soft-deleted: the duplicate
 *    active enrollment guard (D-TRN-4) is expressible in the DB, so
 *    it lives here as well as in the service refusal
 *    (HR_ENROLLMENT_DUPLICATE).
 *  - session_id is a SOFT reference to hr_training_sessions.id and
 *    employee_id a SOFT reference to hr_employees.id: plain uuids
 *    with NO foreign keys (D-EMP-1, D-REC-1). The owning service
 *    validates both exist in the same organization.
 *  - status/result are text + CHECKs built from the contracts
 *    constants, not pgEnums; ck_hr_enrollment_result_attended keeps
 *    result null unless ATTENDED.
 *  - created_by is a plain uuid, no FK.
 *  - Indexes cover the roster (org_id, session_id, status) and the
 *    employee view (org_id, employee_id, status).
 *
 * Not expressible here:
 *  - Capacity (AC1) is enforced inside the enrollment transaction
 *    that row-locks the session (D-TRN-5), not by a constraint.
 *  - The inactive-employee refusal is service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrEnrollments = pgTable(
    "hr_enrollments",
    {
        id: pk(),
        orgId: orgRef(),
        sessionId: uuid("session_id").notNull(),
        employeeId: uuid("employee_id").notNull(),
        status: text("status").notNull().default("ENROLLED"),
        result: text("result"),
        notes: text("notes"),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_enrollment_org_id").on(t.orgId, t.id),
        uniqueIndex("ux_hr_enrollment_org_session_employee_active")
            .on(t.orgId, t.sessionId, t.employeeId)
            .where(sql`${t.status} <> 'CANCELLED' and ${t.deletedAt} is null`),
        index("ix_hr_enrollment_org_session").on(
            t.orgId,
            t.sessionId,
            t.status
        ),
        index("ix_hr_enrollment_org_employee").on(
            t.orgId,
            t.employeeId,
            t.status
        ),
        check(
            "ck_hr_enrollment_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_enrollment_result",
            sql`${t.result} IS NULL OR ${t.result} IN (${resultList})`
        ),
        check(
            "ck_hr_enrollment_result_attended",
            sql`${t.result} IS NULL OR ${t.status} = 'ATTENDED'`
        ),
        check(
            "ck_hr_enrollment_notes_len",
            lengthBetween(t.notes, 0, ENROLLMENT_NOTES_MAX_LENGTH)
        ),
    ]
)
export type HrEnrollment = typeof hrEnrollments.$inferSelect
export type NewHrEnrollment = typeof hrEnrollments.$inferInsert

import { sql } from "drizzle-orm"
import {
    check,
    date,
    index,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    ATTENDANCE_CORRECTION_REASON_MAX_LENGTH,
    ATTENDANCE_CORRECTION_REASON_MIN_LENGTH,
    ATTENDANCE_CORRECTION_STATUSES,
    ATTENDANCE_DECISION_NOTE_MAX_LENGTH,
} from "@avuny/contracts/attendance"
import {
    lengthBetween,
    pk,
    softDelete,
    timestamps,
    timestamptz,
} from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    ATTENDANCE_CORRECTION_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_ATTENDANCE_CORRECTIONS: one record per requested change to a
 * CLOSED attendance record (HR 03, #466).
 *
 * Flow: Created PENDING from the correction request dialog (or API);
 * decided exactly once by an approver from the manager chain — never
 * by the requester (H12, HR_ATTENDANCE_CORRECTION_SELF_APPROVAL).
 * Approving applies the proposed values to the record and moves it to
 * CORRECTED (event `hr_attendance.corrected`); rejecting leaves the
 * record untouched. A decided correction cannot be decided again.
 * History is append-only (H8): the original values are kept on the
 * record. Never hard-deleted in normal flows (soft delete).
 *
 * Integrity:
 *  - ux_hr_attendance_correction_org_id (org_id, id) is the composite
 *    FK target for future HR children of a correction row.
 *  - record_id is a SOFT reference to hr_attendance_records.id: a
 *    plain uuid with NO foreign key. The owning service validates
 *    that the record exists in the same organization (D-EMP-1).
 *  - requested_by / decided_by are SOFT references to the user who
 *    requested / decided: plain uuids with NO foreign key (the actor
 *    may be a system process with no users row).
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - At least one proposed value must be sent (contracts schema);
 *    proposed_work_date is a business-day date (YYYY-MM-DD, H3).
 *  - PENDING corrections block disabling the module (SPEC §8 AC5).
 *  - Indexes cover the list filters (org_id, status), the record's
 *    corrections (org_id, record_id) and the list ordering
 *    (org_id, created_at).
 *
 * Not expressible here:
 *  - The correction may target a CLOSED record only
 *    (HR_ATTENDANCE_CORRECTION_RECORD_NOT_CLOSED, service rule, R3).
 *  - The single-decision rule, the self-approval ban (H12) and the
 *    PENDING-corrections disable blocker (AC5) are service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrAttendanceCorrections = pgTable(
    "hr_attendance_corrections",
    {
        id: pk(),
        orgId: orgRef(),
        recordId: uuid("record_id").notNull(),
        requestedBy: uuid("requested_by").notNull(),
        reason: text("reason").notNull(),
        proposedCheckInAt: timestamptz("proposed_check_in_at"),
        proposedCheckOutAt: timestamptz("proposed_check_out_at"),
        proposedWorkDate: date("proposed_work_date"),
        status: text("status").notNull().default("PENDING"),
        decidedBy: uuid("decided_by"),
        decidedAt: timestamptz("decided_at"),
        decisionNote: text("decision_note"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_attendance_correction_org_id").on(t.orgId, t.id),
        index("ix_hr_attendance_correction_org_status").on(t.orgId, t.status),
        index("ix_hr_attendance_correction_org_record").on(t.orgId, t.recordId),
        index("ix_hr_attendance_correction_org_created").on(
            t.orgId,
            t.createdAt
        ),
        check(
            "ck_hr_attendance_correction_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_attendance_correction_reason_len",
            lengthBetween(
                t.reason,
                ATTENDANCE_CORRECTION_REASON_MIN_LENGTH,
                ATTENDANCE_CORRECTION_REASON_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_attendance_correction_decision_note_len",
            lengthBetween(
                t.decisionNote,
                0,
                ATTENDANCE_DECISION_NOTE_MAX_LENGTH
            )
        ),
    ]
)
export type HrAttendanceCorrection =
    typeof hrAttendanceCorrections.$inferSelect
export type NewHrAttendanceCorrection =
    typeof hrAttendanceCorrections.$inferInsert

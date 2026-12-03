import { sql } from "drizzle-orm"
import {
    boolean,
    check,
    date,
    index,
    jsonb,
    numeric,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    LEAVE_DAYS_MIN,
    LEAVE_DECISION_NOTE_MAX_LENGTH,
    LEAVE_REASON_MAX_LENGTH,
    LEAVE_REQUEST_STATUSES,
} from "@avuny/contracts/leave"
import {
    lengthBetween,
    pk,
    softDelete,
    timestamps,
    timestamptz,
} from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    LEAVE_REQUEST_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * One step of a leave request's approver chain, stored as data
 * (D-HR-7: manager then optional HR in v1). Steps run in `step`
 * order; a step is PENDING until its approver decides it. decidedAt
 * is an ISO string — JSONB has no timestamps — and is null while the
 * step is PENDING. The shape is validated by the contracts schema;
 * the database stores it as JSONB.
 */
export type LeaveApproverStep = {
    step: number
    approverId: string
    status: "PENDING" | "APPROVED" | "REJECTED"
    decidedAt: string | null
    note: string | null
}

/**
 * HR_LEAVE_REQUESTS: one record per leave request (HR 04, #467).
 *
 * Flow: Created DRAFT from the request form (or API); submitted to
 * PENDING, then decided exactly once — APPROVED or REJECTED — by the
 * approver chain, never by the requester (SPEC §4 R4, H12). A
 * requester may CANCEL their own DRAFT or PENDING request. An
 * APPROVED request marks attendance as excused leave for those
 * dates WITHOUT editing attendance records (SPEC §4 R5) and writes
 * the USAGE row to the ledger. Never hard-deleted in normal flows
 * (soft delete); delete is rejected unless the request is DRAFT.
 *
 * Integrity:
 *  - ux_hr_leave_request_org_id (org_id, id) is the composite FK
 *    target for future HR children of a request row.
 *  - employee_id is a SOFT reference to hr_employees.id and
 *    leave_type_id a SOFT reference to hr_leave_types.id: plain
 *    uuids with NO foreign key. The owning service validates that
 *    both exist in the same organization (D-EMP-1).
 *  - decided_by is a SOFT reference to the user who decided: a
 *    plain uuid with NO foreign key (the actor may be a system
 *    process with no users row).
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - start_date / end_date are business-day dates (YYYY-MM-DD, H3:
 *    dates use the organization time zone, never UTC); end_date on
 *    or after start_date is enforced by the CHECK below.
 *  - days_computed is numeric(10, 2) — exact decimal, never a float
 *    — and Drizzle returns it as a string, so the server mapper
 *    converts it to integer half-day units (contracts DTOs are
 *    half-units: days = halfUnits / 2, exact at 2dp). It counts
 *    working days only: weekly off days and holidays in the
 *    organization time zone are skipped with the shared attendance R6
 *    resolver (SPEC §4 R2, AC5).
 *  - half_day_start / half_day_end mark a half day at each end of
 *    the range; both default false.
 *  - requested_by is the user who created the request (a plain uuid,
 *    no FK): self-approval is refused on it (H12).
 *  - approver_chain is the ordered D-HR-7 chain as JSONB data.
 *  - Indexes cover the employee's requests (org_id, employee_id),
 *    the approvals inbox (org_id, status), the overlap lookup
 *    (org_id, employee_id, start_date) and the list ordering
 *    (org_id, created_at).
 *
 * Not expressible here:
 *  - Overlapping APPROVED requests for one employee are refused
 *    with HR_LEAVE_REQUEST_OVERLAP, 409 (SPEC §4 R3, service rule).
 *  - Insufficient balance is refused with
 *    HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE, 409 (SPEC §8 AC2,
 *    service rule, read from the ledger sum).
 *  - Self-approval is refused with
 *    HR_LEAVE_REQUEST_SELF_APPROVAL, 403 (SPEC §4 R4, AC3, H12).
 *  - The single-decision rule, the status transitions and the
 *    DRAFT / PENDING disable blockers (SPEC §2) are service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrLeaveRequests = pgTable(
    "hr_leave_requests",
    {
        id: pk(),
        orgId: orgRef(),
        employeeId: uuid("employee_id").notNull(),
        leaveTypeId: uuid("leave_type_id").notNull(),
        startDate: date("start_date").notNull(),
        endDate: date("end_date").notNull(),
        halfDayStart: boolean("half_day_start").notNull().default(false),
        halfDayEnd: boolean("half_day_end").notNull().default(false),
        daysComputed: numeric("days_computed", {
            precision: 10,
            scale: 2,
        }).notNull(),
        status: text("status").notNull().default("DRAFT"),
        requestedBy: uuid("requested_by").notNull(),
        approverChain: jsonb("approver_chain")
            .$type<LeaveApproverStep[]>()
            .notNull()
            .default([]),
        decidedBy: uuid("decided_by"),
        reason: text("reason"),
        decisionNote: text("decision_note"),
        decidedAt: timestamptz("decided_at"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_leave_request_org_id").on(t.orgId, t.id),
        index("ix_hr_leave_request_org_employee").on(
            t.orgId,
            t.employeeId
        ),
        index("ix_hr_leave_request_org_status").on(t.orgId, t.status),
        index("ix_hr_leave_request_org_employee_start").on(
            t.orgId,
            t.employeeId,
            t.startDate
        ),
        index("ix_hr_leave_request_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_leave_request_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_leave_request_days_computed",
            sql`${t.daysComputed} > ${sql.raw(String(LEAVE_DAYS_MIN))}`
        ),
        check(
            "ck_hr_leave_request_dates_order",
            sql`${t.endDate} >= ${t.startDate}`
        ),
        check(
            "ck_hr_leave_request_reason_len",
            lengthBetween(t.reason, 0, LEAVE_REASON_MAX_LENGTH)
        ),
        check(
            "ck_hr_leave_request_decision_note_len",
            lengthBetween(
                t.decisionNote,
                0,
                LEAVE_DECISION_NOTE_MAX_LENGTH
            )
        ),
    ]
)
export type HrLeaveRequest = typeof hrLeaveRequests.$inferSelect
export type NewHrLeaveRequest = typeof hrLeaveRequests.$inferInsert

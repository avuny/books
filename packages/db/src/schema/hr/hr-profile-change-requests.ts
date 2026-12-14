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
  SELF_SERVICE_DECISION_NOTE_MAX_LENGTH,
  SELF_SERVICE_PROFILE_CHANGE_STATUSES,
  SELF_SERVICE_PROPOSED_VALUE_MAX_LENGTH,
  SELF_SERVICE_PROPOSED_VALUE_MIN_LENGTH,
} from "@avuny/contracts/self-service"
import {
  lengthBetween,
  pk,
  timestamptz,
  timestamps,
} from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
  SELF_SERVICE_PROFILE_CHANGE_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_PROFILE_CHANGE_REQUESTS: one record per employee request to correct
 * their own profile (HR 12, #471).
 *
 * Flow: created PENDING by the linked employee (`request_change:hr-self`);
 * decided exactly once — APPROVED or REJECTED — by an HR approver holding
 * `decide:hr-self` who is never the requester (SPEC §4 H12, D-SS-1).
 * A decided request cannot change state again. DRAFT exists in the CHECK
 * for a future create-as-draft step; v1 creates PENDING directly and the
 * service refuses a decide on a DRAFT row with
 * HR_SELF_PROFILE_CHANGE_REQUEST_INVALID_STATE.
 *
 * Integrity:
 *  - ux_hr_profile_change_request_org_id (org_id, id) is the unique target
 *    the row resolves against by convention.
 *  - employee_id is a SOFT reference to hr_employees.id: a plain uuid with
 *    NO foreign key. The owning service validates that it exists in the
 *    same organization (D-EMP-1) — expenses soft-reference precedent
 *    (hr_expense_claims.employee_id).
 *  - requested_by is a SOFT reference to the user who created the request:
 *    a plain uuid with NO foreign key. Self-decision is refused on it
 *    (H12).
 *  - decided_by is a SOFT reference to the user who decided: a plain uuid
 *    with NO foreign key.
 *  - status is text + a CHECK built from the contracts constants, not a
 *    pgEnum.
 *  - proposed_value is NEVER written to the activity log (it may carry a
 *    corrected national id or birth date — H7); only the field name is
 *    logged.
 *  - Indexes cover the employee's requests (org_id, employee_id), the
 *    approvals inbox (org_id, status) and the list ordering
 *    (org_id, created_at).
 *  - No deleted_at column: requests are append-only history (H8) and are
 *    never deleted; disabling the module never deletes data (H11).
 */
export const hrProfileChangeRequests = pgTable(
  "hr_profile_change_requests",
  {
    id: pk(),
    orgId: orgRef(),
    employeeId: uuid("employee_id").notNull(),
    field: text("field").notNull(),
    // A request always carries a proposed value in v1: contracts
    // `CreateProfileChangeRequestSchema` requires a non-empty string,
    // and `ProfileChangeRequestDtoSchema.proposedValue` is a plain
    // string, so the column is NOT NULL (no clear-a-field flow in v1).
    proposedValue: text("proposed_value").notNull(),
    requestedBy: uuid("requested_by").notNull(),
    status: text("status").notNull().default("PENDING"),
    decidedBy: uuid("decided_by"),
    decisionNote: text("decision_note"),
    decidedAt: timestamptz("decided_at"),
    ...timestamps(),
  },
  (t) => [
    unique("ux_hr_profile_change_request_org_id").on(t.orgId, t.id),
    index("ix_hr_profile_change_request_org_employee").on(
      t.orgId,
      t.employeeId
    ),
    index("ix_hr_profile_change_request_org_status").on(t.orgId, t.status),
    index("ix_hr_profile_change_request_org_created").on(t.orgId, t.createdAt),
    check(
      "ck_hr_profile_change_request_status",
      sql`${t.status} IN (${statusList})`
    ),
    check(
      "ck_hr_profile_change_request_field_len",
      // No contracts constant names the field-name bound (the allow-list
      // itself is the enum); the DB bound stays the literal 64.
      lengthBetween(t.field, 1, 64)
    ),
    check(
      "ck_hr_profile_change_request_proposed_value_len",
      lengthBetween(
        t.proposedValue,
        SELF_SERVICE_PROPOSED_VALUE_MIN_LENGTH,
        SELF_SERVICE_PROPOSED_VALUE_MAX_LENGTH
      )
    ),
    check(
      "ck_hr_profile_change_request_decision_note_len",
      lengthBetween(
        t.decisionNote,
        0,
        SELF_SERVICE_DECISION_NOTE_MAX_LENGTH
      )
    ),
  ]
)
export type HrProfileChangeRequest =
  typeof hrProfileChangeRequests.$inferSelect
export type NewHrProfileChangeRequest =
  typeof hrProfileChangeRequests.$inferInsert

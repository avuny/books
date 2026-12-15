import { sql } from "drizzle-orm"
import { check, index, integer, jsonb, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import {
    REVIEW_STATUSES,
} from "@avuny/contracts/performance"
import { pk, softDelete, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    REVIEW_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_REVIEWS: one record per employee review in a cycle (HR 10, #474).
 *
 * Flow: Created for an ACTIVE employee only (D-PERF-10) in a cycle.
 * Status moves DRAFT → IN_PROGRESS → SUBMITTED → REVIEWED through
 * PATCH (D-PERF-17) and REVIEWED → CLOSED through the close endpoint,
 * which enforces R1: the employee's goals in the cycle must sum to
 * 10000 bps (HR_REVIEW_WEIGHTS_INCOMPLETE, D-PERF-13). A CLOSED
 * review is read-only (R2); corrections are new hr_review_revisions
 * rows with a reason. Only a non-CLOSED review in a non-CLOSED cycle
 * can be deleted (D-PERF-2).
 *
 * Integrity:
 *  - ux_hr_review_org_id (org_id, id) is the composite FK target for
 *    future HR children of a review row.
 *  - cycle_id is a SOFT reference to hr_review_cycles.id and
 *    employee_id is a SOFT reference to hr_employees.id: plain uuids
 *    with NO foreign keys (D-EMP-1, D-REC-1). The owning service
 *    validates that both exist in the same organization.
 *  - template_id is a SOFT reference to hr_review_templates.id
 *    (nullable: the cycle may have no template); a plain uuid with NO
 *    foreign key.
 *  - self_sections / manager_sections are jsonb snapshot copies of
 *    the template's sections at creation (arrays of { key, title,
 *    text, rating }); rating_scale is the jsonb snapshot of the
 *    template's rating scale (nullable when the cycle has no
 *    template). jsonb content is validated against the contracts Zod
 *    schemas in the service and carries no DB CHECK.
 *  - final_rating is an integer with no range CHECK: the scale is
 *    data, so the service validates the rating against the review's
 *    snapshotted rating scale.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - created_by is the user who created the review (a plain uuid,
 *    no FK).
 *  - Indexes cover the cycle view (org_id, cycle_id), the employee
 *    view (org_id, employee_id) and the status list (org_id, status).
 *
 * Not expressible here:
 *  - R1 (weights sum), the ACTIVE-employee rule, the close-time
 *    refusals and the closed-cycle read-only rule are
 *    service-enforced.
 *  - R4 visibility (employee, direct manager, HR with read_all) is a
 *    scope rule applied in the service (D-PERF-9); there is no
 *    read_sensitive action for reviews.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrReviews = pgTable(
    "hr_reviews",
    {
        id: pk(),
        orgId: orgRef(),
        cycleId: uuid("cycle_id").notNull(),
        employeeId: uuid("employee_id").notNull(),
        templateId: uuid("template_id"),
        status: text("status").notNull().default("DRAFT"),
        selfSections: jsonb("self_sections").notNull(),
        managerSections: jsonb("manager_sections").notNull(),
        ratingScale: jsonb("rating_scale"),
        finalRating: integer("final_rating"),
        submittedAt: timestamptz("submitted_at"),
        reviewedAt: timestamptz("reviewed_at"),
        closedAt: timestamptz("closed_at"),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_review_org_id").on(t.orgId, t.id),
        index("ix_hr_review_org_cycle").on(t.orgId, t.cycleId),
        index("ix_hr_review_org_employee").on(t.orgId, t.employeeId),
        index("ix_hr_review_org_status").on(t.orgId, t.status),
        check(
            "ck_hr_review_status",
            sql`${t.status} IN (${statusList})`
        ),
    ]
)
export type HrReview = typeof hrReviews.$inferSelect
export type NewHrReview = typeof hrReviews.$inferInsert

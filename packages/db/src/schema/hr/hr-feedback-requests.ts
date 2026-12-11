import { sql } from "drizzle-orm"
import { boolean, check, index, jsonb, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import {
    FEEDBACK_REQUEST_STATUSES,
} from "@avuny/contracts/performance"
import { pk, softDelete, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    FEEDBACK_REQUEST_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_FEEDBACK_REQUESTS: one record per 360 feedback invitation on a
 * review (HR 10, #474).
 *
 * Flow: Created by HR or the manager while the review is IN_PROGRESS
 * (D-PERF-6). The respondent is the named employee; anonymity is a
 * per-request flag, anonymous by default (D-PERF-20). The respondent
 * submits through PATCH (D-PERF-17: status INVITED → SUBMITTED
 * carries the response). Aggregates show only when the responder
 * count reaches the org setting
 * `hr_performance.anonymous_feedback_min_responders` (R3, D-PERF-7);
 * below the threshold neither the aggregate nor the count is shown.
 *
 * Integrity:
 *  - ux_hr_feedback_request_org_id (org_id, id) is the composite FK
 *    target for future HR children of a feedback row.
 *  - review_id is a SOFT reference to hr_reviews.id and
 *    respondent_id is a SOFT reference to hr_employees.id: plain
 *    uuids with NO foreign keys (D-EMP-1, D-REC-1). The owning
 *    service validates that both exist in the same organization.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - response is jsonb ({ rating?, text? }), validated against the
 *    contracts Zod schema in the service; it carries no DB CHECK.
 *  - created_by is the user who created the request (a plain uuid,
 *    no FK).
 *  - Indexes cover the review's requests (org_id, review_id) and the
 *    respondent view (org_id, respondent_id, status).
 *
 * Not expressible here:
 *  - R3 (aggregation + minimum responder count) is service-enforced.
 *  - The respondent-only submit rule is service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrFeedbackRequests = pgTable(
    "hr_feedback_requests",
    {
        id: pk(),
        orgId: orgRef(),
        reviewId: uuid("review_id").notNull(),
        respondentId: uuid("respondent_id").notNull(),
        isAnonymous: boolean("is_anonymous").notNull().default(true),
        status: text("status").notNull().default("INVITED"),
        response: jsonb("response"),
        submittedAt: timestamptz("submitted_at"),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_feedback_request_org_id").on(t.orgId, t.id),
        index("ix_hr_feedback_request_org_review").on(t.orgId, t.reviewId),
        index("ix_hr_feedback_request_org_respondent").on(
            t.orgId,
            t.respondentId,
            t.status
        ),
        check(
            "ck_hr_feedback_request_status",
            sql`${t.status} IN (${statusList})`
        ),
    ]
)
export type HrFeedbackRequest = typeof hrFeedbackRequests.$inferSelect
export type NewHrFeedbackRequest = typeof hrFeedbackRequests.$inferInsert

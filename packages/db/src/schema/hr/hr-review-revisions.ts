import { sql } from "drizzle-orm"
import { check, index, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import {
    REVIEW_REVISION_FIELD_MAX_LENGTH,
    REVIEW_REVISION_REASON_MAX_LENGTH,
    REVIEW_REVISION_REASON_MIN_LENGTH,
} from "@avuny/contracts/performance"
import { lengthBetween, pk, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

/**
 * HR_REVIEW_REVISIONS: append-only log of corrections to reviews
 * (HR 10, #474; R2, D-PERF-8, job-history precedent). One row per
 * tracked change.
 *
 * Integrity:
 *  - ux_hr_review_revision_org_id (org_id, id) is the composite
 *    FK target for future HR children of a revision row.
 *  - review_id is a SOFT reference to hr_reviews.id: a plain uuid
 *    with NO foreign key. The owning service validates that the
 *    review exists in the same organization; a missing review is a
 *    service-layer error, never a DB failure (D-EMP-1).
 *  - changed_field names the review column that changed (e.g.
 *    "status", "final_rating", "manager_sections"); old_value /
 *    new_value carry the previous and new values as text.
 *  - reason is required on every row: every correction is
 *    explainable (SPEC §4 R2).
 *  - No softDelete: history rows are never deleted.
 *
 * Not expressible here:
 *  - Append-only: no route updates or deletes a revision row, ever
 *    (enforced in the service — there is no update/delete endpoint
 *    and the repository exposes insert + list only).
 *  - Every correction writes its row in the same transaction as the
 *    change itself (SPEC R2).
 */
export const hrReviewRevisions = pgTable(
    "hr_review_revisions",
    {
        id: pk(),
        orgId: orgRef(),
        reviewId: uuid("review_id").notNull(),
        changedField: text("changed_field").notNull(),
        oldValue: text("old_value"),
        newValue: text("new_value"),
        reason: text("reason").notNull(),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
    },
    (t) => [
        unique("ux_hr_review_revision_org_id").on(t.orgId, t.id),
        index("ix_hr_review_revision_org_review").on(t.orgId, t.reviewId),
        check(
            "ck_hr_review_revision_changed_field_len",
            lengthBetween(
                t.changedField,
                1,
                REVIEW_REVISION_FIELD_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_review_revision_reason_len",
            lengthBetween(
                t.reason,
                REVIEW_REVISION_REASON_MIN_LENGTH,
                REVIEW_REVISION_REASON_MAX_LENGTH
            )
        ),
    ]
)
export type HrReviewRevision = typeof hrReviewRevisions.$inferSelect
export type NewHrReviewRevision = typeof hrReviewRevisions.$inferInsert

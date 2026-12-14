import { sql } from "drizzle-orm"
import { check, date, index, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import {
    REVIEW_CYCLE_NAME_MAX_LENGTH,
    REVIEW_CYCLE_STATUSES,
} from "@avuny/contracts/performance"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    REVIEW_CYCLE_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_REVIEW_CYCLES: one record per review period (HR 10, #474).
 *
 * Flow: Created DRAFT, opened (status moves through PATCH, D-PERF-17),
 * closed through the close endpoint (D-PERF-4: all its reviews must
 * be CLOSED first). A CLOSED cycle is read-only (R2); corrections are
 * new hr_review_revisions rows with a reason. Templates nest under
 * the cycle (D-PERF-3); `template_id` is the cycle's active template
 * and is nullable because a cycle is created before its template.
 *
 * Integrity:
 *  - ux_hr_review_cycle_org_id (org_id, id) is the composite FK
 *    target for future HR children of a cycle row.
 *  - template_id is a SOFT reference to hr_review_templates.id: a
 *    plain uuid with NO foreign key (D-REC-1). The owning service
 *    validates that a supplied template exists in the same
 *    organization; a missing template is a service-layer error, never
 *    a DB failure.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - period_end must not precede period_start (DB CHECK).
 *  - created_by is the user who created the cycle (a plain uuid,
 *    no FK).
 *  - Indexes cover the cycle list (org_id, status) and the template
 *    lookup (org_id, template_id).
 *
 * Not expressible here:
 *  - The close-with-open-reviews refusal is service-enforced
 *    (HR_REVIEW_CYCLE_INVALID_STATE).
 *  - The delete-with-reviews refusal is service-enforced
 *    (HR_REVIEW_CYCLE_REFERENCED).
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrReviewCycles = pgTable(
    "hr_review_cycles",
    {
        id: pk(),
        orgId: orgRef(),
        name: text("name").notNull(),
        periodStart: date("period_start").notNull(),
        periodEnd: date("period_end").notNull(),
        status: text("status").notNull().default("DRAFT"),
        templateId: uuid("template_id"),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_review_cycle_org_id").on(t.orgId, t.id),
        index("ix_hr_review_cycle_org_status").on(t.orgId, t.status),
        index("ix_hr_review_cycle_org_template").on(t.orgId, t.templateId),
        check(
            "ck_hr_review_cycle_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_review_cycle_name_len",
            lengthBetween(t.name, 1, REVIEW_CYCLE_NAME_MAX_LENGTH)
        ),
        check(
            "ck_hr_review_cycle_period",
            sql`${t.periodEnd} >= ${t.periodStart}`
        ),
    ]
)
export type HrReviewCycle = typeof hrReviewCycles.$inferSelect
export type NewHrReviewCycle = typeof hrReviewCycles.$inferInsert

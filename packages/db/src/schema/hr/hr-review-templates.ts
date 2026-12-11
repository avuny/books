import { sql } from "drizzle-orm"
import { boolean, check, index, jsonb, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import {
    REVIEW_TEMPLATE_NAME_MAX_LENGTH,
} from "@avuny/contracts/performance"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

/**
 * HR_REVIEW_TEMPLATES: one record per review template (HR 10, #474).
 *
 * Flow: Created under a cycle (D-PERF-1: templates are nested rows;
 * they have their own table but no registry resource and no separate
 * permission surface). `sections` and `rating_scale` are data (SPEC
 * §1): the rating scale lives on the template, not in code. Creating
 * a review copies the template's sections and rating scale into the
 * review row, so later template edits never rewrite a running review.
 * An inactive template cannot start new reviews.
 *
 * Integrity:
 *  - ux_hr_review_template_org_id (org_id, id) is the composite FK
 *    target for future HR children of a template row.
 *  - cycle_id is a SOFT reference to hr_review_cycles.id: a plain
 *    uuid with NO foreign key (D-REC-1). The owning service validates
 *    that the cycle exists in the same organization.
 *  - sections is jsonb (an array of { key, title, description?,
 *    sortOrder }); rating_scale is jsonb ({ min, max, labels }). Both
 *    are validated against the contracts Zod schemas in the service;
 *    jsonb content carries no DB CHECK.
 *  - created_by is the user who created the template (a plain uuid,
 *    no FK).
 *  - Indexes cover the template list of a cycle (org_id, cycle_id).
 *
 * Not expressible here:
 *  - The sections/rating-scale shape is service-enforced (Zod).
 *  - The delete-with-reviews refusal is service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrReviewTemplates = pgTable(
    "hr_review_templates",
    {
        id: pk(),
        orgId: orgRef(),
        cycleId: uuid("cycle_id").notNull(),
        name: text("name").notNull(),
        sections: jsonb("sections").notNull(),
        ratingScale: jsonb("rating_scale").notNull(),
        isActive: boolean("is_active").notNull().default(true),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_review_template_org_id").on(t.orgId, t.id),
        index("ix_hr_review_template_org_cycle").on(t.orgId, t.cycleId),
        check(
            "ck_hr_review_template_name_len",
            lengthBetween(t.name, 1, REVIEW_TEMPLATE_NAME_MAX_LENGTH)
        ),
    ]
)
export type HrReviewTemplate = typeof hrReviewTemplates.$inferSelect
export type NewHrReviewTemplate = typeof hrReviewTemplates.$inferInsert

import { sql } from "drizzle-orm"
import { check, index, integer, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import {
    JOB_OPENING_DESCRIPTION_MAX_LENGTH,
    JOB_OPENING_STATUSES,
} from "@avuny/contracts/recruitment"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    JOB_OPENING_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_JOB_OPENINGS: one record per job opening (HR 08, #472).
 *
 * Flow: Created DRAFT from the openings form (or API); the status moves
 * through OPEN / ON_HOLD / FILLED / CLOSED by PATCH (D-REC-18), FILLED
 * and CLOSED terminal. Never hard-deleted in normal flows (soft
 * delete); delete is refused while applications exist (TEST-PLAN.md
 * delete rule).
 *
 * Integrity:
 *  - ux_hr_job_opening_org_id (org_id, id) is the composite FK target
 *    for future HR children of an opening row.
 *  - position_id is a SOFT reference to hr_positions.id: a plain uuid
 *    with NO foreign key (D-REC-1). The owning service validates that
 *    the position exists in the same organization at creation; a
 *    position deleted afterwards leaves the opening row intact.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - headcount is null when no headcount is set (D-REC-16); the
 *    derived hiredCount / remainingCount live on the DTO, not here.
 *  - created_by is the user who created the opening (a plain uuid,
 *    no FK).
 *  - Indexes cover the openings list (org_id, status), the position
 *    lookup (org_id, position_id) and the list ordering
 *    (org_id, created_at).
 *
 * Not expressible here:
 *  - The status transitions and the delete-with-applications refusal
 *    are service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrJobOpenings = pgTable(
    "hr_job_openings",
    {
        id: pk(),
        orgId: orgRef(),
        positionId: uuid("position_id").notNull(),
        status: text("status").notNull().default("DRAFT"),
        headcount: integer("headcount"),
        descriptionEn: text("description_en"),
        descriptionAr: text("description_ar"),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_job_opening_org_id").on(t.orgId, t.id),
        index("ix_hr_job_opening_org_status").on(t.orgId, t.status),
        index("ix_hr_job_opening_org_position").on(t.orgId, t.positionId),
        index("ix_hr_job_opening_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_job_opening_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_job_opening_description_en_len",
            lengthBetween(
                t.descriptionEn,
                0,
                JOB_OPENING_DESCRIPTION_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_job_opening_description_ar_len",
            lengthBetween(
                t.descriptionAr,
                0,
                JOB_OPENING_DESCRIPTION_MAX_LENGTH
            )
        ),
    ]
)
export type HrJobOpening = typeof hrJobOpenings.$inferSelect
export type NewHrJobOpening = typeof hrJobOpenings.$inferInsert

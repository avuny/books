import { sql } from "drizzle-orm"
import { boolean, check, index, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import {
    CHECKLIST_TEMPLATE_DESCRIPTION_MAX_LENGTH,
    CHECKLIST_TEMPLATE_NAME_MAX_LENGTH,
    CHECKLIST_TEMPLATE_TYPES,
} from "@avuny/contracts/onboarding"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const typeList = sql.raw(
    CHECKLIST_TEMPLATE_TYPES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_CHECKLIST_TEMPLATES: one record per onboarding/offboarding checklist
 * template (HR 09, #473).
 *
 * Flow: Created by HR; items live in hr_checklist_template_items.
 * Starting an instance snapshots the template's items into
 * hr_checklist_instance_items, so later template edits never rewrite a
 * running checklist. An inactive template cannot start new instances.
 * Never hard-deleted in normal flows (soft delete); delete is refused
 * while instances exist (TEST-PLAN.md delete rule).
 *
 * Integrity:
 *  - ux_hr_checklist_template_org_id (org_id, id) is the composite FK
 *    target for future HR children of a template row.
 *  - type is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - created_by is the user who created the template (a plain uuid,
 *    no FK).
 *  - Indexes cover the template list (org_id, type) and the list
 *    ordering (org_id, created_at).
 *
 * Not expressible here:
 *  - The delete-with-instances refusal is service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrChecklistTemplates = pgTable(
    "hr_checklist_templates",
    {
        id: pk(),
        orgId: orgRef(),
        type: text("type").notNull().default("ONBOARDING"),
        nameEn: text("name_en").notNull(),
        nameAr: text("name_ar").notNull(),
        descriptionEn: text("description_en"),
        descriptionAr: text("description_ar"),
        isActive: boolean("is_active").notNull().default(true),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_checklist_template_org_id").on(t.orgId, t.id),
        index("ix_hr_checklist_template_org_type").on(t.orgId, t.type),
        index("ix_hr_checklist_template_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_checklist_template_type",
            sql`${t.type} IN (${typeList})`
        ),
        check(
            "ck_hr_checklist_template_name_en_len",
            lengthBetween(
                t.nameEn,
                1,
                CHECKLIST_TEMPLATE_NAME_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_checklist_template_name_ar_len",
            lengthBetween(
                t.nameAr,
                1,
                CHECKLIST_TEMPLATE_NAME_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_checklist_template_description_en_len",
            lengthBetween(
                t.descriptionEn,
                0,
                CHECKLIST_TEMPLATE_DESCRIPTION_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_checklist_template_description_ar_len",
            lengthBetween(
                t.descriptionAr,
                0,
                CHECKLIST_TEMPLATE_DESCRIPTION_MAX_LENGTH
            )
        ),
    ]
)
export type HrChecklistTemplate = typeof hrChecklistTemplates.$inferSelect
export type NewHrChecklistTemplate = typeof hrChecklistTemplates.$inferInsert

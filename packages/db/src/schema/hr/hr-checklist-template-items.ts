import { sql } from "drizzle-orm"
import {
    boolean,
    check,
    index,
    integer,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    CHECKLIST_ITEM_OWNER_ROLES,
    CHECKLIST_ITEM_TITLE_MAX_LENGTH,
} from "@avuny/contracts/onboarding"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const ownerRoleList = sql.raw(
    CHECKLIST_ITEM_OWNER_ROLES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_CHECKLIST_TEMPLATE_ITEMS: one row per item of a checklist template
 * (HR 09, #473). Items are nested rows: they have their own table but
 * no registry resource and no separate permission surface (D-ONB-8);
 * they are managed through the template endpoints.
 *
 * Flow: Created with the template (or added later); `dueOffsetDays`
 * counts from the instance start date, 0 means the first day.
 * `sortOrder` orders items inside the template. Starting an instance
 * copies each item into hr_checklist_instance_items.
 *
 * Integrity:
 *  - ux_hr_checklist_template_item_org_id (org_id, id) is the composite
 *    FK target for future HR children of an item row.
 *  - template_id is a SOFT reference to hr_checklist_templates.id: a
 *    plain uuid with NO foreign key. The owning service validates that
 *    the template exists in the same organization at creation; a
 *    template deleted afterwards leaves the item row intact (the
 *    instance snapshot already copied it).
 *  - owner_role is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - created_by is the user who created the item (a plain uuid, no FK).
 *  - Indexes cover the template's items (org_id, template_id,
 *    sort_order).
 *
 * Not expressible here:
 *  - The template-exists validation is service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrChecklistTemplateItems = pgTable(
    "hr_checklist_template_items",
    {
        id: pk(),
        orgId: orgRef(),
        templateId: uuid("template_id").notNull(),
        titleEn: text("title_en").notNull(),
        titleAr: text("title_ar").notNull(),
        ownerRole: text("owner_role").notNull(),
        dueOffsetDays: integer("due_offset_days").notNull().default(0),
        sortOrder: integer("sort_order").notNull().default(0),
        isRequired: boolean("is_required").notNull().default(true),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_checklist_template_item_org_id").on(t.orgId, t.id),
        index("ix_hr_checklist_template_item_org_template").on(
            t.orgId,
            t.templateId,
            t.sortOrder
        ),
        check(
            "ck_hr_checklist_template_item_owner_role",
            sql`${t.ownerRole} IN (${ownerRoleList})`
        ),
        check(
            "ck_hr_checklist_template_item_title_en_len",
            lengthBetween(
                t.titleEn,
                1,
                CHECKLIST_ITEM_TITLE_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_checklist_template_item_title_ar_len",
            lengthBetween(
                t.titleAr,
                1,
                CHECKLIST_ITEM_TITLE_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_checklist_template_item_due_offset_days",
            sql`${t.dueOffsetDays} >= 0`
        ),
        check(
            "ck_hr_checklist_template_item_sort_order",
            sql`${t.sortOrder} >= 0`
        ),
    ]
)
export type HrChecklistTemplateItem =
    typeof hrChecklistTemplateItems.$inferSelect
export type NewHrChecklistTemplateItem =
    typeof hrChecklistTemplateItems.$inferInsert

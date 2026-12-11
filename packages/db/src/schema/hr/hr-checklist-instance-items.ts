import { sql } from "drizzle-orm"
import {
    boolean,
    check,
    date,
    index,
    integer,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    CHECKLIST_ITEM_NOTE_MAX_LENGTH,
    CHECKLIST_INSTANCE_ITEM_STATUSES,
    CHECKLIST_ITEM_OWNER_ROLES,
} from "@avuny/contracts/onboarding"
import { lengthBetween, pk, softDelete, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    CHECKLIST_INSTANCE_ITEM_STATUSES.map((s) => `'${s}'`).join(", ")
)
const ownerRoleList = sql.raw(
    CHECKLIST_ITEM_OWNER_ROLES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_CHECKLIST_INSTANCE_ITEMS: one row per item of a checklist instance
 * (HR 09, #473). Items are nested rows: they have their own table but
 * no registry resource and no separate permission surface (D-ONB-8);
 * they are managed through the instance endpoints.
 *
 * Flow: Snapshotted from the template at instance creation (title,
 * owner role, due date, sort order, required). PENDING → COMPLETED or
 * SKIPPED; a skipped required item is refused by the service; a
 * completed or skipped item may be reopened to PENDING. Completing an
 * item may carry a note — for an offboarding template this is where an
 * exit interview answer is recorded (D-ONB-11). My-tasks lists items
 * assigned to the signed-in user plus the user's own employee items
 * (D-ONB-10).
 *
 * Integrity:
 *  - ux_hr_checklist_instance_item_org_id (org_id, id) is the composite
 *    FK target for future HR children of an item row.
 *  - instance_id is a SOFT reference to hr_checklist_instances.id: a
 *    plain uuid with NO foreign key. The owning service validates that
 *    the instance exists in the same organization at creation.
 *  - template_item_id is a SOFT reference to the template item the row
 *    was snapshotted from: a plain uuid with NO foreign key, null when
 *    the template item no longer exists.
 *  - assignee_user_id is a SOFT reference to the user assigned the
 *    item: a plain uuid with NO foreign key, null until assigned.
 *  - status and owner_role are text + CHECKs built from the contracts
 *    constants (SPEC §3), not pgEnums.
 *  - due_date is a business-day date (YYYY-MM-DD, H3).
 *  - completed_at is null until the item is COMPLETED.
 *  - completed_by is the user who completed the item (a plain uuid,
 *    no FK), null until completed.
 *  - created_by is the user who created the item (a plain uuid,
 *    no FK): the instance creator, set at snapshot time.
 *  - Indexes cover the instance's items (org_id, instance_id,
 *    sort_order) and the my-tasks list (org_id, assignee_user_id,
 *    status).
 *
 * Not expressible here:
 *  - The skip-required refusal, the instance-exists validation and the
 *    completion/skip/reopen transitions are service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrChecklistInstanceItems = pgTable(
    "hr_checklist_instance_items",
    {
        id: pk(),
        orgId: orgRef(),
        instanceId: uuid("instance_id").notNull(),
        templateItemId: uuid("template_item_id"),
        titleEn: text("title_en").notNull(),
        titleAr: text("title_ar").notNull(),
        ownerRole: text("owner_role").notNull(),
        assigneeUserId: uuid("assignee_user_id"),
        dueDate: date("due_date"),
        sortOrder: integer("sort_order").notNull().default(0),
        isRequired: boolean("is_required").notNull().default(true),
        status: text("status").notNull().default("PENDING"),
        note: text("note"),
        completedBy: uuid("completed_by"),
        completedAt: timestamptz("completed_at"),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_checklist_instance_item_org_id").on(t.orgId, t.id),
        index("ix_hr_checklist_instance_item_org_instance").on(
            t.orgId,
            t.instanceId,
            t.sortOrder
        ),
        index("ix_hr_checklist_instance_item_org_assignee").on(
            t.orgId,
            t.assigneeUserId,
            t.status
        ),
        check(
            "ck_hr_checklist_instance_item_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_checklist_instance_item_owner_role",
            sql`${t.ownerRole} IN (${ownerRoleList})`
        ),
        check(
            "ck_hr_checklist_instance_item_note_len",
            lengthBetween(t.note, 0, CHECKLIST_ITEM_NOTE_MAX_LENGTH)
        ),
        check(
            "ck_hr_checklist_instance_item_completed_at",
            sql`(${t.status} = 'COMPLETED' AND ${t.completedAt} IS NOT NULL) OR (${t.status} <> 'COMPLETED' AND ${t.completedAt} IS NULL)`
        ),
        check(
            "ck_hr_checklist_instance_item_completed_by",
            sql`(${t.status} = 'COMPLETED' AND ${t.completedBy} IS NOT NULL) OR (${t.status} <> 'COMPLETED' AND ${t.completedBy} IS NULL)`
        ),
    ]
)
export type HrChecklistInstanceItem =
    typeof hrChecklistInstanceItems.$inferSelect
export type NewHrChecklistInstanceItem =
    typeof hrChecklistInstanceItems.$inferInsert

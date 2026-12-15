import { sql } from "drizzle-orm"
import { check, index, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import {
    ASSET_HANDOVER_NOTE_MAX_LENGTH,
    ASSET_HANDOVER_STATUSES,
} from "@avuny/contracts/onboarding"
import { lengthBetween, pk, softDelete, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    ASSET_HANDOVER_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_ASSET_HANDOVERS: one row per asset handed over during an onboarding
 * or offboarding checklist (HR 09, #473).
 *
 * Flow: Created under an instance (PENDING); marked HANDED_OVER when
 * the asset is returned or received, recording who handed it over and
 * when. Handovers are managed through the instance endpoints; they
 * have no registry resource (D-ONB-12).
 *
 * Integrity:
 *  - ux_hr_asset_handover_org_id (org_id, id) is the composite FK
 *    target for future HR children of a handover row.
 *  - instance_id is a SOFT reference to hr_checklist_instances.id: a
 *    plain uuid with NO foreign key. The owning service validates that
 *    the instance exists in the same organization at creation.
 *  - asset_id is a SOFT reference to the extras asset (module 15):
 *    a plain uuid with NO foreign key. The extras module has not
 *    landed, so no target table exists yet; the service stores the id
 *    the caller supplies and resolves it against extras when it lands.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - handed_at / handed_by are null until the handover is HANDED_OVER.
 *  - note is the optional note recorded at creation or completion.
 *  - created_by is the user who recorded the handover (a plain uuid,
 *    no FK).
 *  - Indexes cover the instance's handovers (org_id, instance_id) and
 *    the pending handovers (org_id, asset_id, status).
 *
 * Not expressible here:
 *  - The instance-exists validation and the asset resolution against
 *    extras are service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrAssetHandovers = pgTable(
    "hr_asset_handovers",
    {
        id: pk(),
        orgId: orgRef(),
        instanceId: uuid("instance_id").notNull(),
        assetId: uuid("asset_id").notNull(),
        status: text("status").notNull().default("PENDING"),
        handedBy: uuid("handed_by"),
        handedAt: timestamptz("handed_at"),
        note: text("note"),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_asset_handover_org_id").on(t.orgId, t.id),
        index("ix_hr_asset_handover_org_instance").on(t.orgId, t.instanceId),
        index("ix_hr_asset_handover_org_asset_status").on(
            t.orgId,
            t.assetId,
            t.status
        ),
        check(
            "ck_hr_asset_handover_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_asset_handover_handed_at",
            sql`(${t.status} = 'HANDED_OVER' AND ${t.handedAt} IS NOT NULL) OR (${t.status} <> 'HANDED_OVER' AND ${t.handedAt} IS NULL)`
        ),
        check(
            "ck_hr_asset_handover_handed_by",
            sql`(${t.status} = 'HANDED_OVER' AND ${t.handedBy} IS NOT NULL) OR (${t.status} <> 'HANDED_OVER' AND ${t.handedBy} IS NULL)`
        ),
        check(
            "ck_hr_asset_handover_note_len",
            lengthBetween(t.note, 0, ASSET_HANDOVER_NOTE_MAX_LENGTH)
        ),
    ]
)
export type HrAssetHandover = typeof hrAssetHandovers.$inferSelect
export type NewHrAssetHandover = typeof hrAssetHandovers.$inferInsert

import { sql } from "drizzle-orm"
import {
    check,
    index,
    pgTable,
    text,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core"
import {
    EMAIL_ADDRESS_MAX_LENGTH,
    EMAIL_SUPPRESSION_REASONS,
    EMAIL_SUPPRESSION_SOURCES,
} from "@avuny/contracts/email"
import {
    createdAt,
    isNormalized,
    lengthBetween,
    pk,
    timestamptz,
} from "../_helpers.js"
import { organizations } from "../organization/organizations.js"
import { users } from "../user/users.js"

const reasonList = sql.raw(
    EMAIL_SUPPRESSION_REASONS.map((s) => `'${s}'`).join(", ")
)
const sourceList = sql.raw(
    EMAIL_SUPPRESSION_SOURCES.map((s) => `'${s}'`).join(", ")
)

/**
 * EMAIL_SUPPRESSIONS: addresses that must not be dispatched to
 * (email SPEC §5.3, D-EMAIL-6). Suppression is absolute and checked at
 * enqueue and again at dispatch (EMAIL-R2); it blocks marketing mail
 * only, never transactional (EMAIL-R1).
 *
 * Flow: unsubscribe / manual entries are per-organization
 * (org_id set); hard bounce and spam complaint write platform-global
 * entries (org_id NULL) in the webhook transaction (EMAIL-R4). A
 * tenant request can never create a global entry — only the webhook
 * path or a platform admin can (SPEC §5.7, service-enforced). Removal
 * is soft (removed_at / removed_by); global bounce/complaint entries
 * are not tenant-removable (service-enforced).
 *
 * Integrity:
 *  - org_id is NULLABLE by design (NULL = platform-global), so this
 *    table cannot use orgRef(); the FK to organizations is restrict.
 *    RLS/tenant scoping reaches a row when org_id matches the tenant;
 *    global rows are readable platform-wide as read-only entries.
 *  - Two partial unique indexes because NULLs are distinct: one active
 *    entry per (org_id, address) for organization scope, one active
 *    entry per (address) for platform scope. Soft-removed rows fall
 *    out of both, so re-suppressing after removal inserts a new row
 *    and history is preserved.
 *  - address is NORMALIZED (trim + lowercase) with a CHECK, so a
 *    case-variant of a suppressed address is suppressed (SPEC §5.7).
 *  - reason / source are text + CHECKs from the contracts constants.
 *  - source_send_id is a SOFT reference to the send that produced the
 *    entry (no FK; SPEC §5.3). removed_by references users (restrict).
 *  - No updated_at: entries are created and soft-removed, never edited.
 *
 * Not expressible here:
 *  - Consent withdrawal and its suppression entry commit in one
 *    transaction for an unsubscribe (EMAIL-R5).
 *  - Soft-bounce escalation (three soft bounces -> per-organization
 *    suppression, EMAIL-R4) is counted by the service.
 */
export const emailSuppressions = pgTable(
    "email_suppressions",
    {
        id: pk(),
        orgId: uuid("org_id").references(() => organizations.id, {
            onDelete: "restrict",
        }),
        address: text("address").notNull(),
        reason: text("reason").notNull(),
        source: text("source").notNull(),
        sourceSendId: uuid("source_send_id"),
        removedAt: timestamptz("removed_at"),
        removedBy: uuid("removed_by").references(() => users.id, {
            onDelete: "restrict",
        }),
        createdAt: createdAt(),
    },
    (t) => [
        uniqueIndex("ux_email_suppression_org_address_active")
            .on(t.orgId, t.address)
            .where(sql`${t.orgId} IS NOT NULL AND ${t.removedAt} IS NULL`),
        uniqueIndex("ux_email_suppression_global_address_active")
            .on(t.address)
            .where(sql`${t.orgId} IS NULL AND ${t.removedAt} IS NULL`),
        index("ix_email_suppression_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_email_suppression_reason",
            sql`${t.reason} IN (${reasonList})`
        ),
        check(
            "ck_email_suppression_source",
            sql`${t.source} IN (${sourceList})`
        ),
        check(
            "ck_email_suppression_address_len",
            lengthBetween(t.address, 1, EMAIL_ADDRESS_MAX_LENGTH)
        ),
        check(
            "ck_email_suppression_address_normalized",
            isNormalized(t.address)
        ),
    ]
)
export type EmailSuppression = typeof emailSuppressions.$inferSelect
export type NewEmailSuppression = typeof emailSuppressions.$inferInsert

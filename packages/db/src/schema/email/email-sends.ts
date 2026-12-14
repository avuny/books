import { sql } from "drizzle-orm"
import {
    check,
    index,
    integer,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    EMAIL_ADDRESS_MAX_LENGTH,
    EMAIL_BODY_HTML_MAX_LENGTH,
    EMAIL_BODY_TEXT_MAX_LENGTH,
    EMAIL_BODY_TEXT_MIN_LENGTH,
    EMAIL_FROM_NAME_MAX_LENGTH,
    EMAIL_SEND_STATUSES,
    EMAIL_SOURCE_MODULES,
    EMAIL_SUBJECT_MAX_LENGTH,
    EMAIL_SUBJECT_MIN_LENGTH,
} from "@avuny/contracts/email"
import {
    isNormalized,
    lengthBetween,
    pk,
    timestamps,
    timestamptz,
} from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { users } from "../user/users.js"

const statusList = sql.raw(
    EMAIL_SEND_STATUSES.map((s) => `'${s}'`).join(", ")
)
const sourceModuleList = sql.raw(
    EMAIL_SOURCE_MODULES.map((s) => `'${s}'`).join(", ")
)

/**
 * EMAIL_SENDS: one accepted marketing-email batch (email SPEC §5.1).
 * Platform-owned sending infrastructure; CRM campaign is the first
 * consumer (source_module = 'crm_campaign').
 *
 * Flow: created QUEUED when a send is accepted — recipients resolved,
 * deduplicated and snapshotted, quota consumed (EMAIL-R6/R8) — then
 * SENDING while the worker dispatches, SENT when every recipient
 * reached a terminal dispatch state. FAILED = the batch could not be
 * dispatched at all; CANCELLED = cancelled before dispatch completed.
 * Delivery outcomes arrive by webhook after SENT and update recipients,
 * never the batch (SPEC §3.1).
 *
 * Integrity:
 *  - ux_email_send_org_id (org_id, id) is the composite FK target for
 *    email_send_recipients.
 *  - source_id is a SOFT reference to the consumer's record (campaign
 *    id): no FK into consumer tables (SPEC §5.1).
 *  - subject / body_text / body_html / from_name / reply_to are content
 *    and identity SNAPSHOTS at acceptance; later campaign or settings
 *    edits never rewrite a batch (EMAIL-R6/R7). body_html NULL =
 *    text-only send; reply_to NULL = platform no-reply.
 *  - status / source_module are text + CHECKs built from the contracts
 *    constants, not pgEnums. Length CHECKs mirror the contracts limits.
 *  - recipient_count >= deliverable_count >= 0: deliverable is the
 *    quota-consumed count (recipients passing consent + suppression at
 *    enqueue).
 *  - created_by references the global users table (restrict); NULL only
 *    for system sends (none in v1).
 *  - Indexes: (org_id, source_module, source_id, created_at) for send
 *    history per consumer record; (status, queued_at) for the worker
 *    claim query.
 *
 * Not expressible here:
 *  - Allowed status transitions are service-enforced; status never
 *    changes through a generic update (SPEC §3.1).
 *  - Zero-deliverable refusal (EMAIL_NO_RECIPIENTS), quota refusal
 *    whole-batch (EMAIL-R8) and the module gate (EMAIL-R9) are
 *    service-enforced at acceptance.
 *  - No deleted_at: sends are append-only history and are never
 *    deleted; disabling a consumer module cancels QUEUED batches and
 *    retains all data (EMAIL-R9).
 */
export const emailSends = pgTable(
    "email_sends",
    {
        id: pk(),
        orgId: orgRef(),
        sourceModule: text("source_module").notNull(),
        sourceId: uuid("source_id").notNull(),
        subject: text("subject").notNull(),
        bodyText: text("body_text").notNull(),
        bodyHtml: text("body_html"),
        fromName: text("from_name").notNull(),
        replyTo: text("reply_to"),
        status: text("status").notNull().default("QUEUED"),
        recipientCount: integer("recipient_count").notNull(),
        deliverableCount: integer("deliverable_count").notNull(),
        createdBy: uuid("created_by").references(() => users.id, {
            onDelete: "restrict",
        }),
        queuedAt: timestamptz("queued_at"),
        sentAt: timestamptz("sent_at"),
        cancelledAt: timestamptz("cancelled_at"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_email_send_org_id").on(t.orgId, t.id),
        index("ix_email_send_org_source_created").on(
            t.orgId,
            t.sourceModule,
            t.sourceId,
            t.createdAt
        ),
        index("ix_email_send_status_queued").on(t.status, t.queuedAt),
        check("ck_email_send_status", sql`${t.status} IN (${statusList})`),
        check(
            "ck_email_send_source_module",
            sql`${t.sourceModule} IN (${sourceModuleList})`
        ),
        check(
            "ck_email_send_subject_len",
            lengthBetween(
                t.subject,
                EMAIL_SUBJECT_MIN_LENGTH,
                EMAIL_SUBJECT_MAX_LENGTH
            )
        ),
        check(
            "ck_email_send_body_text_len",
            lengthBetween(
                t.bodyText,
                EMAIL_BODY_TEXT_MIN_LENGTH,
                EMAIL_BODY_TEXT_MAX_LENGTH
            )
        ),
        check(
            "ck_email_send_body_html_len",
            lengthBetween(t.bodyHtml, 0, EMAIL_BODY_HTML_MAX_LENGTH)
        ),
        check(
            "ck_email_send_from_name_len",
            lengthBetween(t.fromName, 1, EMAIL_FROM_NAME_MAX_LENGTH)
        ),
        check(
            "ck_email_send_reply_to_len",
            lengthBetween(t.replyTo, 1, EMAIL_ADDRESS_MAX_LENGTH)
        ),
        check(
            "ck_email_send_reply_to_normalized",
            sql`${t.replyTo} IS NULL OR ${isNormalized(t.replyTo)}`
        ),
        check(
            "ck_email_send_counts",
            sql`${t.recipientCount} >= ${t.deliverableCount} AND ${t.deliverableCount} >= 0`
        ),
    ]
)
export type EmailSend = typeof emailSends.$inferSelect
export type NewEmailSend = typeof emailSends.$inferInsert

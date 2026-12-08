import { sql } from "drizzle-orm"
import {
    check,
    foreignKey,
    index,
    integer,
    pgTable,
    text,
    unique,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core"
import {
    EMAIL_ADDRESS_MAX_LENGTH,
    EMAIL_DISPLAY_NAME_MAX_LENGTH,
    EMAIL_RECIPIENT_SKIP_REASONS,
    EMAIL_RECIPIENT_STATUSES,
} from "@avuny/contracts/email"
import {
    isNormalized,
    lengthBetween,
    pk,
    timestamps,
    timestamptz,
} from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { emailSends } from "./email-sends.js"

const statusList = sql.raw(
    EMAIL_RECIPIENT_STATUSES.map((s) => `'${s}'`).join(", ")
)
const skipReasonList = sql.raw(
    EMAIL_RECIPIENT_SKIP_REASONS.map((s) => `'${s}'`).join(", ")
)

/**
 * EMAIL_SEND_RECIPIENTS: one resolved addressee of one send batch
 * (email SPEC §5.2), snapshotted at acceptance (EMAIL-R6).
 *
 * Flow: created QUEUED (or immediately SUPPRESSED / SKIPPED with a
 * skip_reason when consent, suppression or address resolution refuses
 * it at enqueue); the worker claims QUEUED -> SENDING per recipient so
 * two workers never dispatch the same recipient twice (SPEC §5.7),
 * then SENT with provider_message_id set, or FAILED after retries.
 * Webhooks move SENT -> DELIVERED and stamp bounced / complained /
 * unsubscribed; opened_at / clicked_at exist from day one but are not
 * recorded in v1 (tracking deferred, D-EMAIL-8).
 *
 * Integrity:
 *  - (org_id, send_id) is a composite FK into email_sends (org_id, id),
 *    so a recipient can never belong to another organization's batch.
 *    onDelete restrict: batches are history and are never deleted.
 *  - ux_email_send_recipient_org_id (org_id, id) is the composite FK
 *    target for future tenant-scoped children.
 *  - address is the NORMALIZED snapshot (trim + lowercase); the
 *    normalized CHECK keeps suppression/consent/dedupe lookups exact
 *    (SPEC §5.7). Unique (send_id, address): one row per address per
 *    batch — duplicates resolve to a single recipient (EMAIL-R6).
 *  - lead_id / party_id are SOFT references (no FKs into CRM or Party
 *    tables); at most one is set (ck_email_send_recipient_one_addressee).
 *    Both NULL is allowed for a future consumer with neither.
 *  - status / skip_reason are text + CHECKs from the contracts
 *    constants. skip_reason is set only for SUPPRESSED / SKIPPED rows
 *    (service-enforced pairing).
 *  - attempt_count >= 0 counts dispatch retries.
 *  - Indexes: (org_id, address) for per-address history and soft-bounce
 *    escalation (EMAIL-R4), (send_id, status) for batch counts,
 *    (provider_message_id) partial for webhook mapping. The recipient
 *    id itself is also the provider metadata key (SPEC §5.2).
 *
 * Not expressible here:
 *  - Consent + suppression are re-checked at dispatch, not only at
 *    enqueue (EMAIL-R2/R3); the refusal is recorded on this row.
 *  - Hard bounce / complaint write platform-global suppressions and
 *    unsubscribe writes consent withdrawal + suppression in the webhook
 *    transaction (EMAIL-R4/R5) — service-enforced.
 */
export const emailSendRecipients = pgTable(
    "email_send_recipients",
    {
        id: pk(),
        orgId: orgRef(),
        sendId: uuid("send_id").notNull(),
        address: text("address").notNull(),
        displayName: text("display_name"),
        leadId: uuid("lead_id"),
        partyId: uuid("party_id"),
        status: text("status").notNull().default("QUEUED"),
        skipReason: text("skip_reason"),
        providerMessageId: text("provider_message_id"),
        attemptCount: integer("attempt_count").notNull().default(0),
        sentAt: timestamptz("sent_at"),
        deliveredAt: timestamptz("delivered_at"),
        bouncedAt: timestamptz("bounced_at"),
        complainedAt: timestamptz("complained_at"),
        unsubscribedAt: timestamptz("unsubscribed_at"),
        openedAt: timestamptz("opened_at"),
        clickedAt: timestamptz("clicked_at"),
        ...timestamps(),
    },
    (t) => [
        foreignKey({
            columns: [t.orgId, t.sendId],
            foreignColumns: [emailSends.orgId, emailSends.id],
            name: "fk_email_send_recipient_org_send",
        }).onDelete("restrict"),
        unique("ux_email_send_recipient_org_id").on(t.orgId, t.id),
        uniqueIndex("ux_email_send_recipient_send_address").on(
            t.sendId,
            t.address
        ),
        index("ix_email_send_recipient_org_address").on(t.orgId, t.address),
        index("ix_email_send_recipient_send_status").on(t.sendId, t.status),
        index("ix_email_send_recipient_provider_message")
            .on(t.providerMessageId)
            .where(sql`${t.providerMessageId} IS NOT NULL`),
        check(
            "ck_email_send_recipient_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_email_send_recipient_skip_reason",
            sql`${t.skipReason} IS NULL OR ${t.skipReason} IN (${skipReasonList})`
        ),
        check(
            "ck_email_address_len",
            lengthBetween(t.address, 1, EMAIL_ADDRESS_MAX_LENGTH)
        ),
        check(
            "ck_email_send_recipient_address_normalized",
            isNormalized(t.address)
        ),
        check(
            "ck_email_send_recipient_display_name_len",
            lengthBetween(t.displayName, 0, EMAIL_DISPLAY_NAME_MAX_LENGTH)
        ),
        check(
            "ck_email_send_recipient_one_addressee",
            sql`NOT (${t.leadId} IS NOT NULL AND ${t.partyId} IS NOT NULL)`
        ),
        check(
            "ck_email_send_recipient_attempt_count",
            sql`${t.attemptCount} >= 0`
        ),
    ]
)
export type EmailSendRecipient = typeof emailSendRecipients.$inferSelect
export type NewEmailSendRecipient = typeof emailSendRecipients.$inferInsert

import { sql } from "drizzle-orm"
import {
    check,
    foreignKey,
    index,
    jsonb,
    pgTable,
    text,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core"
import { EMAIL_DELIVERY_EVENT_TYPES } from "@avuny/contracts/email"
import { createdAt, pk, timestamptz } from "../_helpers.js"
import { organizations } from "../organization/organizations.js"
import { emailSendRecipients } from "./email-send-recipients.js"

const typeList = sql.raw(
    EMAIL_DELIVERY_EVENT_TYPES.map((s) => `'${s}'`).join(", ")
)

/**
 * EMAIL_DELIVERY_EVENTS: provider webhook events, ingested once
 * (email SPEC §5.5). Append-only audit of what the provider reported;
 * recipient state is derived/applied from these in occurred-at order
 * per recipient (EMAIL-R12).
 *
 * Flow: the webhook path verifies the provider signature, inserts the
 * event, and applies it to the recipient (delivered/bounced/
 * complained/unsubscribed stamps, suppression writes per EMAIL-R4/R5)
 * in one transaction. An unverifiable or replayed event changes
 * nothing. OPENED/CLICKED exist in the vocabulary from day one;
 * tracking is deferred in v1 (D-EMAIL-8).
 *
 * Integrity:
 *  - Unique (provider, provider_event_id) is the idempotency key: a
 *    replayed webhook inserts nothing twice.
 *  - send_recipient_id FK -> email_send_recipients.id (restrict:
 *    recipients are history and are never deleted). NULL when the
 *    event cannot be mapped to a recipient; org_id is then NULL too
 *    (resolved from the recipient when mapped), so org_id is nullable
 *    and cannot use orgRef(). Tenant scoping reaches a row through
 *    org_id when mapped; unmapped rows are platform-visible only.
 *  - type is text + CHECK from the contracts constants.
 *  - payload is the trimmed provider payload for audit/debug — the one
 *    deliberate jsonb here; it is evidence, not configuration.
 *  - occurred_at is the provider timestamp; created_at is ingestion
 *    time. No updated_at: events are immutable.
 *  - Index (send_recipient_id, occurred_at) for per-recipient replay
 *    order; (org_id, occurred_at) for tenant event listing.
 */
export const emailDeliveryEvents = pgTable(
    "email_delivery_events",
    {
        id: pk(),
        orgId: uuid("org_id").references(() => organizations.id, {
            onDelete: "restrict",
        }),
        sendRecipientId: uuid("send_recipient_id"),
        provider: text("provider").notNull(),
        providerEventId: text("provider_event_id").notNull(),
        type: text("type").notNull(),
        occurredAt: timestamptz("occurred_at").notNull(),
        payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
        createdAt: createdAt(),
    },
    (t) => [
        uniqueIndex("ux_email_delivery_event_provider_event").on(
            t.provider,
            t.providerEventId
        ),
        index("ix_email_delivery_event_recipient_occurred").on(
            t.sendRecipientId,
            t.occurredAt
        ),
        index("ix_email_delivery_event_org_occurred").on(
            t.orgId,
            t.occurredAt
        ),
        check("ck_email_delivery_event_type", sql`${t.type} IN (${typeList})`),
        check(
            "ck_email_delivery_event_mapping_pair",
            sql`(${t.sendRecipientId} IS NULL) = (${t.orgId} IS NULL)`
        ),
        // #997 follow-up: the recipient must belong to the row's own organization. The single-column
        // reference allowed one org's org_id next to another org's recipient; this composite key
        // points at the unique (org_id, id) that already exists on email_send_recipients.
        foreignKey({
            name: "email_delivery_events_org_recipient_fk",
            columns: [t.orgId, t.sendRecipientId],
            foreignColumns: [emailSendRecipients.orgId, emailSendRecipients.id],
        }).onDelete("restrict"),
    ]
)
export type EmailDeliveryEvent = typeof emailDeliveryEvents.$inferSelect
export type NewEmailDeliveryEvent = typeof emailDeliveryEvents.$inferInsert

import { relations } from "drizzle-orm"
import { emailConsents } from "./email-consents.js"
import { emailDeliveryEvents } from "./email-delivery-events.js"
import { emailOrgSettings } from "./email-org-settings.js"
import { emailSendRecipients } from "./email-send-recipients.js"
import { emailSends } from "./email-sends.js"
import { emailSuppressions } from "./email-suppressions.js"

// email_sends owns its recipients through the composite FK
// (org_id, send_id) -> (org_id, id). source_id is a soft reference
// into the consumer module (campaign), so there is intentionally no
// relation to consumer tables here.
export const emailSendsRelations = relations(emailSends, ({ many }) => ({
    recipients: many(emailSendRecipients),
}))

// lead_id / party_id are soft references (no FK), so there is
// intentionally no relation to leads or parties here.
export const emailSendRecipientsRelations = relations(
    emailSendRecipients,
    ({ one, many }) => ({
        send: one(emailSends, {
            fields: [emailSendRecipients.orgId, emailSendRecipients.sendId],
            references: [emailSends.orgId, emailSends.id],
        }),
        deliveryEvents: many(emailDeliveryEvents),
    })
)

export const emailDeliveryEventsRelations = relations(
    emailDeliveryEvents,
    ({ one }) => ({
        recipient: one(emailSendRecipients, {
            fields: [emailDeliveryEvents.sendRecipientId],
            references: [emailSendRecipients.id],
        }),
    })
)

// Suppressions and consents are keyed by normalized address, not by
// FK to a person record; org_id on suppressions may be NULL
// (platform-global). No relations beyond the organization FK, which
// follows the repo convention of not relating to organizations/users.
export const emailSuppressionsRelations = relations(
    emailSuppressions,
    () => ({})
)

export const emailConsentsRelations = relations(emailConsents, () => ({}))

export const emailOrgSettingsRelations = relations(
    emailOrgSettings,
    () => ({})
)

import { sql } from "drizzle-orm"
import { check, pgTable, text, uuid } from "drizzle-orm/pg-core"
import {
    EMAIL_ADDRESS_MAX_LENGTH,
    EMAIL_FOOTER_LINE_MAX_LENGTH,
    EMAIL_FROM_NAME_MAX_LENGTH,
} from "@avuny/contracts/email"
import { isNormalized, lengthBetween, timestamps } from "../_helpers.js"
import { organizations } from "../organization/organizations.js"

/**
 * EMAIL_ORG_SETTINGS: per-organization marketing-email identity
 * (email SPEC §5.6, D-EMAIL-3). Module-owned typed settings per the
 * #914 direction: typed columns, no JSONB catch-all.
 *
 * Flow: one row per organization, created on first save. Before that
 * the service returns platform defaults — from_name falls back to the
 * organization display name, reply_to to the platform no-reply on the
 * marketing subdomain, footer_line to none. Every send snapshots the
 * resolved from_name / reply_to onto email_sends, so later settings
 * edits never rewrite a batch (EMAIL-R6/R7).
 *
 * Integrity:
 *  - org_id is the PK and an FK to organizations with onDelete cascade:
 *    settings are owned by the organization row (the one settings
 *    exception to restrict). No separate id column — the organization
 *    is the identity.
 *  - from_name / footer_line length CHECKs mirror the contracts
 *    limits; reply_to is a validated, NORMALIZED address (service
 *    validates format, the CHECK pins the stored form).
 *  - NULL in any field means "use the platform default", never an
 *    empty string (length CHECKs start at 1 where a value is present).
 *
 * Not expressible here:
 *  - The From domain is always the platform marketing subdomain in v1;
 *    per-organization custom domains are a later phase (D-EMAIL-2).
 *    No organization may send as another organization or as the
 *    platform (EMAIL-R7, service-enforced).
 */
export const emailOrgSettings = pgTable(
    "email_org_settings",
    {
        orgId: uuid("org_id")
            .primaryKey()
            .references(() => organizations.id, { onDelete: "cascade" }),
        fromName: text("from_name"),
        replyTo: text("reply_to"),
        footerLine: text("footer_line"),
        ...timestamps(),
    },
    (t) => [
        check(
            "ck_email_org_settings_from_name_len",
            lengthBetween(t.fromName, 1, EMAIL_FROM_NAME_MAX_LENGTH)
        ),
        check(
            "ck_email_org_settings_reply_to_len",
            lengthBetween(t.replyTo, 1, EMAIL_ADDRESS_MAX_LENGTH)
        ),
        check(
            "ck_email_org_settings_reply_to_normalized",
            sql`${t.replyTo} IS NULL OR ${isNormalized(t.replyTo)}`
        ),
        check(
            "ck_email_org_settings_footer_line_len",
            lengthBetween(t.footerLine, 0, EMAIL_FOOTER_LINE_MAX_LENGTH)
        ),
    ]
)
export type EmailOrgSettings = typeof emailOrgSettings.$inferSelect
export type NewEmailOrgSettings = typeof emailOrgSettings.$inferInsert

import { sql } from "drizzle-orm"
import {
    check,
    index,
    pgTable,
    text,
    unique,
    uniqueIndex,
} from "drizzle-orm/pg-core"
import {
    EMAIL_ADDRESS_MAX_LENGTH,
    EMAIL_CONSENT_EVIDENCE_MAX_LENGTH,
    EMAIL_CONSENT_SOURCES,
    EMAIL_CONSENT_STATUSES,
} from "@avuny/contracts/email"
import {
    isNormalized,
    lengthBetween,
    pk,
    timestamps,
    timestamptz,
} from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    EMAIL_CONSENT_STATUSES.map((s) => `'${s}'`).join(", ")
)
const sourceList = sql.raw(
    EMAIL_CONSENT_SOURCES.map((s) => `'${s}'`).join(", ")
)

/**
 * EMAIL_CONSENTS: explicit marketing consent per (organization,
 * address) (email SPEC §5.4, D-EMAIL-5). No GRANTED record = no
 * dispatch, checked at enqueue and again at dispatch (EMAIL-R3). No
 * grandfathered lists, no double opt-in in v1.
 *
 * Flow: one row per (org_id, address), upserted on each consent act —
 * GRANTED with its source and evidence note, or WITHDRAWN. Withdrawing
 * consent and unsubscribing are the same act from two sides: either
 * writes both this withdrawal and the per-organization suppression
 * entry in one transaction (EMAIL-R5). Re-granting requires a new
 * explicit consent act; re-enrolling in a campaign never undoes an
 * unsubscribe.
 *
 * Integrity:
 *  - Unique (org_id, address): exactly one current consent state per
 *    address per organization. ux_email_consent_org_id (org_id, id) is
 *    the composite FK target convention for tenant children.
 *  - address is NORMALIZED (trim + lowercase) with a CHECK, matching
 *    the suppression lookup form (SPEC §5.7).
 *  - status / source are text + CHECKs from the contracts constants.
 *    Source UNSUBSCRIBE arrives only via the unsubscribe path
 *    (service-enforced).
 *  - evidence is a free-text note (where/when consent was given),
 *    length-capped; never a document store.
 *  - granted_at / withdrawn_at hold the latest transition stamps; the
 *    full transition history lives in the audit log (EMAIL-R10).
 *  - Index (org_id, status) for consent list filters.
 */
export const emailConsents = pgTable(
    "email_consents",
    {
        id: pk(),
        orgId: orgRef(),
        address: text("address").notNull(),
        status: text("status").notNull(),
        source: text("source").notNull(),
        evidence: text("evidence"),
        grantedAt: timestamptz("granted_at"),
        withdrawnAt: timestamptz("withdrawn_at"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_email_consent_org_id").on(t.orgId, t.id),
        uniqueIndex("ux_email_consent_org_address").on(t.orgId, t.address),
        index("ix_email_consent_org_status").on(t.orgId, t.status),
        check("ck_email_consent_status", sql`${t.status} IN (${statusList})`),
        check("ck_email_consent_source", sql`${t.source} IN (${sourceList})`),
        check(
            "ck_email_consent_address_len",
            lengthBetween(t.address, 1, EMAIL_ADDRESS_MAX_LENGTH)
        ),
        check("ck_email_consent_address_normalized", isNormalized(t.address)),
        check(
            "ck_email_consent_evidence_len",
            lengthBetween(t.evidence, 0, EMAIL_CONSENT_EVIDENCE_MAX_LENGTH)
        ),
    ]
)
export type EmailConsent = typeof emailConsents.$inferSelect
export type NewEmailConsent = typeof emailConsents.$inferInsert

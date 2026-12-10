import { sql } from "drizzle-orm"
import {
    bigint,
    char,
    check,
    date,
    index,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    OFFER_STATUSES,
    OFFER_TERMS_NOTE_MAX_LENGTH,
} from "@avuny/contracts/recruitment"
import {
    isCurrency,
    lengthBetween,
    pk,
    softDelete,
    timestamps,
    timestamptz,
} from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    OFFER_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_OFFERS: one record per offer made to an application (HR 08, #472).
 *
 * Flow: Created DRAFT from the application screen (or API). Terms
 * change only while DRAFT (PATCH, D-REC-24). Approval goes through
 * `approve` (D-REC-24): DRAFT -> SENT, and the actor who created the
 * offer cannot approve it (H12, HR_OFFER_SELF_APPROVAL, 403). The
 * candidate's response is recorded through `record-outcome`:
 * SENT -> ACCEPTED / DECLINED / EXPIRED. Delete is refused unless
 * the offer is DRAFT. Never hard-deleted in normal flows (soft
 * delete).
 *
 * Integrity:
 *  - ux_hr_offer_org_id (org_id, id) is the composite FK target for
 *    future HR children of an offer row.
 *  - application_id is a SOFT reference to hr_applications.id: a
 *    plain uuid with NO foreign key (D-REC-1). The owning service
 *    validates that the application exists in the same organization
 *    at creation.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - Proposed terms are sensitive (H7 / D-REC-4): salary_amount is
 *    integer minor units (H2) with salary_currency the ISO code;
 *    start_date is a business date (YYYY-MM-DD, H3). Terms are
 *    masked without read_sensitive:hr-offer and never appear in
 *    list DTOs.
 *  - created_by is the user who created the offer (a plain uuid,
 *    no FK): self-approval is refused on it (H12). decided_by is
 *    the user who approved or recorded the outcome (a plain uuid,
 *    no FK).
 *  - Indexes cover the application's offers (org_id, application_id)
 *    and the status filter (org_id, status).
 *
 * Not expressible here:
 *  - The DRAFT-only edit/delete rule, the H12 self-approval refusal
 *    and the approve/record-outcome transitions are service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrOffers = pgTable(
    "hr_offers",
    {
        id: pk(),
        orgId: orgRef(),
        applicationId: uuid("application_id").notNull(),
        status: text("status").notNull().default("DRAFT"),
        salaryAmount: bigint("salary_amount", { mode: "number" }),
        salaryCurrency: char("salary_currency", { length: 3 }),
        startDate: date("start_date"),
        termsNote: text("terms_note"),
        expiresAt: timestamptz("expires_at"),
        createdBy: uuid("created_by").notNull(),
        decidedBy: uuid("decided_by"),
        decidedAt: timestamptz("decided_at"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_offer_org_id").on(t.orgId, t.id),
        index("ix_hr_offer_org_application").on(t.orgId, t.applicationId),
        index("ix_hr_offer_org_status").on(t.orgId, t.status),
        check(
            "ck_hr_offer_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_offer_salary_currency",
            isCurrency(t.salaryCurrency)
        ),
        check(
            "ck_hr_offer_terms_note_len",
            lengthBetween(t.termsNote, 0, OFFER_TERMS_NOTE_MAX_LENGTH)
        ),
    ]
)
export type HrOffer = typeof hrOffers.$inferSelect
export type NewHrOffer = typeof hrOffers.$inferInsert

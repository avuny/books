import { sql } from "drizzle-orm"
import {
    boolean,
    check,
    index,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    APPLICANT_EMAIL_MAX_LENGTH,
    APPLICANT_FULL_NAME_MAX_LENGTH,
    APPLICANT_PHONE_MAX_LENGTH,
    APPLICANT_SOURCES,
    APPLICANT_STATUSES,
} from "@avuny/contracts/recruitment"
import {
    lengthBetween,
    pk,
    softDelete,
    timestamps,
    timestamptz,
} from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    APPLICANT_STATUSES.map((s) => `'${s}'`).join(", ")
)
const sourceList = sql.raw(
    APPLICANT_SOURCES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_APPLICANTS: one record per applicant (HR 08, #472).
 *
 * Flow: Created ACTIVE from the applicants form (or API). Consent is
 * captured at application creation (D-REC-12): the application
 * service stamps consent_given / consent_given_at. Withdrawal goes
 * through withdraw-consent (D-REC-26): status becomes WITHDRAWN and
 * the personal fields (full_name, email, phone) are nulled in the
 * same transaction; the row and the aggregate counts stay. The
 * retention batch (D-REC-27) nulls the same fields for applicants
 * whose retention period expired. Never hard-deleted in normal flows
 * (soft delete); delete is refused while applications exist
 * (TEST-PLAN.md delete rule).
 *
 * Integrity:
 *  - ux_hr_applicant_org_id (org_id, id) is the composite FK target
 *    for future HR children of an applicant row.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum. source is the same.
 *  - full_name is nullable so the retention flow can null it; the
 *    service enforces a non-empty name at creation.
 *  - email is stored lowercase and trimmed (service-normalised);
 *    phone is stored as entered (service-validated).
 *  - CVs attach through the AttachmentStore with target
 *    hr_applicant (D-REC-10); no file bytes live here.
 *  - created_by is the user who created the applicant (a plain
 *    uuid, no FK).
 *  - Indexes cover the duplicate lookup (org_id, email) and
 *    (org_id, phone), the list (org_id, status) and the list
 *    ordering (org_id, created_at).
 *
 * Not expressible here:
 *  - Duplicate detection is a warning, never a refusal (D-REC-9):
 *    the service returns matching applicants on create and the
 *    caller links manually. No unique constraint on email/phone.
 *  - The withdrawal and retention anonymisation are service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrApplicants = pgTable(
    "hr_applicants",
    {
        id: pk(),
        orgId: orgRef(),
        fullName: text("full_name"),
        email: text("email"),
        phone: text("phone"),
        source: text("source"),
        consentGiven: boolean("consent_given").notNull().default(false),
        consentGivenAt: timestamptz("consent_given_at"),
        status: text("status").notNull().default("ACTIVE"),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_applicant_org_id").on(t.orgId, t.id),
        index("ix_hr_applicant_org_email").on(t.orgId, t.email),
        index("ix_hr_applicant_org_phone").on(t.orgId, t.phone),
        index("ix_hr_applicant_org_status").on(t.orgId, t.status),
        index("ix_hr_applicant_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_applicant_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_applicant_source",
            sql`${t.source} IN (${sourceList})`
        ),
        check(
            "ck_hr_applicant_full_name_len",
            lengthBetween(t.fullName, 1, APPLICANT_FULL_NAME_MAX_LENGTH)
        ),
        check(
            "ck_hr_applicant_email_len",
            lengthBetween(t.email, 0, APPLICANT_EMAIL_MAX_LENGTH)
        ),
        check(
            "ck_hr_applicant_phone_len",
            lengthBetween(t.phone, 0, APPLICANT_PHONE_MAX_LENGTH)
        ),
    ]
)
export type HrApplicant = typeof hrApplicants.$inferSelect
export type NewHrApplicant = typeof hrApplicants.$inferInsert

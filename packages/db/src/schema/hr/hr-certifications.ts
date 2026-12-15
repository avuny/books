import { sql } from "drizzle-orm"
import {
    check,
    date,
    index,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    CERTIFICATION_NAME_MAX_LENGTH,
    CERTIFICATION_NUMBER_MAX_LENGTH,
    CERTIFICATION_REVOKED_REASON_MAX_LENGTH,
} from "@avuny/contracts/training"
import { lengthBetween, pk, softDelete, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

/**
 * HR_CERTIFICATIONS: one certification held by one employee
 * (HR 11, #475, D-TRN-6).
 *
 * Flow: Recorded manually (no auto-issue on pass in v1). Renewal is
 * a new row; history is append-only. Validity (REVOKED / EXPIRED /
 * EXPIRING / VALID / NO_EXPIRY) is derived in the organization time
 * zone from expires_on/revoked_at and is never stored. Delete is a
 * soft void via the revoke fields + audit; hard delete is refused
 * once reminders/attachments exist (HR_CERTIFICATION_REFERENCED).
 * Certificate documents attach through the attachments module
 * (target hr_certification, D-TRN-7); no bytes live here.
 *
 * Integrity:
 *  - ux_hr_certification_org_id (org_id, id) is the composite FK
 *    target for reminder rows.
 *  - employee_id is a SOFT reference to hr_employees.id and
 *    course_id a nullable SOFT reference to hr_courses.id: plain
 *    uuids with NO foreign keys (D-EMP-1, D-REC-1). The owning
 *    service validates both exist in the same organization.
 *  - name_en/name_ar are a snapshot (defaulted from the course at
 *    creation); ck_hr_certification_course_or_name keeps at least
 *    one of course/name present. expires_on defaults to issued_on +
 *    course validity_months when course-linked and not supplied,
 *    and is stored: later course edits never rewrite it.
 *  - issued_on/expires_on are dates in the organization time zone
 *    (R1); ck_hr_certification_expiry keeps expires_on >= issued_on.
 *  - certificate_number is detail-only in the DTO (D-TRN-14); it is
 *    not H7 sensitive and there is no read_sensitive action.
 *  - created_by is a plain uuid, no FK.
 *  - Indexes cover the employee view (org_id, employee_id), the
 *    course view (org_id, course_id), the expiring list
 *    (org_id, expires_on) and the mandatory-gap scan
 *    (org_id, employee_id, course_id).
 *
 * Not expressible here:
 *  - The expires_on default derivation and the hard-delete refusal
 *    are service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrCertifications = pgTable(
    "hr_certifications",
    {
        id: pk(),
        orgId: orgRef(),
        employeeId: uuid("employee_id").notNull(),
        courseId: uuid("course_id"),
        nameEn: text("name_en"),
        nameAr: text("name_ar"),
        certificateNumber: text("certificate_number"),
        issuedOn: date("issued_on").notNull(),
        expiresOn: date("expires_on"),
        revokedAt: timestamptz("revoked_at"),
        revokedReason: text("revoked_reason"),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_certification_org_id").on(t.orgId, t.id),
        index("ix_hr_certification_org_employee").on(t.orgId, t.employeeId),
        index("ix_hr_certification_org_course").on(t.orgId, t.courseId),
        index("ix_hr_certification_org_expires").on(t.orgId, t.expiresOn),
        index("ix_hr_certification_org_employee_course").on(
            t.orgId,
            t.employeeId,
            t.courseId
        ),
        check(
            "ck_hr_certification_name_en_len",
            lengthBetween(t.nameEn, 0, CERTIFICATION_NAME_MAX_LENGTH)
        ),
        check(
            "ck_hr_certification_name_ar_len",
            lengthBetween(t.nameAr, 0, CERTIFICATION_NAME_MAX_LENGTH)
        ),
        check(
            "ck_hr_certification_number_len",
            lengthBetween(
                t.certificateNumber,
                0,
                CERTIFICATION_NUMBER_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_certification_revoked_reason_len",
            lengthBetween(
                t.revokedReason,
                0,
                CERTIFICATION_REVOKED_REASON_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_certification_course_or_name",
            sql`${t.courseId} IS NOT NULL OR ${t.nameEn} IS NOT NULL OR ${t.nameAr} IS NOT NULL`
        ),
        check(
            "ck_hr_certification_expiry",
            sql`${t.expiresOn} IS NULL OR ${t.expiresOn} >= ${t.issuedOn}`
        ),
        check(
            "ck_hr_certification_revoked_reason",
            sql`${t.revokedReason} IS NULL OR ${t.revokedAt} IS NOT NULL`
        ),
    ]
)
export type HrCertification = typeof hrCertifications.$inferSelect
export type NewHrCertification = typeof hrCertifications.$inferInsert

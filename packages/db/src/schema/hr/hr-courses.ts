import { sql } from "drizzle-orm"
import {
    boolean,
    check,
    index,
    integer,
    pgTable,
    text,
    unique,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core"
import {
    COURSE_CODE_MAX_LENGTH,
    COURSE_DESCRIPTION_MAX_LENGTH,
    COURSE_DURATION_MINUTES_MAX,
    COURSE_DURATION_MINUTES_MIN,
    COURSE_NAME_MAX_LENGTH,
    COURSE_PROVIDER_NAME_MAX_LENGTH,
    COURSE_STATUSES,
    COURSE_VALIDITY_MONTHS_MAX,
    COURSE_VALIDITY_MONTHS_MIN,
} from "@avuny/contracts/training"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    COURSE_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_COURSES: one record per training course in the org catalog
 * (HR 11, #475, D-TRN-2).
 *
 * Flow: Created ACTIVE, archived through PATCH status when retired.
 * Delete is refused while sessions or certifications reference the
 * course (HR_COURSE_REFERENCED); archive instead. `mandatory` is org
 * data (mandatory for all active employees in v1, D-TRN-9), never a
 * statutory figure. No cost/money columns and no accounting posting
 * (course cost beyond an expense link is out of scope; the expense
 * link is deferred, named in D-TRN-2).
 *
 * Integrity:
 *  - ux_hr_course_org_id (org_id, id) is the composite FK target for
 *    future HR children of a course row.
 *  - ux_hr_course_org_code is a unique index on
 *    (org_id, lower(code)): the code is unique per organization
 *    case-insensitively (accounts ux_account_org_code precedent).
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - created_by is the user who created the course (a plain uuid,
 *    no FK).
 *  - Indexes cover the catalog list (org_id, status) and the
 *    mandatory-gap scan (org_id, mandatory, status).
 *
 * Not expressible here:
 *  - The delete-while-referenced refusal is service-enforced.
 *  - validity_months only seeds expires_on at certification
 *    creation; later course edits never rewrite certifications.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrCourses = pgTable(
    "hr_courses",
    {
        id: pk(),
        orgId: orgRef(),
        code: text("code").notNull(),
        nameEn: text("name_en").notNull(),
        nameAr: text("name_ar").notNull(),
        descriptionEn: text("description_en"),
        descriptionAr: text("description_ar"),
        durationMinutes: integer("duration_minutes").notNull(),
        providerName: text("provider_name"),
        mandatory: boolean("mandatory").notNull().default(false),
        validityMonths: integer("validity_months"),
        status: text("status").notNull().default("ACTIVE"),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_course_org_id").on(t.orgId, t.id),
        uniqueIndex("ux_hr_course_org_code").on(t.orgId, sql`lower(${t.code})`),
        index("ix_hr_course_org_status").on(t.orgId, t.status),
        index("ix_hr_course_org_mandatory").on(t.orgId, t.mandatory, t.status),
        check(
            "ck_hr_course_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_course_code_len",
            lengthBetween(t.code, 1, COURSE_CODE_MAX_LENGTH)
        ),
        check(
            "ck_hr_course_name_en_len",
            lengthBetween(t.nameEn, 1, COURSE_NAME_MAX_LENGTH)
        ),
        check(
            "ck_hr_course_name_ar_len",
            lengthBetween(t.nameAr, 1, COURSE_NAME_MAX_LENGTH)
        ),
        check(
            "ck_hr_course_description_en_len",
            lengthBetween(t.descriptionEn, 0, COURSE_DESCRIPTION_MAX_LENGTH)
        ),
        check(
            "ck_hr_course_description_ar_len",
            lengthBetween(t.descriptionAr, 0, COURSE_DESCRIPTION_MAX_LENGTH)
        ),
        check(
            "ck_hr_course_provider_name_len",
            lengthBetween(t.providerName, 0, COURSE_PROVIDER_NAME_MAX_LENGTH)
        ),
        check(
            "ck_hr_course_duration_minutes",
            sql`${t.durationMinutes} BETWEEN ${sql.raw(String(COURSE_DURATION_MINUTES_MIN))} AND ${sql.raw(String(COURSE_DURATION_MINUTES_MAX))}`
        ),
        check(
            "ck_hr_course_validity_months",
            sql`${t.validityMonths} IS NULL OR ${t.validityMonths} BETWEEN ${sql.raw(String(COURSE_VALIDITY_MONTHS_MIN))} AND ${sql.raw(String(COURSE_VALIDITY_MONTHS_MAX))}`
        ),
    ]
)
export type HrCourse = typeof hrCourses.$inferSelect
export type NewHrCourse = typeof hrCourses.$inferInsert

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
    TRAINING_SESSION_CAPACITY_MAX,
    TRAINING_SESSION_CAPACITY_MIN,
    TRAINING_SESSION_LOCATION_MAX_LENGTH,
    TRAINING_SESSION_STATUSES,
    TRAINING_SESSION_TITLE_MAX_LENGTH,
    TRAINING_SESSION_TRAINER_NAME_MAX_LENGTH,
} from "@avuny/contracts/training"
import { lengthBetween, pk, softDelete, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    TRAINING_SESSION_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_TRAINING_SESSIONS: one scheduled run of a course (HR 11, #475,
 * D-TRN-3).
 *
 * Flow: Created DRAFT, then SCHEDULED, then COMPLETED or CANCELLED
 * (status moves through PATCH; cancelling logs
 * hr_training_session.cancelled). Delete only while DRAFT with no
 * enrollments; otherwise cancel. starts_at/ends_at are instants,
 * displayed in the organization time zone. Capacity is required
 * positive and cannot shrink below seat-consuming enrollments.
 *
 * Integrity:
 *  - ux_hr_training_session_org_id (org_id, id) is the composite FK
 *    target for enrollment rows.
 *  - course_id is a SOFT reference to hr_courses.id and
 *    trainer_employee_id a SOFT reference to hr_employees.id: plain
 *    uuids with NO foreign keys (D-EMP-1, D-REC-1). The owning
 *    service validates both exist in the same organization.
 *    trainer_name is free text for an external trainer and may be
 *    empty when the trainer is an employee.
 *  - title_en/title_ar are nullable; the DTO falls back to the
 *    course name.
 *  - status is text + a CHECK built from the contracts constants,
 *    not a pgEnum. ck_hr_training_session_period keeps ends_at
 *    after starts_at.
 *  - created_by is a plain uuid, no FK.
 *  - Indexes cover the session list by course (org_id, course_id),
 *    by status/start (org_id, status, starts_at) and the calendar
 *    scan (org_id, starts_at).
 *
 * Not expressible here:
 *  - Capacity enforcement (AC1) is the enrollment transaction
 *    row-locking this row (D-TRN-5); no DB guard counts seats.
 *  - The capacity-shrink and delete refusals are service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrTrainingSessions = pgTable(
    "hr_training_sessions",
    {
        id: pk(),
        orgId: orgRef(),
        courseId: uuid("course_id").notNull(),
        titleEn: text("title_en"),
        titleAr: text("title_ar"),
        startsAt: timestamptz("starts_at").notNull(),
        endsAt: timestamptz("ends_at").notNull(),
        location: text("location"),
        capacity: integer("capacity").notNull(),
        trainerEmployeeId: uuid("trainer_employee_id"),
        trainerName: text("trainer_name"),
        status: text("status").notNull().default("DRAFT"),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_training_session_org_id").on(t.orgId, t.id),
        index("ix_hr_training_session_org_course").on(t.orgId, t.courseId),
        index("ix_hr_training_session_org_status").on(
            t.orgId,
            t.status,
            t.startsAt
        ),
        index("ix_hr_training_session_org_starts").on(t.orgId, t.startsAt),
        check(
            "ck_hr_training_session_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_training_session_title_en_len",
            lengthBetween(t.titleEn, 0, TRAINING_SESSION_TITLE_MAX_LENGTH)
        ),
        check(
            "ck_hr_training_session_title_ar_len",
            lengthBetween(t.titleAr, 0, TRAINING_SESSION_TITLE_MAX_LENGTH)
        ),
        check(
            "ck_hr_training_session_location_len",
            lengthBetween(t.location, 0, TRAINING_SESSION_LOCATION_MAX_LENGTH)
        ),
        check(
            "ck_hr_training_session_trainer_name_len",
            lengthBetween(
                t.trainerName,
                0,
                TRAINING_SESSION_TRAINER_NAME_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_training_session_capacity",
            sql`${t.capacity} BETWEEN ${sql.raw(String(TRAINING_SESSION_CAPACITY_MIN))} AND ${sql.raw(String(TRAINING_SESSION_CAPACITY_MAX))}`
        ),
        check(
            "ck_hr_training_session_period",
            sql`${t.endsAt} > ${t.startsAt}`
        ),
    ]
)
export type HrTrainingSession = typeof hrTrainingSessions.$inferSelect
export type NewHrTrainingSession = typeof hrTrainingSessions.$inferInsert

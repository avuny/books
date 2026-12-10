import { index, jsonb, pgTable, unique, uuid } from "drizzle-orm/pg-core"
import { pk, softDelete, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

/**
 * HR_INTERVIEWS: one record per interview scheduled for an application
 * (HR 08, #472).
 *
 * Flow: Created from the application screen (or API) with a scheduled
 * time and a list of interviewers. Rescheduling and changing the
 * interviewers go through PATCH. Completion is implicit: an interview
 * is done once feedback exists; cancellation is a soft delete.
 * Delete is refused while feedback exists (feedback is history, H8).
 *
 * Integrity:
 *  - ux_hr_interview_org_id (org_id, id) is the composite FK target
 *    for future HR children of an interview row.
 *  - application_id is a SOFT reference to hr_applications.id: a
 *    plain uuid with NO foreign key (D-REC-1). The owning service
 *    validates that the application exists in the same organization
 *    at creation.
 *  - interviewers is the ordered list of interviewer user ids as
 *    JSONB data (D-REC-21). The shape is validated by the contracts
 *    schema; the database stores it as JSONB. Only a listed
 *    interviewer may give feedback (D-REC-5, service rule).
 *  - created_by is the user who scheduled the interview (a plain
 *    uuid, no FK).
 *  - Indexes cover the application's interviews
 *    (org_id, application_id) and the schedule lookup
 *    (org_id, scheduled_at).
 *
 * Not expressible here:
 *  - Interviewer membership in the organization is an open question
 *    for Bot-001 (build-notes D-REC-21); the service validates uuid
 *    format only.
 *  - The delete-with-feedback refusal is service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrInterviews = pgTable(
    "hr_interviews",
    {
        id: pk(),
        orgId: orgRef(),
        applicationId: uuid("application_id").notNull(),
        scheduledAt: timestamptz("scheduled_at").notNull(),
        interviewers: jsonb("interviewers")
            .$type<string[]>()
            .notNull()
            .default([]),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_interview_org_id").on(t.orgId, t.id),
        index("ix_hr_interview_org_application").on(t.orgId, t.applicationId),
        index("ix_hr_interview_org_scheduled").on(t.orgId, t.scheduledAt),
    ]
)
export type HrInterview = typeof hrInterviews.$inferSelect
export type NewHrInterview = typeof hrInterviews.$inferInsert

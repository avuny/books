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
    INTERVIEW_FEEDBACK_NOTES_MAX_LENGTH,
    INTERVIEW_FEEDBACK_SCORE_MAX,
    INTERVIEW_FEEDBACK_SCORE_MIN,
} from "@avuny/contracts/recruitment"
import { lengthBetween, pk, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

/**
 * HR_INTERVIEW_FEEDBACK: one record per interviewer's feedback on an
 * interview (HR 08, #472).
 *
 * Flow: Created by a listed interviewer on the interview (D-REC-5):
 * the service refuses anyone who is not listed
 * (HR_INTERVIEW_FEEDBACK_NOT_INTERVIEWER, 403). Feedback is history
 * (H8): one row per interviewer per interview, no update and no
 * delete endpoint. Feedback is visible only to listed interviewers
 * or HR grants and never appears in list DTOs of another resource.
 *
 * Integrity:
 *  - ux_hr_interview_feedback_org_id (org_id, id) is the composite
 *    FK target for future HR children of a feedback row.
 *  - interview_id is a SOFT reference to hr_interviews.id and
 *    interviewer_id a SOFT reference to the user: plain uuids with
 *    NO foreign key (D-REC-1). The owning service validates that the
 *    interview exists in the same organization at creation.
 *  - ux_hr_interview_feedback_org_interview_interviewer enforces one
 *    feedback row per interviewer per interview among live rows
 *    (D-REC-22).
 *  - score is a single overall score 1-5, nullable (D-REC-22).
 *  - Indexes cover the interview's feedback (org_id, interview_id).
 *
 * Not expressible here:
 *  - The listed-interviewer check and the feedback visibility rule
 *    are service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrInterviewFeedback = pgTable(
    "hr_interview_feedback",
    {
        id: pk(),
        orgId: orgRef(),
        interviewId: uuid("interview_id").notNull(),
        interviewerId: uuid("interviewer_id").notNull(),
        score: integer("score"),
        notes: text("notes"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_hr_interview_feedback_org_id").on(t.orgId, t.id),
        unique("ux_hr_interview_feedback_org_interview_interviewer").on(
            t.orgId,
            t.interviewId,
            t.interviewerId
        ),
        index("ix_hr_interview_feedback_org_interview").on(
            t.orgId,
            t.interviewId
        ),
        check(
            "ck_hr_interview_feedback_score",
            sql`${t.score} BETWEEN ${sql.raw(String(INTERVIEW_FEEDBACK_SCORE_MIN))} AND ${sql.raw(String(INTERVIEW_FEEDBACK_SCORE_MAX))}`
        ),
        check(
            "ck_hr_interview_feedback_notes_len",
            lengthBetween(t.notes, 0, INTERVIEW_FEEDBACK_NOTES_MAX_LENGTH)
        ),
    ]
)
export type HrInterviewFeedback = typeof hrInterviewFeedback.$inferSelect
export type NewHrInterviewFeedback = typeof hrInterviewFeedback.$inferInsert

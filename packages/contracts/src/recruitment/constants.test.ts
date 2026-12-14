import { describe, expect, it } from "vitest"
import {
  APPLICANT_SOURCES,
  APPLICANT_STATUSES,
  APPLICATION_STAGES,
  JOB_OPENING_STATUSES,
  OFFER_STATUSES,
  RECRUITMENT_AUDIT_EVENTS,
} from "./constants.js"
import { RecruitmentErrorCode } from "./errors.js"

describe("recruitment constants (CT-ENUM)", () => {
  it("defines the job opening status lifecycle", () => {
    expect(JOB_OPENING_STATUSES).toEqual([
      "DRAFT",
      "OPEN",
      "ON_HOLD",
      "FILLED",
      "CLOSED",
    ])
  })

  it("defines the applicant statuses and sources", () => {
    expect(APPLICANT_STATUSES).toEqual(["ACTIVE", "WITHDRAWN"])
    expect(APPLICANT_SOURCES).toEqual([
      "REFERRAL",
      "WEBSITE",
      "JOB_BOARD",
      "AGENCY",
      "WALK_IN",
      "OTHER",
    ])
  })

  it("defines the application stages (D-REC-7)", () => {
    expect(APPLICATION_STAGES).toEqual([
      "APPLIED",
      "SCREENING",
      "INTERVIEW",
      "OFFER",
      "HIRED",
      "REJECTED",
    ])
  })

  it("defines the offer statuses", () => {
    expect(OFFER_STATUSES).toEqual([
      "DRAFT",
      "SENT",
      "ACCEPTED",
      "DECLINED",
      "EXPIRED",
    ])
  })

  it("defines recruitment error codes where keys equal values", () => {
    expect(Object.keys(RecruitmentErrorCode).length).toBe(42)
    for (const [key, value] of Object.entries(RecruitmentErrorCode)) {
      expect(key).toBe(value)
    }
    expect(RecruitmentErrorCode.HR_JOB_OPENING_NOT_FOUND).toBe(
      "HR_JOB_OPENING_NOT_FOUND"
    )
    expect(RecruitmentErrorCode.HR_OFFER_SELF_APPROVAL).toBe(
      "HR_OFFER_SELF_APPROVAL"
    )
  })

  it("defines one audit event per state change (H13)", () => {
    expect(RECRUITMENT_AUDIT_EVENTS).toEqual({
      JOB_OPENING_CREATED: "hr_job_opening.created",
      JOB_OPENING_UPDATED: "hr_job_opening.updated",
      JOB_OPENING_OPENED: "hr_job_opening.opened",
      JOB_OPENING_HELD: "hr_job_opening.held",
      JOB_OPENING_FILLED: "hr_job_opening.filled",
      JOB_OPENING_CLOSED: "hr_job_opening.closed",
      JOB_OPENING_DELETED: "hr_job_opening.deleted",
      APPLICANT_CREATED: "hr_applicant.created",
      APPLICANT_UPDATED: "hr_applicant.updated",
      APPLICANT_DELETED: "hr_applicant.deleted",
      APPLICANT_CONSENT_WITHDRAWN: "hr_applicant.consent_withdrawn",
      APPLICATION_CREATED: "hr_application.created",
      APPLICATION_UPDATED: "hr_application.updated",
      APPLICATION_DELETED: "hr_application.deleted",
      APPLICATION_HIRED: "hr_application.hired",
      INTERVIEW_CREATED: "hr_interview.created",
      INTERVIEW_UPDATED: "hr_interview.updated",
      INTERVIEW_DELETED: "hr_interview.deleted",
      INTERVIEW_FEEDBACK_CREATED: "hr_interview_feedback.created",
      OFFER_CREATED: "hr_offer.created",
      OFFER_UPDATED: "hr_offer.updated",
      OFFER_DELETED: "hr_offer.deleted",
      OFFER_APPROVED: "hr_offer.approved",
      OFFER_OUTCOME_RECORDED: "hr_offer.outcome_recorded",
      OFFER_SENSITIVE_READ: "hr_offer.sensitive_read",
    })
  })
})

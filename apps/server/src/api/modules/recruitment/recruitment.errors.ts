import { RecruitmentErrorCode } from "@avuny/contracts/recruitment"
import type { ErrorMeta } from "@avuny/utils"

export { RecruitmentErrorCode }

/**
 * HTTP metadata for every recruitment domain error. Statuses follow the
 * contracts error table (leave precedent): not-found is 404, module
 * disabled / scope denial / self-approval is 403, bad transition /
 * duplicate / referenced is 409, missing consent / missing reason is 422.
 */
export const jobOpeningErrorsHttpMap = {
  HR_JOB_OPENING_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Job opening not found",
  },
  HR_JOB_OPENING_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this job opening action",
  },
  HR_JOB_OPENING_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Job openings are disabled for this organization",
  },
  HR_JOB_OPENING_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This job opening cannot change in its current state",
  },
  HR_JOB_OPENING_REFERENCED: {
    statusCode: 409,
    responseMessage:
      "This job opening still has applications and cannot be deleted",
  },
  HR_JOB_OPENING_POSITION_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Position not found",
  },
} as const satisfies Record<
  | "HR_JOB_OPENING_NOT_FOUND"
  | "HR_JOB_OPENING_FORBIDDEN"
  | "HR_JOB_OPENING_MODULE_DISABLED"
  | "HR_JOB_OPENING_INVALID_STATE"
  | "HR_JOB_OPENING_REFERENCED"
  | "HR_JOB_OPENING_POSITION_NOT_FOUND",
  ErrorMeta
>

export const applicantErrorsHttpMap = {
  HR_APPLICANT_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Applicant not found",
  },
  HR_APPLICANT_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this applicant action",
  },
  HR_APPLICANT_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Applicants are disabled for this organization",
  },
  HR_APPLICANT_REFERENCED: {
    statusCode: 409,
    responseMessage:
      "This applicant still has applications and cannot be deleted",
  },
  HR_APPLICANT_DUPLICATE: {
    statusCode: 409,
    responseMessage:
      "An applicant with these contact details already exists",
  },
  HR_APPLICANT_CONSENT_REQUIRED: {
    statusCode: 422,
    responseMessage: "Consent is required to create an application",
  },
  HR_APPLICANT_WITHDRAWN: {
    statusCode: 409,
    responseMessage: "This applicant has withdrawn consent",
  },
} as const satisfies Record<
  | "HR_APPLICANT_NOT_FOUND"
  | "HR_APPLICANT_FORBIDDEN"
  | "HR_APPLICANT_MODULE_DISABLED"
  | "HR_APPLICANT_REFERENCED"
  | "HR_APPLICANT_DUPLICATE"
  | "HR_APPLICANT_CONSENT_REQUIRED"
  | "HR_APPLICANT_WITHDRAWN",
  ErrorMeta
>

export const applicationErrorsHttpMap = {
  HR_APPLICATION_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Application not found",
  },
  HR_APPLICATION_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this application action",
  },
  HR_APPLICATION_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Applications are disabled for this organization",
  },
  HR_APPLICATION_INVALID_STAGE: {
    statusCode: 409,
    responseMessage: "This stage change is not allowed for the application",
  },
  HR_APPLICATION_REJECTION_REASON_REQUIRED: {
    statusCode: 422,
    responseMessage: "A reason is required to reject an application",
  },
  HR_APPLICATION_DUPLICATE: {
    statusCode: 409,
    responseMessage:
      "An active application already exists for this applicant and opening",
  },
  HR_APPLICATION_ALREADY_HIRED: {
    statusCode: 409,
    responseMessage: "This application has already been hired",
  },
  HR_APPLICATION_HIRE_FAILED: {
    statusCode: 409,
    responseMessage: "Hiring failed. No employee was created",
  },
  HR_APPLICATION_OPENING_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Job opening not found",
  },
  HR_APPLICATION_APPLICANT_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Applicant not found",
  },
} as const satisfies Record<
  | "HR_APPLICATION_NOT_FOUND"
  | "HR_APPLICATION_FORBIDDEN"
  | "HR_APPLICATION_MODULE_DISABLED"
  | "HR_APPLICATION_INVALID_STAGE"
  | "HR_APPLICATION_REJECTION_REASON_REQUIRED"
  | "HR_APPLICATION_DUPLICATE"
  | "HR_APPLICATION_ALREADY_HIRED"
  | "HR_APPLICATION_HIRE_FAILED"
  | "HR_APPLICATION_OPENING_NOT_FOUND"
  | "HR_APPLICATION_APPLICANT_NOT_FOUND",
  ErrorMeta
>

export const interviewErrorsHttpMap = {
  HR_INTERVIEW_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Interview not found",
  },
  HR_INTERVIEW_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this interview action",
  },
  HR_INTERVIEW_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Interviews are disabled for this organization",
  },
  HR_INTERVIEW_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This interview cannot change in its current state",
  },
  HR_INTERVIEW_REFERENCED: {
    statusCode: 409,
    responseMessage:
      "This interview already has feedback and cannot be deleted",
  },
} as const satisfies Record<
  | "HR_INTERVIEW_NOT_FOUND"
  | "HR_INTERVIEW_FORBIDDEN"
  | "HR_INTERVIEW_MODULE_DISABLED"
  | "HR_INTERVIEW_INVALID_STATE"
  | "HR_INTERVIEW_REFERENCED",
  ErrorMeta
>

export const interviewFeedbackErrorsHttpMap = {
  HR_INTERVIEW_FEEDBACK_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Interview feedback not found",
  },
  HR_INTERVIEW_FEEDBACK_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this feedback action",
  },
  HR_INTERVIEW_FEEDBACK_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Interview feedback is disabled for this organization",
  },
  HR_INTERVIEW_FEEDBACK_ALREADY_GIVEN: {
    statusCode: 409,
    responseMessage: "Feedback has already been given for this interview",
  },
  HR_INTERVIEW_FEEDBACK_NOT_INTERVIEWER: {
    statusCode: 403,
    responseMessage:
      "Only a listed interviewer can give feedback on this interview",
  },
} as const satisfies Record<
  | "HR_INTERVIEW_FEEDBACK_NOT_FOUND"
  | "HR_INTERVIEW_FEEDBACK_FORBIDDEN"
  | "HR_INTERVIEW_FEEDBACK_MODULE_DISABLED"
  | "HR_INTERVIEW_FEEDBACK_ALREADY_GIVEN"
  | "HR_INTERVIEW_FEEDBACK_NOT_INTERVIEWER",
  ErrorMeta
>

export const offerErrorsHttpMap = {
  HR_OFFER_NOT_FOUND: { statusCode: 404, responseMessage: "Offer not found" },
  HR_OFFER_FORBIDDEN: {
    statusCode: 403,
    responseMessage: "You do not have permission to perform this offer action",
  },
  HR_OFFER_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Offers are disabled for this organization",
  },
  HR_OFFER_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This offer cannot change in its current state",
  },
  HR_OFFER_SELF_APPROVAL: {
    statusCode: 403,
    responseMessage: "You cannot approve your own offer",
  },
  HR_OFFER_ALREADY_DECIDED: {
    statusCode: 409,
    responseMessage: "This offer has already been decided",
  },
} as const satisfies Record<
  | "HR_OFFER_NOT_FOUND"
  | "HR_OFFER_FORBIDDEN"
  | "HR_OFFER_MODULE_DISABLED"
  | "HR_OFFER_INVALID_STATE"
  | "HR_OFFER_SELF_APPROVAL"
  | "HR_OFFER_ALREADY_DECIDED",
  ErrorMeta
>

export const recruitmentErrorsHttpMap = {
  HR_RECRUITMENT_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Recruitment is disabled for this organization",
  },
} as const satisfies Record<"HR_RECRUITMENT_MODULE_DISABLED", ErrorMeta>

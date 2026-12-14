import { roleErrorsHttpMap } from "../role/index.js"
import {
  applicantErrorsHttpMap,
  applicationErrorsHttpMap,
  interviewErrorsHttpMap,
  interviewFeedbackErrorsHttpMap,
  jobOpeningErrorsHttpMap,
  offerErrorsHttpMap,
  recruitmentErrorsHttpMap,
} from "./recruitment.errors.js"

/** Combined map for routes: every recruitment domain error + the shared denial. */
export const recruitmentErrorMap = {
  ...jobOpeningErrorsHttpMap,
  ...applicantErrorsHttpMap,
  ...applicationErrorsHttpMap,
  ...interviewErrorsHttpMap,
  ...interviewFeedbackErrorsHttpMap,
  ...offerErrorsHttpMap,
  ...recruitmentErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const

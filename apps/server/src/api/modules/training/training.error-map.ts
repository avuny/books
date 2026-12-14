import { roleErrorsHttpMap } from "../role/index.js"
import {
  certificationErrorsHttpMap,
  certificationReminderErrorsHttpMap,
  courseErrorsHttpMap,
  enrollmentErrorsHttpMap,
  trainingErrorsHttpMap,
  trainingSessionErrorsHttpMap,
} from "./training.errors.js"

/** Combined map for routes: every training domain error + the shared denial. */
export const trainingErrorMap = {
  ...courseErrorsHttpMap,
  ...trainingSessionErrorsHttpMap,
  ...enrollmentErrorsHttpMap,
  ...certificationErrorsHttpMap,
  ...certificationReminderErrorsHttpMap,
  ...trainingErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const

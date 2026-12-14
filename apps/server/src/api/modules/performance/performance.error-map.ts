import { roleErrorsHttpMap } from "../role/index.js"
import {
  feedbackErrorsHttpMap,
  goalErrorsHttpMap,
  performanceErrorsHttpMap,
  reviewCycleErrorsHttpMap,
  reviewErrorsHttpMap,
  reviewTemplateErrorsHttpMap,
} from "./performance.errors.js"

/** Combined map for routes: every performance domain error + the shared denial. */
export const performanceErrorMap = {
  ...goalErrorsHttpMap,
  ...reviewCycleErrorsHttpMap,
  ...reviewTemplateErrorsHttpMap,
  ...reviewErrorsHttpMap,
  ...feedbackErrorsHttpMap,
  ...performanceErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const

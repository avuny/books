import { roleErrorsHttpMap } from "../role/index.js"
import {
  assetHandoverErrorsHttpMap,
  checklistInstanceErrorsHttpMap,
  checklistInstanceItemErrorsHttpMap,
  checklistTemplateErrorsHttpMap,
  checklistTemplateItemErrorsHttpMap,
  finalSettlementErrorsHttpMap,
  finalSettlementLineErrorsHttpMap,
  onboardingErrorsHttpMap,
} from "./onboarding.errors.js"

/** Combined map for routes: every onboarding domain error + the shared denial. */
export const onboardingErrorMap = {
  ...checklistTemplateErrorsHttpMap,
  ...checklistTemplateItemErrorsHttpMap,
  ...checklistInstanceErrorsHttpMap,
  ...checklistInstanceItemErrorsHttpMap,
  ...assetHandoverErrorsHttpMap,
  ...finalSettlementErrorsHttpMap,
  ...finalSettlementLineErrorsHttpMap,
  ...onboardingErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const

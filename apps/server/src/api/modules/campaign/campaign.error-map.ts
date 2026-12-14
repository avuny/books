import { roleErrorsHttpMap } from "../role/index.js"
import { campaignErrorsHttpMap } from "./campaign.errors.js"

/** Combined map for routes: every Campaign domain error + the shared denial. */
export const campaignErrorMap = {
  ...campaignErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const

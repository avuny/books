import { roleErrorsHttpMap } from "../role/index.js"
import {
  reportSnapshotErrorsHttpMap,
  reportsErrorsHttpMap,
} from "./reports.errors.js"

/** Combined map for routes: every reports domain error + the shared denial. */
export const reportsErrorMap = {
  ...reportsErrorsHttpMap,
  ...reportSnapshotErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const

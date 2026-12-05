import { roleErrorsHttpMap } from "../role/index.js"
import {
  expensesErrorsHttpMap,
  expensesPostingErrorsHttpMap,
} from "./expenses.errors.js"

/**
 * Combined map for routes: every expenses domain error, the two
 * accounting codes surfaced unchanged, and the shared denial.
 */
export const expensesErrorMap = {
  ...expensesErrorsHttpMap,
  ...expensesPostingErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const

import { roleErrorsHttpMap } from "../role/index.js"
import { supplierCreditNoteErrorsHttpMap } from "./supplier-credit-note.errors.js"

export const supplierCreditNoteErrorMap = {
  ...supplierCreditNoteErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const

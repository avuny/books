import type { ErrorMeta } from "@avuny/utils"
import type { SupplierCreditNoteErrorCode } from "@avuny/contracts"

export const supplierCreditNoteErrorsHttpMap = {
  SUPPLIER_CREDIT_NOTE_NOT_FOUND: { statusCode: 404, responseMessage: "Supplier credit note not found" },
  SUPPLIER_CREDIT_NOTE_NOT_EDITABLE: { statusCode: 409, responseMessage: "Only draft credit notes can be edited" },
  SUPPLIER_CREDIT_NOTE_NOT_DELETABLE: { statusCode: 409, responseMessage: "Only draft credit notes can be deleted. Reverse a posted credit note instead" },
  SUPPLIER_CREDIT_NOTE_ALREADY_POSTED: { statusCode: 409, responseMessage: "The credit note is already posted" },
  SUPPLIER_CREDIT_NOTE_NOT_POSTED: { statusCode: 409, responseMessage: "Only posted credit notes can be reversed" },
  SUPPLIER_CREDIT_NOTE_RETURN_NOT_FOUND: { statusCode: 404, responseMessage: "A purchase return line does not exist" },
  SUPPLIER_CREDIT_NOTE_RETURN_NOT_POSTED: { statusCode: 409, responseMessage: "Credit can only be taken for a posted return" },
  SUPPLIER_CREDIT_NOTE_RETURN_NOT_BILLED: { statusCode: 422, responseMessage: "Credit can only be taken for the billed part of a return" },
  SUPPLIER_CREDIT_NOTE_BILL_LINE_INVALID: { statusCode: 422, responseMessage: "The bill line must be on a posted bill and be for the returned goods" },
  SUPPLIER_CREDIT_NOTE_MIXED_RECEIPTS: { statusCode: 422, responseMessage: "All lines must come from returns of one receipt" },
  SUPPLIER_CREDIT_NOTE_NO_LINES: { statusCode: 422, responseMessage: "At least one credit note line is required" },
  SUPPLIER_CREDIT_NOTE_DUPLICATE_LINES: { statusCode: 422, responseMessage: "The same return line and bill line appear more than once" },
  SUPPLIER_CREDIT_NOTE_QUANTITY_NOT_POSITIVE: { statusCode: 422, responseMessage: "Credited quantities must be greater than zero" },
  SUPPLIER_CREDIT_NOTE_VALUE_NOT_POSITIVE: { statusCode: 422, responseMessage: "Credited values must be greater than zero" },
  SUPPLIER_CREDIT_NOTE_EXCEEDS_RETURNED: { statusCode: 409, responseMessage: "The credited quantity is more than what was returned and not yet credited" },
  SUPPLIER_CREDIT_NOTE_EXCEEDS_BILLED_VALUE: { statusCode: 409, responseMessage: "The credit is more than the billed value of the credited quantity" },
  SUPPLIER_CREDIT_NOTE_DATE_BEFORE_RETURN: { statusCode: 422, responseMessage: "The credit date cannot be before the return date" },
  SUPPLIER_CREDIT_NOTE_REFERENCE_TAKEN: { statusCode: 409, responseMessage: "This supplier reference is already used by another credit note of the supplier" },
  SUPPLIER_CREDIT_NOTE_TAX_REJECTED: { statusCode: 409, responseMessage: "The tax of the bill could not be credited. Nothing was changed. Please try again" },
  SUPPLIER_CREDIT_NOTE_POSTING_FAILED: { statusCode: 409, responseMessage: "Posting the credit note to accounting failed" },
  SUPPLIER_CREDIT_NOTE_NUMBER_TAKEN: { statusCode: 409, responseMessage: "Could not allocate a credit note number. Please try again" },
} as const satisfies Record<SupplierCreditNoteErrorCode, ErrorMeta>

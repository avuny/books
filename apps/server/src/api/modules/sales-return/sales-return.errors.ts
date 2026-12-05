import type { ErrorMeta } from "@avuny/utils"
import type { SalesReturnErrorCode } from "@avuny/contracts"

export const salesReturnErrorsHttpMap = {
  SALES_RETURN_NOT_FOUND: { statusCode: 404, responseMessage: "Sales return not found" },
  SALES_RETURN_NOT_EDITABLE: { statusCode: 409, responseMessage: "Only draft sales returns can be edited" },
  SALES_RETURN_NOT_DELETABLE: { statusCode: 409, responseMessage: "Only draft sales returns can be deleted. Reverse a posted one instead" },
  SALES_RETURN_ALREADY_POSTED: { statusCode: 409, responseMessage: "The sales return is already posted" },
  SALES_RETURN_NOT_POSTED: { statusCode: 409, responseMessage: "Only posted sales returns can be reversed" },
  SALES_RETURN_DELIVERY_NOT_FOUND: { statusCode: 404, responseMessage: "The delivery does not exist" },
  SALES_RETURN_DELIVERY_NOT_POSTED: { statusCode: 409, responseMessage: "Only posted deliveries can take a return" },
  SALES_RETURN_NO_LINES: { statusCode: 422, responseMessage: "At least one return line is required" },
  SALES_RETURN_LINE_NOT_ON_DELIVERY: { statusCode: 422, responseMessage: "A return line does not belong to this delivery" },
  SALES_RETURN_DUPLICATE_LINES: { statusCode: 422, responseMessage: "The same delivery line, batch and condition appear twice" },
  SALES_RETURN_QUANTITY_NOT_POSITIVE: { statusCode: 422, responseMessage: "Returned quantities must be greater than zero" },
  SALES_RETURN_EXCEEDS_RETURNABLE: { statusCode: 409, responseMessage: "The quantity is more than what can still be returned for this line" },
  SALES_RETURN_BATCH_NOT_ON_DELIVERY: { statusCode: 422, responseMessage: "That batch was not issued by this delivery" },
  SALES_RETURN_DATE_BEFORE_DELIVERY: { statusCode: 422, responseMessage: "The return date cannot be before the delivery date" },
  SALES_RETURN_LOCATION_INVALID: { statusCode: 422, responseMessage: "Choose a stockable location to put the goods back into" },
  SALES_RETURN_CONDITION_DESTINATION: { statusCode: 422, responseMessage: "A written off line has no destination, and a restocked line needs one" },
  SALES_RETURN_COST_UNAVAILABLE: { statusCode: 409, responseMessage: "The cost of this delivery line could not be found, so nothing was returned" },
  SALES_RETURN_POSTING_FAILED: { statusCode: 409, responseMessage: "Posting the return failed. Nothing was changed. Please try again" },
  SALES_RETURN_REVERSE_BLOCKED_STOCK_USED: { statusCode: 409, responseMessage: "Stock from this return was used later, so it cannot be reversed. Use an adjustment or a new sale" },
  SALES_RETURN_HAS_CREDIT_NOTES: { statusCode: 409, responseMessage: "A credit note is linked to this return. Reverse it first" },
  SALES_RETURN_NO_INVOICE: { statusCode: 409, responseMessage: "No posted invoice bills this delivery, so there is nothing to credit" },
  SALES_RETURN_CREDIT_EXCEEDS_RETURNED: { statusCode: 409, responseMessage: "The credit is more than the returned value that is still uncredited" },
  SALES_RETURN_NUMBER_TAKEN: { statusCode: 409, responseMessage: "Could not allocate a return number. Please try again" },
} as const satisfies Record<SalesReturnErrorCode, ErrorMeta>

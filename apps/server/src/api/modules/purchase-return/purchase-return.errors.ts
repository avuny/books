import type { ErrorMeta } from "@avuny/utils"
import type { PurchaseReturnErrorCode } from "@avuny/contracts"

export const purchaseReturnErrorsHttpMap = {
  PURCHASE_RETURN_NOT_FOUND: { statusCode: 404, responseMessage: "Purchase return not found" },
  PURCHASE_RETURN_NOT_EDITABLE: { statusCode: 409, responseMessage: "Only draft returns can be edited" },
  PURCHASE_RETURN_NOT_DELETABLE: { statusCode: 409, responseMessage: "Only draft returns can be deleted. Reverse a posted return instead" },
  PURCHASE_RETURN_ALREADY_POSTED: { statusCode: 409, responseMessage: "The return is already posted" },
  PURCHASE_RETURN_NOT_POSTED: { statusCode: 409, responseMessage: "Only posted returns can be reversed" },
  PURCHASE_RETURN_RECEIPT_NOT_FOUND: { statusCode: 404, responseMessage: "The purchase receipt does not exist" },
  PURCHASE_RETURN_RECEIPT_NOT_POSTED: { statusCode: 409, responseMessage: "Goods can only be returned against a posted receipt" },
  PURCHASE_RETURN_NO_LINES: { statusCode: 422, responseMessage: "At least one return line is required" },
  PURCHASE_RETURN_LINE_NOT_ON_RECEIPT: { statusCode: 422, responseMessage: "A return line does not belong to this receipt" },
  PURCHASE_RETURN_DUPLICATE_LINES: { statusCode: 422, responseMessage: "The same receipt line and bill status appear more than once" },
  PURCHASE_RETURN_QUANTITY_NOT_POSITIVE: { statusCode: 422, responseMessage: "Returned quantities must be greater than zero" },
  PURCHASE_RETURN_EXCEEDS_RETURNABLE: { statusCode: 409, responseMessage: "The returned quantity is more than what can still be returned" },
  PURCHASE_RETURN_BILLED_NOT_AVAILABLE: { statusCode: 409, responseMessage: "Returning billed goods is not available yet. It needs the supplier credit note workflow, which is not released" },
  PURCHASE_RETURN_LINE_PARTLY_BILLED: { statusCode: 409, responseMessage: "This quantity is partly billed. Add two lines" },
  PURCHASE_RETURN_BILLED_NOT_POSTED: { statusCode: 409, responseMessage: "Nothing billed is posted for this line yet. Post the vendor bill first, then return against the billed quantity" },
  PURCHASE_RETURN_DATE_BEFORE_RECEIPT: { statusCode: 422, responseMessage: "The return date cannot be before the receipt date" },
  PURCHASE_RETURN_LOCATION_INVALID: { statusCode: 422, responseMessage: "A valid stockable location is required" },
  PURCHASE_RETURN_STOCK_NOT_AVAILABLE: { statusCode: 409, responseMessage: "There is not enough stock at the chosen location" },
  PURCHASE_RETURN_LAYER_UNAVAILABLE: { statusCode: 409, responseMessage: "The goods from this receipt are no longer all in stock" },
  PURCHASE_RETURN_POSTING_FAILED: { statusCode: 409, responseMessage: "Posting the return to stock or accounting failed" },
  PURCHASE_RETURN_HAS_DOWNSTREAM: { statusCode: 409, responseMessage: "A supplier credit note or vendor bill depends on this return" },
  PURCHASE_RETURN_STOCK_ALREADY_USED: { statusCode: 409, responseMessage: "The returned stock was used after the return" },
  PURCHASE_RETURN_NUMBER_TAKEN: { statusCode: 409, responseMessage: "Could not allocate a return number. Please try again" },
} as const satisfies Record<PurchaseReturnErrorCode, ErrorMeta>

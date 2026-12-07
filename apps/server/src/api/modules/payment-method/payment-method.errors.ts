import type { ErrorMeta } from "@avuny/utils"
import type { PaymentMethodErrorCode } from "@avuny/contracts"

export const paymentMethodErrorsHttpMap = {
  PAYMENT_METHOD_NOT_FOUND: { statusCode: 404, responseMessage: "Payment method not found" },
  PAYMENT_METHOD_KEY_TAKEN: { statusCode: 409, responseMessage: "A payment method with this key already exists" },
  PAYMENT_METHOD_DISABLED: { statusCode: 409, responseMessage: "This payment method is disabled" },
  PAYMENT_METHOD_DIRECTION_UNSUPPORTED: { statusCode: 422, responseMessage: "This payment method does not support this direction" },
  PAYMENT_METHOD_CHANNEL_UNSUPPORTED: { statusCode: 422, responseMessage: "This payment method is not available on this channel" },
  PAYMENT_METHOD_ACCOUNT_KIND_INELIGIBLE: { statusCode: 422, responseMessage: "The selected payment account kind is not eligible for this payment method" },
  PAYMENT_METHOD_NO_LEGACY_EQUIVALENT: { statusCode: 422, responseMessage: "This payment method has no legacy cash or bank equivalent" },
} as const satisfies Record<PaymentMethodErrorCode, ErrorMeta>

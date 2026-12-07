import {
  PAYMENT_METHOD_KEY_MAX_LENGTH,
  PAYMENT_METHOD_KEY_REGEX,
  type PaymentMethodChannel,
  type PaymentMethodDirection,
  type PaymentMethodLegacyMethod,
} from "./constants.js"
import { PaymentMethodErrorCode } from "./errors.js"

/** The catalogue facts the pure rules need; the DTO and the DB row both satisfy it. */
export interface PaymentMethodFacts {
  enabled: boolean
  direction: PaymentMethodDirection
  channels: readonly PaymentMethodChannel[]
  legacyMethod: PaymentMethodLegacyMethod | null
}

/** A concrete money movement is always one way; a method covers it directly or via `both`. */
export type PaymentMethodMovement = Exclude<PaymentMethodDirection, "both">

export function isPaymentMethodKey(value: string): boolean {
  return value.length <= PAYMENT_METHOD_KEY_MAX_LENGTH && PAYMENT_METHOD_KEY_REGEX.test(value)
}

export function paymentMethodDirectionCovers(
  methodDirection: PaymentMethodDirection,
  movement: PaymentMethodMovement,
): boolean {
  return methodDirection === "both" || methodDirection === movement
}

/**
 * Why a method cannot be used for a new payment, or null when it can.
 * Historical reads never call this: a disabled method stays resolvable for
 * snapshots (SPEC 5.2, AC8); this gate is for new use only.
 */
export function paymentMethodIneligibilityReason(
  method: PaymentMethodFacts,
  wanted: { movement: PaymentMethodMovement; channel: PaymentMethodChannel },
): PaymentMethodErrorCode | null {
  if (!method.enabled) return PaymentMethodErrorCode.PAYMENT_METHOD_DISABLED
  if (!paymentMethodDirectionCovers(method.direction, wanted.movement)) {
    return PaymentMethodErrorCode.PAYMENT_METHOD_DIRECTION_UNSUPPORTED
  }
  if (!method.channels.includes(wanted.channel)) {
    return PaymentMethodErrorCode.PAYMENT_METHOD_CHANNEL_UNSUPPORTED
  }
  return null
}

/**
 * The legacy two-value projection for enum-typed consumers (customer/vendor
 * payments). The value comes from the method's own configuration, never from a
 * family-to-legacy guess in code: a method with no configured projection is
 * refused, so nothing silently becomes "bank" (SPEC 5.1).
 */
export function resolveLegacyMethod(method: Pick<PaymentMethodFacts, "legacyMethod">):
  | { ok: true; legacyMethod: PaymentMethodLegacyMethod }
  | { ok: false; code: typeof PaymentMethodErrorCode.PAYMENT_METHOD_NO_LEGACY_EQUIVALENT } {
  if (method.legacyMethod === null) {
    return { ok: false, code: PaymentMethodErrorCode.PAYMENT_METHOD_NO_LEGACY_EQUIVALENT }
  }
  return { ok: true, legacyMethod: method.legacyMethod }
}

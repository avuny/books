import { z } from "@avuny/zod"
import { PAYMENT_ACCOUNT_KINDS } from "../payment-account/index.js"
import {
  PAYMENT_METHOD_CHANNELS,
  PAYMENT_METHOD_CONFIRMATION_POLICIES,
  PAYMENT_METHOD_COUNTRY_CODE_REGEX,
  PAYMENT_METHOD_DIRECTIONS,
  PAYMENT_METHOD_FAMILIES,
  PAYMENT_METHOD_KEY_MAX_LENGTH,
  PAYMENT_METHOD_KEY_REGEX,
  PAYMENT_METHOD_LABEL_MAX_LENGTH,
  PAYMENT_METHOD_LEGACY_METHODS,
  PAYMENT_METHOD_PROVIDER_KEY_MAX_LENGTH,
} from "./constants.js"

const timestamp = z.string().datetime()

const methodKey = z
  .string()
  .trim()
  .min(1)
  .max(PAYMENT_METHOD_KEY_MAX_LENGTH)
  .regex(PAYMENT_METHOD_KEY_REGEX)

const countryCode = z.string().regex(PAYMENT_METHOD_COUNTRY_CODE_REGEX)

const label = z.string().trim().min(1).max(PAYMENT_METHOD_LABEL_MAX_LENGTH)

/* ---------- DTO ---------- */

export const PaymentMethodDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  /** Stable text key (SPEC 5.2): a pack or organisation slug, never an enum value. */
  methodKey,
  /** ISO alpha-2 the method belongs to; null for the generic pack / org customs. */
  countryCode: countryCode.nullable(),
  family: z.enum(PAYMENT_METHOD_FAMILIES),
  direction: z.enum(PAYMENT_METHOD_DIRECTIONS),
  /** Replaces the stored set on update. */
  channels: z.array(z.enum(PAYMENT_METHOD_CHANNELS)),
  labelEn: label,
  labelAr: label,
  referenceRequired: z.boolean(),
  confirmationPolicy: z.enum(PAYMENT_METHOD_CONFIRMATION_POLICIES),
  /**
   * Payment account kinds this method may settle through (SPEC 2.5). Drives the F1
   * payment-account boundary; `clearing` is eligible only where a method configures
   * it, and is never a markable/default kind.
   * Replaces the stored set on update.
   */
  eligibleAccountKinds: z.array(z.enum(PAYMENT_ACCOUNT_KINDS)),
  /**
   * Configured projection onto the legacy two-value method enums, or null when the
   * method has no honest legacy equivalent. Enum-typed consumers must refuse a
   * null projection (PAYMENT_METHOD_NO_LEGACY_EQUIVALENT) rather than guess.
   */
  legacyMethod: z.enum(PAYMENT_METHOD_LEGACY_METHODS).nullable(),
  /** Provider the method routes through (e.g. a collection provider), if any. */
  providerKey: z
    .string()
    .trim()
    .min(1)
    .max(PAYMENT_METHOD_PROVIDER_KEY_MAX_LENGTH)
    .nullable(),
  enabled: z.boolean(),
  /** True for organisation-added methods; false for country-pack methods. */
  isCustom: z.boolean(),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type PaymentMethodDto = z.infer<typeof PaymentMethodDtoSchema>

export const PaymentMethodListResponseSchema = z.object({
  items: z.array(PaymentMethodDtoSchema),
})
export type PaymentMethodListResponse = z.infer<
  typeof PaymentMethodListResponseSchema
>

/* ---------- inputs ---------- */

export const CreatePaymentMethodBodySchema = z.object({
  methodKey,
  countryCode: countryCode.nullable().optional(),
  family: z.enum(PAYMENT_METHOD_FAMILIES),
  direction: z.enum(PAYMENT_METHOD_DIRECTIONS),
  channels: z.array(z.enum(PAYMENT_METHOD_CHANNELS)).min(1),
  labelEn: label,
  labelAr: label,
  referenceRequired: z.boolean().optional(),
  confirmationPolicy: z.enum(PAYMENT_METHOD_CONFIRMATION_POLICIES).optional(),
  eligibleAccountKinds: z.array(z.enum(PAYMENT_ACCOUNT_KINDS)).min(1),
  legacyMethod: z.enum(PAYMENT_METHOD_LEGACY_METHODS).nullable().optional(),
  providerKey: z
    .string()
    .trim()
    .min(1)
    .max(PAYMENT_METHOD_PROVIDER_KEY_MAX_LENGTH)
    .nullable()
    .optional(),
})
export type CreatePaymentMethodBody = z.infer<typeof CreatePaymentMethodBodySchema>

export const UpdatePaymentMethodBodySchema = z
  .object({
    labelEn: label.optional(),
    labelAr: label.optional(),
    direction: z.enum(PAYMENT_METHOD_DIRECTIONS).optional(),
    /** Replaces the stored set. */
    channels: z.array(z.enum(PAYMENT_METHOD_CHANNELS)).min(1).optional(),
    referenceRequired: z.boolean().optional(),
    confirmationPolicy: z.enum(PAYMENT_METHOD_CONFIRMATION_POLICIES).optional(),
    /** Replaces the stored set. */
    eligibleAccountKinds: z.array(z.enum(PAYMENT_ACCOUNT_KINDS)).min(1).optional(),
    legacyMethod: z.enum(PAYMENT_METHOD_LEGACY_METHODS).nullable().optional(),
    providerKey: z
      .string()
      .trim()
      .min(1)
      .max(PAYMENT_METHOD_PROVIDER_KEY_MAX_LENGTH)
      .nullable()
      .optional(),
    enabled: z.boolean().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: "At least one field is required",
  })
export type UpdatePaymentMethodBody = z.infer<typeof UpdatePaymentMethodBodySchema>

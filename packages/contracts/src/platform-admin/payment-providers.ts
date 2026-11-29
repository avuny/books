import { z } from "@avuny/zod"

/**
 * Payment gateways screen (A5-04, decision Q25). Gateways are data: enabled per environment, for
 * which countries and currencies, in what order. Credentials are never stored or returned: only the
 * name of the Worker secret (`secretRef`) and whether it is configured (PA-R11).
 */

export const PaymentProviderErrorCode = {
  PROVIDER_NOT_FOUND: "PROVIDER_NOT_FOUND",
  PROVIDER_EXISTS: "PROVIDER_EXISTS",
} as const
export type PaymentProviderErrorCode =
  (typeof PaymentProviderErrorCode)[keyof typeof PaymentProviderErrorCode]

export const PAYMENT_PROVIDER_ENVIRONMENTS = ["test", "live"] as const

const CountrySchema = z.string().regex(/^[A-Z]{2}$/)
const CurrencySchema = z.string().regex(/^[A-Z]{3}$/)

export const PaymentProviderSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  environment: z.enum(PAYMENT_PROVIDER_ENVIRONMENTS),
  isEnabled: z.boolean(),
  sort: z.number().int(),
  countries: z.array(z.string()),
  currencies: z.array(z.string()),
  secretRef: z.string().nullable(),
  /** `configured` when the named secret exists in the platform Worker, else `missing`. Never the value. */
  secretStatus: z.enum(["configured", "missing"]),
  config: z.record(z.string(), z.unknown()),
  updatedAt: z.string(),
})
export type PaymentProvider = z.infer<typeof PaymentProviderSchema>

export const PaymentProviderListSchema = z.object({
  items: z.array(PaymentProviderSchema),
})
export type PaymentProviderList = z.infer<typeof PaymentProviderListSchema>

export const PaymentProviderParamsSchema = z.object({
  providerId: z.string().uuid(),
})

export const CreatePaymentProviderSchema = z.object({
  code: z.string().regex(/^[a-z][a-z0-9_]{1,31}$/),
  name: z.string().trim().min(1).max(80),
  environment: z.enum(PAYMENT_PROVIDER_ENVIRONMENTS).default("test"),
  sort: z.number().int().min(0).max(1000).default(0),
  countries: z.array(CountrySchema).max(300).default([]),
  currencies: z.array(CurrencySchema).max(50).default([]),
  secretRef: z.string().trim().min(1).max(80).nullable().default(null),
  config: z.record(z.string(), z.unknown()).default({}),
})
export type CreatePaymentProvider = z.infer<typeof CreatePaymentProviderSchema>

export const UpdatePaymentProviderSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  isEnabled: z.boolean().optional(),
  sort: z.number().int().min(0).max(1000).optional(),
  countries: z.array(CountrySchema).max(300).optional(),
  currencies: z.array(CurrencySchema).max(50).optional(),
  secretRef: z.string().trim().min(1).max(80).nullable().optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  reason: z.string().trim().max(500).optional(),
})
export type UpdatePaymentProvider = z.infer<typeof UpdatePaymentProviderSchema>

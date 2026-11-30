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

/**
 * `secretRef` is the NAME of a Worker secret, never a value. An environment-variable name only, and
 * never one of the platform's own secrets, so an admin cannot point a gateway at the database URL.
 */
export const SECRET_REF_PATTERN = "^[A-Z][A-Z0-9_]{2,63}$"
export const RESERVED_SECRET_REFS = [
  "DATABASE_URL",
  "PLATFORM_AUTH_TICKET_SECRET",
  "PLATFORM_TOTP_ENC_KEY",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "BILLING_MODE",
  "CLOUDFLARE_API_TOKEN",
  "ACCESS_TOKEN_SECRET",
  "REFRESH_TOKEN_SECRET",
] as const

export const SecretRefSchema = z
  .string()
  .trim()
  .regex(
    new RegExp(SECRET_REF_PATTERN),
    "Use a secret name like PAYMOB_TEST (A-Z, 0-9, _)"
  )
  .refine(
    (v) =>
      !(RESERVED_SECRET_REFS as readonly string[]).includes(v) &&
      !v.startsWith("PLATFORM_"),
    "This name is reserved for a platform secret"
  )

/** Key names that look like credentials. Gateway credentials live in the Worker secret only. */
export const CREDENTIAL_KEY_PATTERN =
  /secret|token|passw|credential|private|api[-_]?key|hmac|signature|auth/i
export const PAYMENT_CONFIG_MAX_BYTES = 4096
const CONFIG_MAX_DEPTH = 3
const CONFIG_MAX_KEYS = 40

const credentialKeyAt = (v: unknown, depth: number): boolean => {
  if (depth > CONFIG_MAX_DEPTH) return true
  if (Array.isArray(v)) return v.some((x) => credentialKeyAt(x, depth + 1))
  if (v && typeof v === "object")
    return Object.entries(v).some(
      ([k, x]) =>
        CREDENTIAL_KEY_PATTERN.test(k) || credentialKeyAt(x, depth + 1)
    )
  return false
}

const countKeys = (v: unknown): number =>
  Array.isArray(v)
    ? v.reduce((n: number, x) => n + countKeys(x), 0)
    : v && typeof v === "object"
      ? Object.values(v).reduce((n: number, x) => n + 1 + countKeys(x), 0)
      : 0

/** Non-secret gateway settings only: small, shallow, JSON, no credential-looking keys. */
export const PaymentProviderConfigSchema = z
  .record(z.string().max(64), z.unknown())
  .superRefine((v, ctx) => {
    if (JSON.stringify(v).length > PAYMENT_CONFIG_MAX_BYTES)
      ctx.addIssue({
        code: "custom",
        message: "Config is too large (4 KB max)",
      })
    if (countKeys(v) > CONFIG_MAX_KEYS)
      ctx.addIssue({ code: "custom", message: "Config has too many keys" })
    if (credentialKeyAt(v, 1))
      ctx.addIssue({
        code: "custom",
        message:
          "Config must not hold credentials or nest deeper than 3 levels. Put keys in the Worker secret named by secretRef.",
      })
  })

/** For responses and audit rows: hides values under credential-looking keys (older rows may have them). */
export const maskPaymentConfig = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(maskPaymentConfig)
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => [
        k,
        CREDENTIAL_KEY_PATTERN.test(k) ? "***" : maskPaymentConfig(x),
      ])
    )
  return v
}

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
  secretRef: SecretRefSchema.nullable().default(null),
  config: PaymentProviderConfigSchema.default({}),
})
export type CreatePaymentProvider = z.infer<typeof CreatePaymentProviderSchema>

export const UpdatePaymentProviderSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  isEnabled: z.boolean().optional(),
  sort: z.number().int().min(0).max(1000).optional(),
  countries: z.array(CountrySchema).max(300).optional(),
  currencies: z.array(CurrencySchema).max(50).optional(),
  secretRef: SecretRefSchema.nullable().optional(),
  config: PaymentProviderConfigSchema.optional(),
  reason: z.string().trim().max(500).optional(),
})
export type UpdatePaymentProvider = z.infer<typeof UpdatePaymentProviderSchema>

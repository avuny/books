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
 * `secretRef` names a Worker secret, so it must look like an environment variable name and must not
 * name one of the platform's own secrets. A pasted API key or a database URL is rejected (issue #196).
 * The database check `payment_providers_secret_ref_chk` repeats the pattern.
 */
export const SECRET_REF_PATTERN = /^[A-Z][A-Z0-9_]{2,63}$/
/** Same pattern for the SQL check (no JS flags, anchored). */
export const SECRET_REF_SQL_PATTERN = "^[A-Z][A-Z0-9_]{2,63}$"
const RESERVED_SECRET_NAMES = new Set([
  "DATABASE_URL",
  "NODE_ENV",
  "BILLING_MODE",
  "WEB_APP_URL",
  "COOKIE_SAMESITE",
  "CORS_ORIGINS",
  "BCRYPT_ROUNDS",
  "RESEND_API_KEY",
  "EMAIL_FROM",
])
const RESERVED_SECRET_PREFIXES = [
  "PLATFORM_",
  "AUTH_",
  "JWT_",
  "DATABASE_",
  "DB_",
  "NEON_",
  "CLOUDFLARE_",
  "CF_",
  "BETTER_AUTH_",
  // Books API secrets and settings (apps/server config): token, OTP, audit, mail, storage and WhatsApp.
  "ACCESS_",
  "REFRESH_",
  "AUDIT_",
  "VERIFICATION_",
  "OTP_",
  "EMAIL_",
  "STORAGE_",
  "WHATSAPP_",
  "SESSION_",
  "SIGNIN_",
]
export const isReservedSecretName = (name: string): boolean =>
  RESERVED_SECRET_NAMES.has(name) || RESERVED_SECRET_PREFIXES.some((prefix) => name.startsWith(prefix))

/**
 * Snapshot fields whose value is the NAME of a secret rather than a secret (#2226, #2236).
 *
 * Declared once, here, so the write path and the read path cannot drift apart: `writePlatformAudit`
 * keeps these values when the caller names them, and the audit reader shows them for the same
 * resource. Adding a reference field means adding it here, not at each call site.
 */
export const PAYMENT_PROVIDER_REFERENCE_FIELDS = ["secretRef"] as const

export const SecretRefSchema = z
  .string()
  .trim()
  .regex(SECRET_REF_PATTERN, "secretRef must be an environment variable name such as PAYMOB_LIVE")
  .refine((name) => !isReservedSecretName(name), "secretRef names a reserved platform secret")

/** Limits for a gateway's non-secret `config` object. */
export const GATEWAY_CONFIG_MAX_KEYS = 40
export const GATEWAY_CONFIG_MAX_DEPTH = 4
export const GATEWAY_CONFIG_MAX_BYTES = 8192
export const GATEWAY_CONFIG_MAX_STRING = 2000
const CONFIG_KEY_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,63}$/
const CREDENTIAL_LIKE_KEY = /(secret|token|passw|credential|private|apikey|api_key|hmac|signature|bearer|authorization|(^|[_-])key($|[_-])|key$)/i
/** True for a config key that looks like it holds a credential (`apiKey`, `webhookSecret`, `password`...). */
export const isCredentialLikeKey = (key: string): boolean => CREDENTIAL_LIKE_KEY.test(key)

const MASK = "***"
/**
 * Replaces the value of every credential-like key at any depth, and any credential-shaped
 * string value whatever key it sits under (#1487: a row written before the write rule
 * existed must not come back with a secret under an innocuous key). Used on read and in
 * audit snapshots.
 */
export function maskGatewayConfig(value: unknown, depth = 0): unknown {
  if (depth > GATEWAY_CONFIG_MAX_DEPTH + 2) return MASK
  if (Array.isArray(value)) return value.map((item) => maskGatewayConfig(item, depth + 1))
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        isCredentialLikeKey(key) ? MASK : maskGatewayConfig(item, depth + 1),
      ])
    )
  }
  if (typeof value === "string") return isCredentialLikeValue(value) ? MASK : value
  return value
}

/** Strings shaped like a credential, whatever key they sit under (provider keys, PEM blocks, JWTs, long opaque tokens). */
const CREDENTIAL_LIKE_VALUE =
  /^(?:[spr]k_(?:live|test)_|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.|[A-Za-z0-9+/_=-]{32,}$)|-----BEGIN [A-Z ]*PRIVATE KEY-----/
export const isCredentialLikeValue = (value: string): boolean => CREDENTIAL_LIKE_VALUE.test(value)

/** Describes why a config is refused, or null when it is acceptable. */
export function findGatewayConfigProblem(config: Record<string, unknown>): string | null {
  const keys = Object.keys(config)
  if (keys.length > GATEWAY_CONFIG_MAX_KEYS) return `config has more than ${GATEWAY_CONFIG_MAX_KEYS} keys`
  let size: number
  try {
    size = new TextEncoder().encode(JSON.stringify(config)).length
  } catch {
    return "config must be plain JSON"
  }
  if (size > GATEWAY_CONFIG_MAX_BYTES) return `config is larger than ${GATEWAY_CONFIG_MAX_BYTES} bytes`
  const walk = (value: unknown, depth: number, path: string): string | null => {
    if (depth > GATEWAY_CONFIG_MAX_DEPTH) return `config is nested deeper than ${GATEWAY_CONFIG_MAX_DEPTH} levels at ${path}`
    if (value === null || typeof value === "boolean") return null
    if (typeof value === "number") return Number.isFinite(value) ? null : `${path} is not a finite number`
    if (typeof value === "string") {
      if (value.length > GATEWAY_CONFIG_MAX_STRING) return `${path} is longer than ${GATEWAY_CONFIG_MAX_STRING} characters`
      return isCredentialLikeValue(value) ? `${path} looks like a credential; keep credentials in the Worker secret` : null
    }
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) {
        const problem = walk(value[i], depth + 1, `${path}[${i}]`)
        if (problem) return problem
      }
      return null
    }
    if (typeof value === "object") {
      for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
        if (!CONFIG_KEY_PATTERN.test(key)) return `${path}.${key} is not a valid key name`
        if (isCredentialLikeKey(key)) return `${path}.${key} looks like a credential; keep credentials in the Worker secret`
        const problem = walk(item, depth + 1, `${path}.${key}`)
        if (problem) return problem
      }
      return null
    }
    return `${path} has an unsupported value`
  }
  return walk(config, 1, "config")
}

export const GatewayConfigSchema = z
  .record(z.string(), z.unknown())
  .superRefine((config, ctx) => {
    const problem = findGatewayConfigProblem(config)
    if (problem) ctx.addIssue({ code: "custom", message: problem })
  })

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
  config: GatewayConfigSchema.default({}),
})
export type CreatePaymentProvider = z.infer<typeof CreatePaymentProviderSchema>

export const UpdatePaymentProviderSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  isEnabled: z.boolean().optional(),
  sort: z.number().int().min(0).max(1000).optional(),
  countries: z.array(CountrySchema).max(300).optional(),
  currencies: z.array(CurrencySchema).max(50).optional(),
  secretRef: SecretRefSchema.nullable().optional(),
  config: GatewayConfigSchema.optional(),
  reason: z.string().trim().max(500).optional(),
})
export type UpdatePaymentProvider = z.infer<typeof UpdatePaymentProviderSchema>

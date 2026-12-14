import { z } from "@avuny/zod"
import "dotenv/config"
// Duration strings like "15m", "30d" are parsed to seconds.
function parseDuration(value: string): number {
  const match = /^(\d+)([smhd])$/.exec(value)

  if (!match || !match[1] || !match[2]) {
    throw new Error(`Invalid duration: ${value}`)
  }

  const n = Number.parseInt(match[1], 10)
  const unit = match[2]

  switch (unit) {
    case "s":
      return n
    case "m":
      return n * 60
    case "h":
      return n * 3600
    case "d":
      return n * 86400
    default:
      throw new Error(`Unknown unit in duration: ${value}`)
  }
}

/**
 * A duration field with a string default, transformed into seconds.
 *
 * The default is applied before the transformation so omitted values
 * receive the expected default duration.
 */
const duration = (defaultValue: string) =>
  z
    .string()
    .default(defaultValue)
    .pipe(
      z
        .string()
        .regex(/^\d+[smhd]$/, "must be a duration like 15m, 30d")
        .transform(parseDuration)
    )

/**
 * Shared environment schema.
 *
 * This module intentionally does not access process.env or load dotenv.
 * Pass the appropriate environment object to loadConfig().
 */
export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),

    // Database
    DATABASE_URL: z.url(),

    // Tokens and sessions
    ACCESS_TOKEN_SECRET: z.string().min(32),
    ACCESS_TOKEN_TTL: duration("15m"),
    REFRESH_TOKEN_TTL: duration("30d"),
    SESSION_ABSOLUTE_TTL: duration("90d"),
    VERIFICATION_TOKEN_SECRET: z.string().min(32),
    VERIFICATION_TOKEN_TTL: duration("15m"),

    // Passwords and OTP
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(31).default(10),
    OTP_SECRET: z.string().min(32),
    OTP_TTL: duration("10m"),
    OTP_MAX_ATTEMPTS: z.coerce.number().int().min(1).default(5),
    OTP_RESEND_COOLDOWN: duration("60s"),
    OTP_MAX_SENDS_PER_HOUR: z.coerce.number().int().min(1).default(5),
    OTP_MAX_SENDS_PER_IP_PER_HOUR: z.coerce.number().int().min(1).default(20),
    // Optional in the shape and required in production by assertProductionSecrets below: a POS PIN
    // hashed without the server pepper would be weaker than the design says it is, so a deployed
    // server must refuse to boot without it (#708 review ask). Development and test environments do
    // not carry the secret, and the POS PIN path refuses loudly on its own when it is missing.
    POS_PIN_PEPPER: z.string().min(32).optional(),
    // Bumped by an operator when the pepper secret is rotated; stored with every hash so a rotated
    // pepper reports itself instead of reading as a wrong PIN.
    POS_PIN_PEPPER_VERSION: z.coerce.number().int().min(1).default(1),

    // Sign-in throttling
    SIGNIN_MAX_FAILURES_PER_IDENTIFIER: z.coerce
      .number()
      .int()
      .min(1)
      .default(5),
    SIGNIN_MAX_FAILURES_PER_IP: z.coerce.number().int().min(1).default(20),
    SIGNIN_THROTTLE_WINDOW: duration("15m"),

    // Web / CORS
    WEB_APP_URL: z.string().default("http://localhost:5173"),
    COOKIE_SAMESITE: z.enum(["strict", "lax", "none"]).default("lax"),
    COOKIE_DOMAIN: z.string().optional(),
    CORS_ORIGINS: z
      .string()
      .default("")
      .transform((value) =>
        value
          .split(",")
          .map((origin) => origin.trim())
          .filter(Boolean)
      ),
    TRUSTED_PROXY_IP_HEADER: z.string().default("x-forwarded-for"),

    // Background work
    // Rollout switch for the API module gate (module-gate.ts). "off" lets every module route through.
    API_MODULE_GATE: z.enum(["on", "off"]).default("on"),
    // Export file storage (docs/modules/import-export/storage.md). All four of the first group together turn on S3
    // storage; none set means files stay in the database. Secrets belong in `wrangler secret put`, not in git.
    S3_ENDPOINT: z.string().optional(),
    S3_BUCKET: z.string().optional(),
    S3_REGION: z.string().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    S3_PATH_STYLE: z.string().optional(),
    S3_SIGN_PAYLOAD: z.string().optional(),
    S3_MAX_CHUNKS_PER_FILE: z.string().optional(),

    BACKGROUND_RUNNER: z.enum(["waituntil", "node", "inline"]).default("node"),

    // Avatar / storage
    AVATAR_MAX_BYTES: z.coerce.number().int().positive().default(2097152),
    STORAGE_ENDPOINT: z.string().optional(),
    STORAGE_BUCKET: z.string().optional(),
    STORAGE_ACCESS_KEY: z.string().optional(),
    STORAGE_SECRET_KEY: z.string().optional(),
    STORAGE_PUBLIC_BASE_URL: z.string().optional(),

    // Offline sync — PowerSync live sync (Phase 3). RS256 by
    // default: the private JWK signs tokens, the public JWK is
    // published to PowerSync as JWKS (Cloud dashboard or
    // self-hosted service.yaml). Without a key the token endpoint
    // reports SYNC_POWERSYNC_NOT_CONFIGURED and the phone uses
    // checkpoint pull. The signing key must never leave the
    // server; the endpoint is the PowerSync URL the phone
    // connects to (null when the app's own config applies).
    // POWERSYNC_PRIVATE_KEY (HS256 shared secret) is the dev-only
    // fallback: it signs only when POWERSYNC_SIGNING_MODE=hs256
    // AND ALLOW_DEV_POWERSYNC_AUTH=true; production refuses HS256
    // at startup (see the superRefine below). The audience is one
    // shared value for Cloud and self-hosted — never the endpoint
    // URL, which changes per deployment.
    POWERSYNC_PRIVATE_KEY: z.string().optional(),
    POWERSYNC_PRIVATE_KEY_JWK: z.string().optional(),
    POWERSYNC_KID: z.string().optional(),
    POWERSYNC_AUDIENCE: z.string().min(1).default("avuny-powersync"),
    POWERSYNC_SIGNING_MODE: z.enum(["rs256", "hs256"]).default("rs256"),
    POWERSYNC_TOKEN_TTL_SECONDS: z.coerce
      .number()
      .int()
      .min(60)
      .max(3600)
      .default(900),
    ALLOW_DEV_POWERSYNC_AUTH: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    POWERSYNC_ENDPOINT: z.string().optional(),

    // Delivery — email
    RESEND_API_KEY: z.string(),
    EMAIL_FROM: z.string(),
    EMAIL_HOST: z.string().optional(),
    EMAIL_PORT: z.coerce.number().int().optional(),
    EMAIL_USER: z.string().optional(),
    EMAIL_PASS: z.string().optional(),

    // Delivery — WhatsApp
    WHATSAPP_API_URL: z.string().optional(),
    WHATSAPP_API_TOKEN: z.string().optional(),
    WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
    WHATSAPP_OTP_TEMPLATE_NAME: z.string().optional(),
    WHATSAPP_API_VERSION: z.string().default("v23.0"),
    WHATSAPP_DEFAULT_LANG: z.string().default("en"),

    // Audit
    AUDIT_RETENTION_DAYS: z.coerce.number().int().positive().default(365),
    AUDIT_HMAC_SECRET: z.string().min(32),
  })
  .superRefine((data, ctx) => {
    // SESSION_ABSOLUTE_TTL must be >= REFRESH_TOKEN_TTL.
    if (data.SESSION_ABSOLUTE_TTL < data.REFRESH_TOKEN_TTL) {
      ctx.addIssue({
        code: "custom",
        path: ["SESSION_ABSOLUTE_TTL"],
        message: "SESSION_ABSOLUTE_TTL must be >= REFRESH_TOKEN_TTL",
      })
    }

    // Inline runner is refused in production.
    if (data.NODE_ENV === "production" && data.BACKGROUND_RUNNER === "inline") {
      ctx.addIssue({
        code: "custom",
        path: ["BACKGROUND_RUNNER"],
        message:
          "BACKGROUND_RUNNER=inline is not allowed in production (timing leak, D9)",
      })
    }

    // SameSite=none requires an explicit CORS_ORIGINS list.
    if (data.COOKIE_SAMESITE === "none" && data.CORS_ORIGINS.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["CORS_ORIGINS"],
        message: "CORS_ORIGINS must be set when COOKIE_SAMESITE=none",
      })
    }

    // PowerSync signing: HS256 is dev-only. Production refuses it
    // unless the explicit dev opt-in is set (fail closed — a
    // production server must never mint HS256 tokens by accident).
    if (
      data.NODE_ENV === "production" &&
      data.POWERSYNC_SIGNING_MODE === "hs256" &&
      !data.ALLOW_DEV_POWERSYNC_AUTH
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["POWERSYNC_SIGNING_MODE"],
        message:
          "POWERSYNC_SIGNING_MODE=hs256 is not allowed in production (dev-only). Use rs256, or set ALLOW_DEV_POWERSYNC_AUTH=true explicitly for local development only",
      })
    }

    // A configured RS256 private key must be a usable RSA private
    // JWK, and it must have a kid — otherwise the server would
    // start but mint tokens PowerSync cannot verify.
    if (data.POWERSYNC_PRIVATE_KEY_JWK !== undefined) {
      let jwk: unknown
      try {
        jwk = JSON.parse(data.POWERSYNC_PRIVATE_KEY_JWK)
      } catch {
        jwk = null
      }
      const usable =
        typeof jwk === "object" &&
        jwk !== null &&
        (jwk as { kty?: unknown }).kty === "RSA" &&
        typeof (jwk as { n?: unknown }).n === "string" &&
        typeof (jwk as { e?: unknown }).e === "string" &&
        typeof (jwk as { d?: unknown }).d === "string"
      if (!usable) {
        ctx.addIssue({
          code: "custom",
          path: ["POWERSYNC_PRIVATE_KEY_JWK"],
          message:
            "POWERSYNC_PRIVATE_KEY_JWK must be an RSA private JWK (JSON with kty RSA and n, e, d)",
        })
      } else if (!data.POWERSYNC_KID) {
        ctx.addIssue({
          code: "custom",
          path: ["POWERSYNC_KID"],
          message:
            "POWERSYNC_KID is required when POWERSYNC_PRIVATE_KEY_JWK is set (kid scheme powersync-<yyyy>-<nn>)",
        })
      }
    }
  })

/**
 * Parses and validates environment variables.
 *
 * Accepts Node.js process.env or a Cloudflare Worker env binding object.
 * Invalid configuration throws an error with details.
 */
/** One line per issue, `field: message`, the shape loadConfig and assertProductionConfig both report. */
const describeIssues = (
  issues: readonly { path: readonly PropertyKey[]; message: string }[]
) =>
  issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "<root>"
      return `  ${path}: ${issue.message}`
    })
    .join("\n")

export function loadConfig(env: unknown) {
  const parsed = envSchema.safeParse(env)

  if (!parsed.success) {
    throw new Error(
      `Invalid environment variables:\n${describeIssues(parsed.error.issues)}`
    )
  }

  const config = {
    ...parsed.data,
    APP_NAME: "hono-worker-api",
    APP_VERSION: "1.0.0",
    API_BASE_PATH: "/api",
  }

  Object.freeze(config.CORS_ORIGINS)

  return Object.freeze(config)
}

export type AppConfig = ReturnType<typeof loadConfig>

/**
 * A production deployment must not hash POS PINs without the server pepper (#708 review ask): the
 * hash would be weaker than the design says it is, and every verification would fail later instead
 * of at boot. Called from both entry points; test and development environments do not carry the
 * secret, and the POS PIN path throws a named error if it is reached without one.
 */
export function assertProductionSecrets(
  env: Record<string, string | undefined> = process.env
): void {
  // Read the raw environment on purpose: this runs at module load in both entry points, and going
  // through the parsed config would validate the whole schema during the build-time OpenAPI
  // generator, which has no runtime secrets (#708).
  if (env.NODE_ENV === "production" && env.POS_PIN_PEPPER === undefined) {
    throw new Error(
      "POS_PIN_PEPPER must be set in production (at least 32 bytes): POS PIN credentials cannot be created or verified without it"
    )
  }
}

/**
 * Validates the whole environment at boot in production (#1535).
 *
 * `config` is a lazy proxy, so without this the first property read happens inside the CORS
 * middleware on the first request: a short or missing value answered 500 on every path instead of
 * failing the deploy, which is what happened on 2026-12-14. Reading the raw environment on purpose,
 * for the reason `assertProductionSecrets` gives above - the build-time OpenAPI generator has no
 * runtime secrets and must not validate the schema.
 *
 * The pepper keeps its own message in `assertProductionSecrets`: it is optional in the schema, so a
 * missing one is not reported here, and a short one is reported here by field name.
 */
export function assertProductionConfig(
  env: Record<string, string | undefined> = process.env
): void {
  if (env.NODE_ENV !== "production") return

  const parsed = envSchema.safeParse(env)

  if (!parsed.success) {
    throw new Error(
      `Invalid environment variables:\n${describeIssues(parsed.error.issues)}`
    )
  }
}

/**
 * Default configuration singleton.
 *
 * Preserves existing imports:
 * import { config } from "../../../config.js"
 *
 * Requires process.env to be populated by the current runtime.
 */
let cached: AppConfig | undefined
export const getConfig = (env: unknown = process.env) =>
  (cached ??= loadConfig(env))

// keeps existing `import { config }` working
export const config = new Proxy({} as AppConfig, {
  get: (_, key) => getConfig()[key as keyof AppConfig],
})

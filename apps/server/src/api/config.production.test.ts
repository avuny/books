import { describe, it, expect } from "vitest"
import { assertProductionConfig, assertProductionSecrets } from "./config.js"

/**
 * #1535: a production environment is validated at boot, not on the first request.
 *
 * Before this, `config` was a lazy proxy, so the first property read happened inside the CORS
 * middleware: a short or missing value answered 500 on every API path instead of failing the
 * deploy, which is what production did on 2026-12-14.
 */

const valid = (): Record<string, string | undefined> => ({
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://user:pass@db.example.com:5432/books",
  ACCESS_TOKEN_SECRET: "a".repeat(32),
  VERIFICATION_TOKEN_SECRET: "b".repeat(32),
  OTP_SECRET: "c".repeat(32),
  AUDIT_HMAC_SECRET: "d".repeat(32),
  RESEND_API_KEY: "re_test_key",
  EMAIL_FROM: "no-reply@example.com",
  POS_PIN_PEPPER: "e".repeat(32),
})

describe("assertProductionConfig", () => {
  it("passes a valid production environment unchanged", () => {
    expect(() => assertProductionConfig(valid())).not.toThrow()
  })

  it("names the missing field instead of waiting for the first request", () => {
    const env = valid()
    delete env.DATABASE_URL

    expect(() => assertProductionConfig(env)).toThrow(/DATABASE_URL/)
  })

  it("rejects a pepper shorter than 32 characters, naming the field", () => {
    const env = { ...valid(), POS_PIN_PEPPER: "e".repeat(20) }

    expect(() => assertProductionConfig(env)).toThrow(/POS_PIN_PEPPER/)
  })

  it("reports every failing field in the same shape loadConfig uses", () => {
    const env = valid()
    delete env.DATABASE_URL
    delete env.EMAIL_FROM

    let message = ""
    try {
      assertProductionConfig(env)
    } catch (error) {
      message = (error as Error).message
    }

    expect(message).toMatch(/^Invalid environment variables:\n/)
    expect(message).toMatch(/^ {2}DATABASE_URL: /m)
    expect(message).toMatch(/^ {2}EMAIL_FROM: /m)
  })

  it("leaves a missing pepper to assertProductionSecrets, which has the recognisable message", () => {
    const env = valid()
    delete env.POS_PIN_PEPPER

    // The pepper is optional in the schema, so the schema check does not report it.
    expect(() => assertProductionConfig(env)).not.toThrow()
    expect(() => assertProductionSecrets(env)).toThrow(/POS_PIN_PEPPER must be set in production/)
  })

  it("does nothing outside production", () => {
    expect(() => assertProductionConfig({ NODE_ENV: "development" })).not.toThrow()
    expect(() => assertProductionConfig({ NODE_ENV: "test" })).not.toThrow()
    expect(() => assertProductionConfig({})).not.toThrow()
  })
})

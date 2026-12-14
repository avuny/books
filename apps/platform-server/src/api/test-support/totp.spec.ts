import { describe, expect, it } from "vitest"
import {
  freshTotpCode,
  isTotpRejection,
  msLeftInTotpStep,
  withFreshTotp,
} from "./totp.js"
import {
  generateTotpSecret,
  totpCode,
} from "../modules/platform-auth/platform-auth.crypto.js"

/** Issue #113: the TOTP helpers must not leave a code with no validity left. */
describe("totp test helpers", () => {
  it("measures the time left in the current step", () => {
    expect(msLeftInTotpStep(0)).toBe(30_000)
    expect(msLeftInTotpStep(1_000)).toBe(29_000)
    expect(msLeftInTotpStep(29_500)).toBe(500)
    expect(msLeftInTotpStep(30_000)).toBe(30_000)
  })

  it("generates a code the verifier accepts", async () => {
    const secret = generateTotpSecret()
    const code = await freshTotpCode(secret)
    expect(code).toMatch(/^\d{6}$/)
    expect(code).toBe(totpCode(secret))
  })

  it("recognises only a rejected code as retryable", () => {
    expect(
      isTotpRejection({ status: 401, body: { code: "INVALID_CREDENTIALS" } })
    ).toBe(true)
    expect(
      isTotpRejection({ status: 401, body: { code: "INVALID_TICKET" } })
    ).toBe(false)
    expect(isTotpRejection({ status: 200, body: {} })).toBe(false)
    expect(
      isTotpRejection({ status: 500, body: { code: "INVALID_CREDENTIALS" } })
    ).toBe(false)
  })

  it("retries a rejected code once and returns the second outcome", async () => {
    const secret = generateTotpSecret()
    const seen: string[] = []
    const result = await withFreshTotp(async (code) => {
      seen.push(code)
      return seen.length === 1
        ? { status: 401, body: { code: "INVALID_CREDENTIALS" } }
        : { status: 200, body: {} }
    }, secret)
    expect(seen).toHaveLength(2)
    expect(result.status).toBe(200)
  })

  it("does not retry any other outcome", async () => {
    const secret = generateTotpSecret()
    let calls = 0
    const result = await withFreshTotp(async () => {
      calls++
      return { status: 401, body: { code: "INVALID_TICKET" } }
    }, secret)
    expect(calls).toBe(1)
    expect(result.status).toBe(401)
  })
})

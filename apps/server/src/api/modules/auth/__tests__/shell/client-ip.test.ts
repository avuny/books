/**
 * The sign-in throttle counts this address, so it has to be one a client cannot choose (issue #1685).
 *
 * On Cloudflare `cf-connecting-ip` is set by the edge and cannot be forged, while `x-forwarded-for` gets
 * the edge's address APPENDED to whatever the client sent - which makes its first entry client-written.
 * Reading the first entry meant a script that rotated the header got a fresh address bucket per request.
 *
 * The forwarded header is only read outside production. A deployed request without the trusted header
 * lands in one shared bucket rather than getting a client-chosen one, and a value that is not an IP
 * literal never reaches the limiter's `inet` cast.
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import type { Context } from "hono"

vi.mock("../../../../config.js", () => ({ config: { NODE_ENV: "test", COOKIE_SAMESITE: "lax" } }))

import { config } from "../../../../config.js"
import { getClientIp, isIpLiteral, UNKNOWN_CLIENT_ADDRESS } from "../../shell/cookie.helper.js"

const ctx = (headers: Record<string, string>): Context =>
  ({ req: { header: (name: string) => headers[name.toLowerCase()] } }) as unknown as Context

const asProduction = () => {
  ;(config as { NODE_ENV: string }).NODE_ENV = "production"
}

afterEach(() => {
  ;(config as { NODE_ENV: string }).NODE_ENV = "test"
})

describe("getClientIp", () => {
  it("reads the platform address, not the first x-forwarded-for entry", () => {
    expect(
      getClientIp(ctx({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "1.2.3.4, 203.0.113.7" }))
    ).toBe("203.0.113.7")
  })

  it("gives the same address for a rotating x-forwarded-for, so no request gets a fresh bucket", () => {
    const first = getClientIp(ctx({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "1.1.1.1" }))
    const second = getClientIp(ctx({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "9.9.9.9" }))
    expect(first).toBe("203.0.113.7")
    expect(second).toBe(first)
  })

  it("never reads the forwarded header in production, even when it is the only one there", () => {
    asProduction()
    const address = getClientIp(ctx({ "x-forwarded-for": "1.1.1.1" }))
    expect(address).toBe(UNKNOWN_CLIENT_ADDRESS)
    expect(address).not.toBe("1.1.1.1")
  })

  it("puts every production request without the trusted header in the same bucket", () => {
    asProduction()
    const first = getClientIp(ctx({ "x-forwarded-for": "1.1.1.1" }))
    const second = getClientIp(ctx({ "x-forwarded-for": "9.9.9.9" }))
    const third = getClientIp(ctx({}))
    expect(first).toBe(UNKNOWN_CLIENT_ADDRESS)
    expect(second).toBe(first)
    expect(third).toBe(first)
  })

  it("rejects a platform header that is not an IP literal instead of handing it to the cast", () => {
    asProduction()
    expect(getClientIp(ctx({ "cf-connecting-ip": "not-an-ip" }))).toBe(UNKNOWN_CLIENT_ADDRESS)
    expect(getClientIp(ctx({ "cf-connecting-ip": "999.0.0.1" }))).toBe(UNKNOWN_CLIENT_ADDRESS)
    expect(getClientIp(ctx({ "cf-connecting-ip": "2001:db8::1" }))).toBe("2001:db8::1")
  })

  it("falls back to the old expression only outside production", () => {
    expect(getClientIp(ctx({ "x-forwarded-for": "198.51.100.4, 203.0.113.9" }))).toBe("198.51.100.4")
  })

  it("is undefined outside production with no usable header, so the address counter stays off", () => {
    expect(getClientIp(ctx({}))).toBeUndefined()
    expect(getClientIp(ctx({ "x-forwarded-for": "garbage" }))).toBeUndefined()
  })
})

describe("isIpLiteral", () => {
  it("accepts the literals a database will take as inet", () => {
    for (const value of ["203.0.113.7", "0.0.0.0", "255.255.255.255", "2001:db8::1", "::1", "fe80::1:2"]) {
      expect(isIpLiteral(value)).toBe(true)
    }
  })

  it("rejects anything else", () => {
    for (const value of ["", "1.2.3", "256.0.0.1", "1.2.3.4.5", "example.com", "1::2::3", "12345::1", ":::"]) {
      expect(isIpLiteral(value)).toBe(false)
    }
  })
})

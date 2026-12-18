import type { Context } from "hono"
import { getCookie, setCookie, deleteCookie } from "hono/cookie"
import { config } from "../../../config.js"

const REFRESH_COOKIE_NAME = "refresh_token"
const REFRESH_COOKIE_PATH = "/api/auth"

/**
 * The bucket a deployed request falls into when the platform address is missing (issue #1685).
 *
 * It is a real, valid address on purpose: the per-address limit keeps counting those requests, together,
 * instead of switching itself off. One shared bucket is the fail-closed answer - a request that arrives
 * without the trusted header cannot be told apart from any other, so it must not get a bucket of its own.
 */
export const UNKNOWN_CLIENT_ADDRESS = "0.0.0.0"

/** A literal this database will accept as `inet`, so a header cannot reach the cast as a broken value. */
export function isIpLiteral(value: string): boolean {
  if (/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(value)) {
    return value.split(".").every((octet) => Number(octet) <= 255)
  }
  if (!value.includes(":") || !/^[0-9a-fA-F:]+$/.test(value)) return false
  const compressions = value.match(/::/g)?.length ?? 0
  if (compressions > 1 || value.includes(":::")) return false
  const groups = value.split(":").filter((group) => group.length > 0)
  if (groups.some((group) => group.length > 4)) return false
  return compressions === 1 ? groups.length <= 7 : groups.length === 8
}

/**
 * The address the sign-in throttle counts (issue #1685).
 *
 * `cf-connecting-ip` is set by the platform and a client cannot forge it. `x-forwarded-for` is not: the
 * edge appends the address it saw to whatever the client sent, so its FIRST entry is client-written - a
 * script that rotates it gets a fresh address bucket on every request, which is exactly the control the
 * per-address limit exists to provide.
 *
 * So the forwarded header is only ever read outside production, where it is the only thing local runs and
 * tests set. A deployed request without the trusted header gets `UNKNOWN_CLIENT_ADDRESS` instead: the
 * limit still counts it, and it cannot be given a fresh bucket by anything the client writes. A value
 * that is not an IP literal is treated the same way rather than handed to the limiter's `inet` cast.
 */
export function getClientIp(c: Context): string | undefined {
  const platform = c.req.header("cf-connecting-ip")?.trim()
  if (platform && isIpLiteral(platform)) return platform
  if (config.NODE_ENV !== "production") {
    const forwarded = c.req.header("x-forwarded-for")?.split(",")[0]?.trim()
    return forwarded && isIpLiteral(forwarded) ? forwarded : undefined
  }
  return UNKNOWN_CLIENT_ADDRESS
}

export function getClientPlatform(c: Context): "web" | "mobile" {
  const platformHeader = c.req.header("x-client-platform")
  return platformHeader?.toLowerCase() === "mobile" ? "mobile" : "web"
}

export function setRefreshTokenCookie(c: Context, refreshToken: string): void {
  const isSecure =
    config.NODE_ENV === "production" || config.COOKIE_SAMESITE === "none"

  setCookie(c, REFRESH_COOKIE_NAME, refreshToken, {
    path: REFRESH_COOKIE_PATH,
    httpOnly: true,
    secure: isSecure,
    sameSite:
      config.COOKIE_SAMESITE === "none"
        ? "None"
        : config.COOKIE_SAMESITE === "strict"
          ? "Strict"
          : "Lax",
    domain: config.COOKIE_DOMAIN || undefined,
    maxAge: config.REFRESH_TOKEN_TTL,
  })
}

export function clearRefreshTokenCookie(c: Context): void {
  deleteCookie(c, REFRESH_COOKIE_NAME, {
    path: REFRESH_COOKIE_PATH,
    domain: config.COOKIE_DOMAIN || undefined,
  })
}

export function getRefreshTokenFromCookie(c: Context): string | undefined {
  return getCookie(c, REFRESH_COOKIE_NAME)
}

import { beforeEach, describe, expect, it, vi } from "vitest"

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }))
vi.mock("sonner", () => ({ toast: { error: toastError } }))
vi.mock("@/i18n/i18n", () => ({
  default: { t: () => "Your session has expired.", resolvedLanguage: "en", language: "en" },
}))

import { announceSessionExpired, isPublicPath, resetSessionExpiredNotice } from "./session-notice"

/**
 * The unit project runs without a DOM, so `window.location.pathname` is stubbed. That is the only
 * thing the module reads from it.
 */
const location = { pathname: "/" }
;(globalThis as unknown as { window: unknown }).window = { location }

/** Point the module at a route the way a browser would. */
const onRoute = (pathname: string) => {
  location.pathname = pathname
}

describe("#1643 the expiry notice only belongs to a screen a session can lapse on", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetSessionExpiredNotice()
    onRoute("/")
  })

  it("treats the landing page, auth screens and invitation links as public", () => {
    expect(isPublicPath("/")).toBe(true)
    expect(isPublicPath("/auth")).toBe(true)
    expect(isPublicPath("/auth/sign-in")).toBe(true)
    expect(isPublicPath("/invitations/accept")).toBe(true)
    expect(isPublicPath("/organization/abc/items")).toBe(false)
    expect(isPublicPath("/organization")).toBe(false)
  })

  it("says nothing to a visitor on the public landing page", () => {
    onRoute("/")

    announceSessionExpired()

    expect(toastError).not.toHaveBeenCalled()
  })

  it("says nothing on the sign-in screen", () => {
    onRoute("/auth/sign-in")

    announceSessionExpired()

    expect(toastError).not.toHaveBeenCalled()
  })

  it("still announces once inside the app, which is the #1555 case", () => {
    onRoute("/organization/abc/items")

    announceSessionExpired()
    announceSessionExpired()

    expect(toastError).toHaveBeenCalledTimes(1)
  })

  it("announces again after a request succeeds, so the next expiry is not swallowed", () => {
    onRoute("/organization/abc/items")

    announceSessionExpired()
    resetSessionExpiredNotice()
    announceSessionExpired()

    expect(toastError).toHaveBeenCalledTimes(2)
  })
})

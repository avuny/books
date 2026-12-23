import { beforeEach, describe, expect, it, vi } from "vitest"

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }))
vi.mock("sonner", () => ({ toast: { error: toastError } }))
vi.mock("@/i18n/i18n", () => ({
  default: {
    t: () => "Your session has expired.",
    resolvedLanguage: "en",
    language: "en",
  },
}))

import {
  announceSessionExpired,
  currentPathname,
  isPublicPath,
  resetSessionExpiredNotice,
} from "./session-notice"

/** The unit project runs without a DOM, so only what the module reads is stubbed. */
const location = { pathname: "/" }
;(globalThis as unknown as { window: unknown }).window = { location }

describe("#1643 the expiry notice belongs to a screen a session can lapse on", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetSessionExpiredNotice()
    location.pathname = "/"
  })

  it("classifies the landing page, auth screens and invitation links as public", () => {
    expect(isPublicPath("/")).toBe(true)
    expect(isPublicPath("/auth")).toBe(true)
    expect(isPublicPath("/auth/sign-in")).toBe(true)
    expect(isPublicPath("/invitations/accept")).toBe(true)
    expect(isPublicPath("/organization/abc/items")).toBe(false)
    expect(isPublicPath("/organization")).toBe(false)
  })

  it("reports the route the request is being sent from", () => {
    location.pathname = "/auth/sign-in"
    expect(currentPathname()).toBe("/auth/sign-in")
  })

  it("says nothing for the session probe sent from the public landing page", () => {
    // The landing page asks for the current user on every visit; a visitor who never signed in
    // must not be told their session expired.
    announceSessionExpired({
      issuedOnPublicRoute: true,
      requestUrl: "/api/users/me",
    })
    announceSessionExpired({
      issuedOnPublicRoute: true,
      requestUrl: "/api/auth/refresh",
    })

    expect(toastError).not.toHaveBeenCalled()
  })

  it("still announces a real request that failed, whatever route it came from", () => {
    // Narrow on purpose: only the bootstrap probe is exempt. A list or a save that fails keeps
    // the notice, which is the #1555 behaviour.
    announceSessionExpired({
      issuedOnPublicRoute: true,
      requestUrl: "/api/item/categories",
    })

    expect(toastError).toHaveBeenCalledTimes(1)
  })

  it("announces for a request sent from inside the app, even if the app has since redirected", () => {
    // The #1555 case: the request left an authenticated screen, and by the time the failure lands
    // the guard may already have moved the browser to sign-in. The notice still belongs to the
    // person who was working.
    announceSessionExpired({ issuedOnPublicRoute: false })
    announceSessionExpired({ issuedOnPublicRoute: false })

    expect(toastError).toHaveBeenCalledTimes(1)
  })

  it("announces again after a request succeeds, so the next expiry is not swallowed", () => {
    announceSessionExpired({})
    resetSessionExpiredNotice()
    announceSessionExpired({})

    expect(toastError).toHaveBeenCalledTimes(2)
  })
})

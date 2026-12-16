import { beforeEach, describe, expect, it, vi } from "vitest"

const toastError = vi.fn()
vi.mock("sonner", () => ({ toast: { error: toastError } }))
vi.mock("@/i18n/i18n", () => ({
  default: { t: () => "Your session has expired.", resolvedLanguage: "en", language: "en" },
}))

const storage: Record<string, string> = {}
globalThis.localStorage = {
  getItem: (key: string) => storage[key] ?? null,
  setItem: (key: string, value: string) => {
    storage[key] = value
  },
  removeItem: (key: string) => {
    delete storage[key]
  },
  clear: () => {
    for (const key of Object.keys(storage)) delete storage[key]
  },
  length: 0,
  key: () => null,
}

/**
 * #1643: the notice is about losing a session, so it is only shown to a tab that had one.
 * #1555: a tab that signed in and then lost its token must still be told.
 *
 * The modules hold that state at import time (it is seeded from storage), so each case loads them
 * fresh after arranging storage - that is what a page load does.
 */
const load = async () => {
  vi.resetModules()
  const notice = await import("./session-notice")
  const tokens = await import("./token-storage")
  return { ...notice, ...tokens }
}

describe("announceSessionExpired (#1643, #1555)", () => {
  beforeEach(() => {
    localStorage.clear()
    toastError.mockClear()
  })

  it("says nothing in a tab that never held a session", async () => {
    // The public landing page asks for the current user on every visit; a visitor who never signed
    // in gets 401s and must not be told their session expired.
    const { announceSessionExpired } = await load()

    announceSessionExpired()

    expect(toastError).not.toHaveBeenCalled()
  })

  it("announces once in a tab that signed in and then lost its token", async () => {
    // The #1555 state: signed in earlier, token gone, refresh cannot revive it.
    const { announceSessionExpired, tokenStorage } = await load()
    tokenStorage.setAccessToken("stale-token")
    tokenStorage.removeAccessToken()

    announceSessionExpired()
    announceSessionExpired()

    expect(toastError).toHaveBeenCalledTimes(1)
  })

  it("counts a token already in storage at load, so a reload of a signed-in tab still announces", async () => {
    localStorage.setItem("accessToken", "token-from-a-previous-page")

    const { announceSessionExpired } = await load()

    announceSessionExpired()

    expect(toastError).toHaveBeenCalledTimes(1)
  })

  it("stops announcing again once a request has succeeded", async () => {
    const { announceSessionExpired, resetSessionExpiredNotice, tokenStorage } = await load()
    tokenStorage.setAccessToken("stale-token")

    announceSessionExpired()
    expect(toastError).toHaveBeenCalledTimes(1)

    resetSessionExpiredNotice()
    announceSessionExpired()
    expect(toastError).toHaveBeenCalledTimes(2)
  })
})

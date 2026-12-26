import { beforeEach, describe, expect, it, vi } from "vitest"

import { refreshAccessToken } from "./refresh-token"
import { announceSessionExpired } from "./session-notice"
import { ensureLiveSession, isAccessTokenFresh } from "./session-guard"
import { tokenStorage } from "./token-storage"

vi.mock("./refresh-token")
vi.mock("./session-notice")

// Node has no Web Storage before v25 and this suite runs without a DOM env.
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

// base64url without Buffer: the web project has no node types, and the token only has to be
// decodable by the guard, not by a real server.
const base64url = (value: string) =>
  btoa(value).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")

const jwt = (payload: Record<string, unknown>) =>
  `header.${base64url(JSON.stringify(payload))}.signature`

const NOW = 1_700_000_000_000

describe("isAccessTokenFresh (#1572)", () => {
  it("is fresh while the token is inside its exp", () => {
    expect(isAccessTokenFresh(jwt({ exp: NOW / 1000 + 600 }), NOW)).toBe(true)
  })

  it("is stale once the token is past its exp", () => {
    expect(isAccessTokenFresh(jwt({ exp: NOW / 1000 - 1 }), NOW)).toBe(false)
  })

  it("treats a token it cannot date as fresh rather than inventing an expiry", () => {
    expect(isAccessTokenFresh(jwt({ sub: "no-exp" }), NOW)).toBe(true)
    expect(isAccessTokenFresh("not-a-jwt", NOW)).toBe(true)
  })
})

describe("ensureLiveSession (#1572)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it("does nothing when the token is still inside its exp", async () => {
    tokenStorage.setAccessToken(
      jwt({ exp: Math.floor(Date.now() / 1000) + 600 })
    )
    await expect(ensureLiveSession()).resolves.toBe(true)
    expect(refreshAccessToken).not.toHaveBeenCalled()
    expect(announceSessionExpired).not.toHaveBeenCalled()
  })

  it("leaves a signed-out request alone, so the sign-in screen never sees the notice", async () => {
    await expect(ensureLiveSession()).resolves.toBe(true)
    expect(refreshAccessToken).not.toHaveBeenCalled()
    expect(announceSessionExpired).not.toHaveBeenCalled()
  })

  it("revives a stale token instead of calling it expired", async () => {
    tokenStorage.setAccessToken(jwt({ exp: 1 }))
    vi.mocked(refreshAccessToken).mockResolvedValueOnce("new-token")
    await expect(ensureLiveSession()).resolves.toBe(true)
    expect(refreshAccessToken).toHaveBeenCalledTimes(1)
    expect(announceSessionExpired).not.toHaveBeenCalled()
  })

  it("raises the notice and stops the write when the session cannot be revived", async () => {
    tokenStorage.setAccessToken(jwt({ exp: 1 }))
    vi.mocked(refreshAccessToken).mockRejectedValueOnce(new Error("401"))
    await expect(ensureLiveSession()).resolves.toBe(false)
    expect(announceSessionExpired).toHaveBeenCalledTimes(1)
  })

  it("clears the dead token, so the sign-in the notice asks for is not cancelled", async () => {
    tokenStorage.setAccessToken(jwt({ exp: 1 }))
    vi.mocked(refreshAccessToken).mockRejectedValueOnce(new Error("401"))
    await expect(ensureLiveSession()).resolves.toBe(false)
    expect(tokenStorage.getAccessToken()).toBeNull()
    // The next write is the sign-in POST: no token means the guard leaves it alone.
    await expect(ensureLiveSession()).resolves.toBe(true)
    expect(refreshAccessToken).toHaveBeenCalledTimes(1)
  })

  it("shares one refresh between concurrent writes", async () => {
    tokenStorage.setAccessToken(jwt({ exp: 1 }))
    vi.mocked(refreshAccessToken).mockResolvedValue("new-token")
    const results = await Promise.all([
      ensureLiveSession(),
      ensureLiveSession(),
      ensureLiveSession(),
    ])
    expect(results).toEqual([true, true, true])
    expect(refreshAccessToken).toHaveBeenCalledTimes(1)
  })
})

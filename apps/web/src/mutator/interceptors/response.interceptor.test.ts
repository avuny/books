import { beforeEach, describe, expect, it, vi } from "vitest"
import type { AxiosError } from "axios"

import { announceSessionExpired } from "../auth/session-notice"
import { refreshAccessToken } from "../auth/refresh-token"
import { tokenStorage } from "../auth/token-storage"
import { responseErrorInterceptor } from "./response.interceptor"

vi.mock("../auth/session-notice", () => ({ announceSessionExpired: vi.fn() }))
vi.mock("../auth/refresh-token", () => ({ refreshAccessToken: vi.fn() }))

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

/** A 401 the interceptor treats as a possible expiry: refresh status plus a refresh error code. */
const expiredError = (authorization?: string) => {
  const headers = new Headers()
  if (authorization) headers.set("Authorization", authorization)

  return {
    config: { headers, _retry: false },
    response: { status: 401, data: { code: "UNAUTHENTICATED" } },
  } as unknown as AxiosError<any>
}

describe("responseErrorInterceptor session notice (#1643, #1555)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    vi.mocked(refreshAccessToken).mockRejectedValue(new Error("refresh failed"))
  })

  it("says nothing when a signed-out visitor's request is refused", async () => {
    // The public landing page asks for the current user on every visit. No token, no bearer
    // header: the 401 is "not signed in", not an expiry.
    await expect(responseErrorInterceptor(expiredError())).rejects.toThrow(/refresh failed/)

    expect(refreshAccessToken).toHaveBeenCalledTimes(1)
    expect(announceSessionExpired).not.toHaveBeenCalled()
  })

  it("announces the expiry when the request carried a token from storage", async () => {
    tokenStorage.setAccessToken("stale-token")

    await expect(
      responseErrorInterceptor(expiredError("Bearer stale-token"))
    ).rejects.toThrow(/refresh failed/)

    expect(announceSessionExpired).toHaveBeenCalledTimes(1)
    expect(tokenStorage.getAccessToken()).toBeNull()
  })

  it("announces the expiry when the bearer header is the only evidence of a session", async () => {
    await expect(
      responseErrorInterceptor(expiredError("Bearer stale-token"))
    ).rejects.toThrow(/refresh failed/)

    expect(announceSessionExpired).toHaveBeenCalledTimes(1)
  })

  it("leaves a 401 that is not a refreshable expiry alone", async () => {
    const error = {
      config: { headers: new Headers(), _retry: false },
      response: { status: 401, data: { code: "INVALID_CREDENTIALS" } },
    } as unknown as AxiosError<any>

    await expect(responseErrorInterceptor(error)).rejects.toBe(error)

    expect(refreshAccessToken).not.toHaveBeenCalled()
    expect(announceSessionExpired).not.toHaveBeenCalled()
  })
})

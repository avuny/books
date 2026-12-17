import { beforeEach, describe, expect, it, vi } from "vitest"

import { refreshAccessToken } from "../auth/refresh-token"
import { announceSessionExpired } from "../auth/session-notice"
import { tokenStorage } from "../auth/token-storage"
import { responseErrorInterceptor } from "./response.interceptor"

vi.mock("../auth/refresh-token")
vi.mock("../auth/session-notice")
vi.mock("../axios-instance", () => ({
  AXIOS_INSTANCE: vi.fn(async () => ({ data: "retried" })),
}))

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

const unauthorized = (
  code = "UNAUTHENTICATED",
  config: Record<string, unknown> = {}
) =>
  ({
    config: { headers: {}, ...config },
    response: { status: 401, data: { code } },
  }) as never

// #1343 on dev's #1643 mechanism: the interceptor's job is to hand the notice the
// context it needs - where the failing request was sent from and which request it
// was - so session-notice can stay silent for a signed-out invitee's session probe
// while a real in-app expiry still announces. The suppression itself is covered by
// session-notice.test.ts.
describe("responseErrorInterceptor session-expiry notice (#1555, #1343, #1643)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it("announces expiry when a held token cannot be refreshed", async () => {
    tokenStorage.setAccessToken("stale-token")
    vi.mocked(refreshAccessToken).mockRejectedValueOnce(new Error("nope"))

    await expect(responseErrorInterceptor(unauthorized())).rejects.toThrow(
      "nope"
    )
    expect(announceSessionExpired).toHaveBeenCalledTimes(1)
    expect(tokenStorage.getAccessToken()).toBeNull()
  })

  it("forwards the public-route probe context so the notice can stay silent for a signed-out invitee", async () => {
    vi.mocked(refreshAccessToken).mockRejectedValueOnce(new Error("nope"))

    await expect(
      responseErrorInterceptor(
        unauthorized("UNAUTHENTICATED", {
          issuedOnPublicRoute: true,
          url: "/users/me",
        })
      )
    ).rejects.toThrow("nope")
    expect(announceSessionExpired).toHaveBeenCalledTimes(1)
    expect(announceSessionExpired).toHaveBeenCalledWith({
      issuedOnPublicRoute: true,
      requestUrl: "/users/me",
    })
  })

  it("forwards the in-app context so a real expiry still announces", async () => {
    tokenStorage.setAccessToken("stale-token")
    vi.mocked(refreshAccessToken).mockRejectedValueOnce(new Error("nope"))

    await expect(
      responseErrorInterceptor(
        unauthorized("UNAUTHENTICATED", {
          issuedOnPublicRoute: false,
          url: "/organizations/1/items",
        })
      )
    ).rejects.toThrow("nope")
    expect(announceSessionExpired).toHaveBeenCalledWith({
      issuedOnPublicRoute: false,
      requestUrl: "/organizations/1/items",
    })
  })

  it("does not refresh on a non-refreshable 401", async () => {
    tokenStorage.setAccessToken("stale-token")

    await expect(
      responseErrorInterceptor(unauthorized("INVALID_CREDENTIALS"))
    ).rejects.toBeDefined()
    expect(refreshAccessToken).not.toHaveBeenCalled()
    expect(announceSessionExpired).not.toHaveBeenCalled()
  })
})

import { beforeEach, describe, expect, it, vi } from "vitest"
import type { InternalAxiosRequestConfig } from "axios"

import { ensureLiveSession } from "../auth/session-guard"
import { tokenStorage } from "../auth/token-storage"
import { requestInterceptor } from "./request.interceptor"

vi.mock("../auth/session-guard")
vi.mock("js-cookie", () => ({ default: { get: () => null } }))
vi.mock("@/i18n/i18n", () => ({
  default: { resolvedLanguage: "en", language: "en" },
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

const config = (method: string) =>
  ({ method, headers: new Headers() }) as unknown as InternalAxiosRequestConfig

describe("requestInterceptor session guard (#1572)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    tokenStorage.setAccessToken("token")
  })

  it("checks the session before a write and stops it when it cannot be revived", async () => {
    vi.mocked(ensureLiveSession).mockResolvedValueOnce(false)
    await expect(requestInterceptor(config("post"))).rejects.toThrow(
      /session expired/
    )
    expect(ensureLiveSession).toHaveBeenCalledTimes(1)
  })

  it("sends the write when the session is alive", async () => {
    vi.mocked(ensureLiveSession).mockResolvedValueOnce(true)
    const result = await requestInterceptor(config("patch"))
    expect(ensureLiveSession).toHaveBeenCalledTimes(1)
    expect(result.headers.get("Authorization")).toBe("Bearer token")
  })

  it("never holds up a read", async () => {
    const result = await requestInterceptor(config("get"))
    expect(ensureLiveSession).not.toHaveBeenCalled()
    expect(result.headers.get("Authorization")).toBe("Bearer token")
  })
})

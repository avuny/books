import { describe, expect, it } from "vitest"

import { API_URL, assertLocalApi } from "./env.ts"

/**
 * The harness creates real accounts and organizations against whatever `API_URL` points at
 * (#1054), so a non-local URL has to fail loudly instead of writing to that environment.
 */
describe("assertLocalApi", () => {
  it.each(["http://localhost:4100", "http://127.0.0.1:4100", "http://[::1]:4100"])(
    "accepts the local URL %s",
    (url) => {
      expect(assertLocalApi(url)).toBe(url)
    }
  )

  it("reads an IPv6 host with its brackets, which is why both forms are accepted", () => {
    // A URL cannot carry a bare `::1` as its host, so `hostname` comes back as `[::1]`.
    // The platform seeds' three-host list would refuse that; this guard accepts both.
    expect(new URL("http://[::1]:4100").hostname).toBe("[::1]")
    expect(assertLocalApi("http://[::1]:4100")).toBe("http://[::1]:4100")
  })

  it("accepts the API_URL the harness actually uses", () => {
    expect(API_URL.startsWith("http://localhost:")).toBe(true)
    expect(assertLocalApi(API_URL)).toBe(API_URL)
  })

  it.each(["https://books.example.com", "http://10.0.0.5:4100", "https://api.staging.example"])(
    "refuses %s and names the URL it refused",
    (url) => {
      expect(() => assertLocalApi(url)).toThrow(url)
      expect(() => assertLocalApi(url)).toThrow(/runs only against a local API/)
    }
  )
})

import { describe, expect, it } from "vitest"

import { assertLocalApi } from "./env.ts"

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

  it.each(["https://books.example.com", "http://10.0.0.5:4100", "https://api.staging.example"])(
    "refuses %s and names the URL it refused",
    (url) => {
      expect(() => assertLocalApi(url)).toThrow(url)
      expect(() => assertLocalApi(url)).toThrow(/runs only against a local API/)
    }
  )
})

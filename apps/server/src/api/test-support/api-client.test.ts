import { describe, expect, it } from "vitest"

import { expectHeader, type ApiBody, type ApiResponse } from "./api-client.js"

const response = (
  status: number,
  body: ApiBody<unknown>,
  headers: Record<string, string> = {}
): ApiResponse<unknown> => ({ status, body, headers: new Headers(headers) })

const failure = (code: string, message: string): ApiBody<never> => ({
  success: false,
  code,
  message,
  type: "server",
})

const ok = (data: unknown): ApiBody<unknown> => ({ success: true, data })

describe("expectHeader", () => {
  // The failing direction first: this helper exists because a failed request used to surface as
  // "expected null to be 'private, no-store'" with the status and body discarded (#2210).
  it("names the status and the body when the request failed, instead of a null header", () => {
    const res = response(500, failure("INTERNAL", "boom"))
    expect(() =>
      expectHeader(res, "cache-control", "private, no-store")
    ).toThrowError(
      /Expected a 2xx response before reading its cache-control header, got 500 .*"code":"INTERNAL".*"message":"boom"/
    )
  })

  it("names a 401 as a 401, not as a missing header", () => {
    const res = response(401, failure("UNAUTHORIZED", "no session"))
    expect(() =>
      expectHeader(res, "cache-control", "private, no-store")
    ).toThrowError(/got 401 .*UNAUTHORIZED/)
  })

  it("names the value it found and the response it found it on when the header is wrong", () => {
    const res = response(200, ok({ orgId: "o1" }), {
      "cache-control": "public, max-age=60",
    })
    expect(() =>
      expectHeader(res, "cache-control", "private, no-store")
    ).toThrowError(
      /Expected cache-control to be "private, no-store", got "public, max-age=60" \(200 \{"success":true,"data":\{"orgId":"o1"\}\}\)/
    )
  })

  it("names a missing header on a 200 the same way, so the two cases are distinguishable", () => {
    const res = response(200, ok({ orgId: "o1" }))
    expect(() =>
      expectHeader(res, "cache-control", "private, no-store")
    ).toThrowError(/got null \(200 /)
  })

  it("passes silently when the status is 2xx and the header matches", () => {
    const res = response(200, ok({ orgId: "o1" }), {
      "cache-control": "private, no-store",
    })
    expect(() =>
      expectHeader(res, "cache-control", "private, no-store")
    ).not.toThrow()
  })
})

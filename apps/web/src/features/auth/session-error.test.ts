import { describe, expect, it } from "vitest"

import { httpStatusOf, isSignedOut } from "./session-error"

const axiosError = (status?: number) =>
  status === undefined ? new Error("Network Error") : { response: { status } }

describe("httpStatusOf", () => {
  it("reads the status off an axios-shaped error", () => {
    expect(httpStatusOf(axiosError(500))).toBe(500)
  })

  it("is undefined for a network failure, which never reached the server", () => {
    expect(httpStatusOf(axiosError())).toBeUndefined()
  })

  it("is undefined for a thrown non-error", () => {
    expect(httpStatusOf("boom")).toBeUndefined()
    expect(httpStatusOf(null)).toBeUndefined()
  })
})

describe("isSignedOut", () => {
  it("is true only for 401", () => {
    expect(isSignedOut(axiosError(401))).toBe(true)
  })

  it("is false for a refusal, a missing row, a server failure and a network failure", () => {
    expect(isSignedOut(axiosError(403))).toBe(false)
    expect(isSignedOut(axiosError(404))).toBe(false)
    expect(isSignedOut(axiosError(500))).toBe(false)
    expect(isSignedOut(axiosError())).toBe(false)
  })
})

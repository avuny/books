import { describe, expect, it, vi } from "vitest"

import { createOpenApiDocumentBody } from "./openapi-document.js"

describe("createOpenApiDocumentBody", () => {
  it("builds once and serves the same bytes on every later call", () => {
    const build = vi.fn(() => ({ paths: { "/a": {} } }))
    const body = createOpenApiDocumentBody(build)

    const first = body()
    const second = body()
    const third = body()

    expect(build).toHaveBeenCalledTimes(1)
    expect(second).toBe(first)
    expect(third).toBe(first)
    expect(JSON.parse(first)).toEqual({ paths: { "/a": {} } })
  })

  it("does not cache a failed build, so the next request tries again", () => {
    const build = vi
      .fn<() => unknown>()
      .mockImplementationOnce(() => {
        throw new Error("registry not ready")
      })
      .mockImplementation(() => ({ ok: true }))
    const body = createOpenApiDocumentBody(build)

    expect(() => body()).toThrow("registry not ready")
    expect(JSON.parse(body())).toEqual({ ok: true })
    expect(build).toHaveBeenCalledTimes(2)
  })
})

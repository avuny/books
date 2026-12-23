import { describe, expect, it, vi } from "vitest"

import worker, { isApiPath, type WebWorkerEnv } from "./worker"

/** A binding that records what it was handed and answers with a body this test controls. */
const binding = (response: () => Response) => ({
  fetch: vi.fn(async (_request: Request) => response()),
})

const env = (
  api: ReturnType<typeof binding>,
  assets: ReturnType<typeof binding>
) => ({ API: api, ASSETS: assets }) satisfies WebWorkerEnv

describe("the web Worker keeps the browser on the web origin (#1591)", () => {
  it("treats /api and everything under it as the API's", () => {
    expect(isApiPath("/api")).toBe(true)
    expect(isApiPath("/api/auth/refresh")).toBe(true)
    expect(isApiPath("/api/items?page=2")).toBe(true)
    // Near misses stay with the app: a prefix check that accepts these would swallow a page.
    expect(isApiPath("/apix")).toBe(false)
    expect(isApiPath("/items/api")).toBe(false)
    expect(isApiPath("/")).toBe(false)
  })

  it("forwards an API request to the binding untouched", async () => {
    const api = binding(() => new Response("{}", { status: 200 }))
    const assets = binding(() => new Response("assets"))

    const request = new Request("https://web.example/api/items?page=2", {
      method: "POST",
      headers: {
        cookie: "refresh_token=abc",
        "content-type": "application/json",
      },
      body: JSON.stringify({ name: "Cement" }),
    })
    const response = await worker.fetch(request, env(api, assets))

    expect(response.status).toBe(200)
    expect(assets.fetch).not.toHaveBeenCalled()
    expect(api.fetch).toHaveBeenCalledTimes(1)
    // The same Request object, not a copy: method, headers and body survive by construction.
    expect(api.fetch.mock.calls[0][0]).toBe(request)
  })

  it("returns the API's response as it is, so several Set-Cookie headers survive", async () => {
    const upstream = new Response("{}", { status: 200 })
    upstream.headers.append(
      "set-cookie",
      "refresh_token=one; Path=/api/auth; HttpOnly"
    )
    upstream.headers.append("set-cookie", "csrf=two; Path=/api/auth")
    const api = binding(() => upstream)

    const response = await worker.fetch(
      new Request("https://web.example/api/auth/refresh", { method: "POST" }),
      env(
        api,
        binding(() => new Response("assets"))
      )
    )

    expect(response).toBe(upstream)
    expect(response.headers.getSetCookie()).toHaveLength(2)
  })

  it("leaves a page request to the assets binding", async () => {
    const api = binding(() => new Response("api"))
    const assets = binding(() => new Response("<html></html>"))

    const response = await worker.fetch(
      new Request("https://web.example/organization/abc/items"),
      env(api, assets)
    )

    expect(await response.text()).toBe("<html></html>")
    expect(api.fetch).not.toHaveBeenCalled()
  })
})

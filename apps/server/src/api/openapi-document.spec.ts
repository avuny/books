import { describe, expect, it, vi } from "vitest"

import { app } from "../index.js"
import { loadOpenApiDocumentBody } from "./openapi-document.js"
import { APP_NAME, APP_VERSION } from "./routes.js"

const OPENAPI_DOCUMENT_BODY = await loadOpenApiDocumentBody()

describe("the OpenAPI document route", () => {
  it("serves the document on a first request without building it", async () => {
    // The cold-isolate case (#1641): a fresh isolate used to pay the whole build on its first
    // request, be terminated for the CPU it cost, and so could never cache anything. Nothing on
    // this path may build the document, so the first request is as cheap as the thousandth.
    const build = vi.spyOn(app, "getOpenAPIDocument")

    const response = await app.request("/api/openapi.json")

    expect(response.status).toBe(200)
    expect(build).not.toHaveBeenCalled()
    build.mockRestore()
  })

  it("serves exactly the bytes that were generated, with a JSON content type", async () => {
    const response = await app.request("/api/openapi.json")

    expect(response.headers.get("content-type")).toContain("application/json")
    expect(await response.text()).toBe(OPENAPI_DOCUMENT_BODY)
  })

  it("is the document the registry produces now, so a route cannot land without regenerating", () => {
    // The committed bytes are only correct while they match the registry. This is the guard that
    // makes a stale document a red build instead of a quietly wrong one; regenerate with
    // `pnpm --filter @avuny/books-server openapi:generate`.
    const built = app.getOpenAPIDocument({
      openapi: "3.0.0",
      info: { title: APP_NAME, version: APP_VERSION },
    })

    expect(JSON.stringify(built)).toBe(OPENAPI_DOCUMENT_BODY)
  })

  it("carries the whole route set", () => {
    const document = JSON.parse(OPENAPI_DOCUMENT_BODY) as {
      paths?: Record<string, unknown>
    }

    expect(Object.keys(document.paths ?? {}).length).toBeGreaterThan(500)
  })
})

import { Hono } from "hono"
import { describe, expect, it } from "vitest"
import { onError } from "./onError.js"

// AC26 for the platform app: an unexpected throw must not return the error text. A Postgres
// message can quote the failing value and a constraint name, and this app is where
// cross-organization rows live, so the body carries a fixed message and the detail stays in the log.
const appWithBoom = (message: string) => {
  const app = new Hono()
  app.onError(onError)
  app.get("/boom", () => {
    throw new Error(message)
  })
  return app
}

describe("platform onError", () => {
  it("returns the standard 500 body with a generic message", async () => {
    const res = await appWithBoom("kaboom").request("/boom")

    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({
      success: false,
      type: "server",
      code: "SERVER_ERROR",
      message: "Internal server error",
    })
  })

  it("keeps a database-shaped error text out of the body", async () => {
    const app = appWithBoom(
      'duplicate key value violates unique constraint "organizations_code_key" (code)=(acme-holdings)'
    )
    const res = await app.request("/boom")

    // Assert on the raw body: that is exactly what a caller would read.
    const text = await res.text()
    expect(text).not.toContain("duplicate key")
    expect(text).not.toContain("organizations_code_key")
    expect(text).not.toContain("acme-holdings")
    expect(JSON.parse(text)).toEqual({
      success: false,
      type: "server",
      code: "SERVER_ERROR",
      message: "Internal server error",
    })
  })
})

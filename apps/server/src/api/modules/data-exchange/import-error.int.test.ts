import { randomUUID } from "node:crypto"
import { beforeAll, describe, expect, it, vi } from "vitest"
import { createTestApp, createUserWithOrganization, type TestApp } from "../../test-support/index.js"

// AC26: an unexpected internal failure surfaces as a generic 500 (SERVER_ERROR,
// "Internal server error") and never leaks the error message or a stack trace to the
// caller. The full error stays in the server log (onError.ts logs err.message).
describe("internal failures return a generic error (integration)", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("a thrown error in advance-import returns a generic 500 without the error details", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    // Imported dynamically after createTestApp() so the test env is loaded and the module
    // graph is the same instance the routes hold (static import here breaks the import order).
    const { getDataExchangeService } = await import("./deps.js")
    const service = getDataExchangeService()
    const spy = vi
      .spyOn(service, "advanceImport")
      .mockRejectedValueOnce(new Error("sensitive db detail: password=hunter2 at db.internal:5432"))

    const res = await owner.api.post(
      `/dataExchange/organizations/${org.id}/data-exchange/imports/${randomUUID()}/advance`,
      { json: {} }
    )

    expect(spy).toHaveBeenCalledOnce()
    expect(res.status).toBe(500)
    const body = res.body as { success: boolean; type: string; code: string; message: string }
    expect(body).toEqual({
      success: false,
      type: "server",
      code: "SERVER_ERROR",
      message: "Internal server error",
    })
    expect(JSON.stringify(body)).not.toContain("password")
    expect(JSON.stringify(body)).not.toContain("sensitive")
    expect(JSON.stringify(body)).not.toContain(" at ")
    spy.mockRestore()
  })
})

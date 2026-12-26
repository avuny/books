import { beforeAll, describe, expect, it } from "vitest"
import { createTestApp, type TestApp } from "./test-support/index.js"

/**
 * #2105 against the real app: a body that is not parseable JSON is the caller's error, not ours.
 *
 * Hono's JSON body parser throws `HTTPException(400)` from `validator("json", ...)` before zod runs,
 * so the router's validation hook never sees it. The global handler used to answer 500 for that,
 * which reads to a client as "retry later" and puts caller errors into server-error monitoring.
 *
 * These requests go to the raw app rather than through the typed client on purpose: the point is a
 * body the client would never build.
 */
describe("malformed JSON bodies (real database)", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  // The app is mounted at `/api` (routes.ts basePath), so the raw request carries the prefix.
  const signIn = "/api/auth/sign-in"

  const postRaw = (path: string, body: string) =>
    t.app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    })

  it("answers 400 VALIDATION_ERROR, not 500, for an empty body", async () => {
    const res = await postRaw(signIn, "")
    expect(res.status).toBe(400)
    const json = (await res.json()) as { success: boolean; type: string; code: string }
    expect(json).toMatchObject({ success: false, type: "validation", code: "VALIDATION_ERROR" })
  })

  it("answers 400 VALIDATION_ERROR, not 500, for truncated JSON", async () => {
    const res = await postRaw(signIn, '{"email":')
    expect(res.status).toBe(400)
    const json = (await res.json()) as { code: string }
    expect(json.code).toBe("VALIDATION_ERROR")
  })

  it("keeps 422 for a parseable body of the wrong shape", async () => {
    const res = await postRaw(signIn, '{"nope":1}')
    expect(res.status).toBe(422)
    const json = (await res.json()) as { type: string; code: string }
    expect(json).toMatchObject({ type: "validation", code: "VALIDATION_ERROR" })
  })
})

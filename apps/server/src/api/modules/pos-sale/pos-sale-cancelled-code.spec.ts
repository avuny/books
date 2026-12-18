/**
 * #1728 — the code a cancelled sale answers.
 *
 * `POS_SALE_NOT_CANCELLABLE` is `cancel`'s refusal: the sale may not be cancelled. `advance` and `create` used
 * the same code to mean the opposite situation — the sale IS cancelled, so it cannot continue — and the locale
 * copy ("This sale cannot be cancelled from the register") was true for one caller and false for the other two.
 *
 * These tests pin the split: the new code where the sale is already cancelled, the old code where it still means
 * what it says, and copy for the new code in both locales.
 */
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { dirname, resolve } from "node:path"

import { describe, expect, it } from "vitest"
import { advancePosSaleRoute } from "./hono-routes/advance-pos-sale.route.js"
import { cancelPosSaleRoute } from "./hono-routes/cancel-pos-sale.route.js"
import { createPosSaleRoute } from "./hono-routes/create-pos-sale.route.js"

const ORG = "11111111-1111-4111-8111-111111111111"
const SALE = "22222222-2222-4222-8222-222222222222"

const withUser = async (c: any, next: any) => {
  c.set("user", { id: "u1" })
  await next()
}
const allow = () => withUser

const deps = (service: unknown) => ({
  service: service as never,
  requireAuth: withUser as never,
  requirePermission: allow as never,
})

function codesOn409(router: { getOpenAPIDocument: (config: never) => unknown }): string {
  const doc = router.getOpenAPIDocument({ openapi: "3.0.0", info: { title: "t", version: "1" } } as never) as {
    paths: Record<string, Record<string, { responses?: Record<string, unknown> }>>
  }
  const item = (Object.values(doc.paths)[0] ?? {}) as Record<string, { responses?: Record<string, unknown> }>
  const op = Object.values(item)[0]
  return JSON.stringify(op?.responses?.["409"] ?? {})
}

const here = dirname(fileURLToPath(import.meta.url))
const localePath = (name: string) =>
  resolve(here, "../../../../../../packages/contracts/src/pos-sale/locales", name)

describe("the code a cancelled sale answers (#1728)", () => {
  it("advance names the condition: the sale is already cancelled", async () => {
    const router = advancePosSaleRoute(deps({ advance: async () => ({ kind: "CANCELLED", sale: { id: SALE } }) }))
    const res = await router.request(`/organizations/${ORG}/pos-sales/${SALE}/advance`, { method: "POST" })
    const body = (await res.json()) as { code?: string }
    expect(res.status).toBe(409)
    expect(body.code).toBe("POS_SALE_ALREADY_CANCELLED")
  })

  it("create declares the same code on its published 409", () => {
    expect(codesOn409(createPosSaleRoute(deps({})))).toContain("POS_SALE_ALREADY_CANCELLED")
  })

  it("cancel keeps POS_SALE_NOT_CANCELLABLE, because there the name is accurate", () => {
    const codes = codesOn409(cancelPosSaleRoute(deps({})))
    expect(codes).toContain("POS_SALE_NOT_CANCELLABLE")
    expect(codes).not.toContain("POS_SALE_ALREADY_CANCELLED")
  })

  it("both locales carry copy for the new code that does not claim the sale cannot be cancelled", () => {
    const en = JSON.parse(readFileSync(localePath("en.json"), "utf-8")) as { errors: Record<string, string> }
    const ar = JSON.parse(readFileSync(localePath("ar.json"), "utf-8")) as { errors: Record<string, string> }

    expect(en.errors.POS_SALE_ALREADY_CANCELLED).toMatch(/was cancelled/)
    expect(en.errors.POS_SALE_ALREADY_CANCELLED).not.toMatch(/cannot be cancelled/)
    expect(ar.errors.POS_SALE_ALREADY_CANCELLED).toBeTruthy()
    expect(ar.errors.POS_SALE_ALREADY_CANCELLED).not.toMatch(/لا يمكن إلغاء/)

    // The old code keeps the sentence that is right for cancel.
    expect(en.errors.POS_SALE_NOT_CANCELLABLE).toMatch(/cannot be cancelled/)
  })
})

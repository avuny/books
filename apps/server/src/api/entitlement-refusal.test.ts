import { resolveRequestLanguageMiddleware } from "@avuny/hono"
import { Hono } from "hono"
import { beforeAll, describe, expect, it } from "vitest"

import {
  entitlementUnavailable,
  organizationAccessSuspended,
  subscriptionAccessRestricted,
} from "./access-gate.js"
import { entitlementRefusalMessage } from "./entitlement-refusal.js"
import { installRequestLanguage } from "./intl/i18next.js"
import ar from "./intl/locales/entitlement/ar.json" with { type: "json" }
import en from "./intl/locales/entitlement/en.json" with { type: "json" }
import { moduleNotEnabled } from "./module-gate.js"

beforeAll(() => installRequestLanguage())

const ORG = "11111111-1111-4111-8111-111111111111"

const app = () => {
  const a = new Hono()
  a.use("/*", resolveRequestLanguageMiddleware)
  a.post("/restricted", (c) => subscriptionAccessRestricted(c, ORG))
  a.post("/suspended", (c) => organizationAccessSuspended(c))
  a.post("/unavailable", (c) => entitlementUnavailable(c))
  a.post("/module", (c) => moduleNotEnabled(c))
  a.post("/feature", (c) =>
    c.json(
      {
        code: "FEATURE_OFF",
        message: entitlementRefusalMessage(
          "FEATURE_OFF",
          "Multiple warehouses are switched off. Switch the feature on in Settings."
        ),
      },
      403
    )
  )
  return a
}

describe("entitlement refusal copy (#1219)", () => {
  it("en/ar bundles carry the same codes", () => {
    expect(Object.keys(ar.errors).sort()).toEqual(
      Object.keys(en.errors).sort()
    )
  })

  it("Arabic request gets Arabic refusal, code and status unchanged", async () => {
    for (const [path, code, status] of [
      // The restricted refusal is 402 since #2140: it carries a fix the caller can buy.
      ["/restricted", "SUBSCRIPTION_ACCESS_RESTRICTED", 402],
      ["/suspended", "ORGANIZATION_ACCESS_SUSPENDED", 403],
      ["/unavailable", "ENTITLEMENT_UNAVAILABLE", 503],
      ["/module", "MODULE_NOT_ENABLED", 403],
      ["/feature", "FEATURE_OFF", 403],
    ] as const) {
      const res = await app().request(path, {
        method: "POST",
        headers: { "accept-language": "ar" },
      })
      expect(res.status).toBe(status)
      const body = (await res.json()) as { code: string; message: string }
      expect(body.code).toBe(code)
      expect(body.message).toBe(
        ar.errors[code as keyof typeof ar.errors]
      )
      expect(body.message).not.toMatch(/[A-Za-z]{4,}/)
    }
  })

  it("English request keeps the server sentence", async () => {
    const res = await app().request("/restricted", { method: "POST" })
    const body = (await res.json()) as { message: string }
    expect(body.message).toBe(en.errors.SUBSCRIPTION_ACCESS_RESTRICTED)
  })
})

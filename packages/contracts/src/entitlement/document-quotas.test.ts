import { describe, expect, it } from "vitest"

import { ATTACHMENT_STARTER_LIMITS } from "../attachment/index.js"
import { DOCUMENT_QUOTA_TYPES, STARTER_LIMITS } from "./document-quotas.js"

const PLANS = ["free", "pro", "max", "legacy"] as const

describe("starter limits (owner: no unlimited, each plan bigger than the one before)", () => {
  it("every document type has a finite value on every plan, strictly rising", () => {
    for (const t of DOCUMENT_QUOTA_TYPES) {
      const v = PLANS.map((p) => t.limits[p])
      for (const n of v) expect(n, t.key).toBeGreaterThanOrEqual(0)
      for (let i = 1; i < v.length; i++)
        expect(v[i]!, `${t.key} ${PLANS[i]}`).toBeGreaterThan(v[i - 1]!)
    }
  })

  it("storage rises from Free to Max to Legacy and is never unlimited", () => {
    const get = (plan: string) =>
      ATTACHMENT_STARTER_LIMITS.find(
        (l) => l.key === "limit.storage_bytes" && l.plan === plan
      )!.value
    const v = PLANS.map(get)
    for (let i = 0; i < v.length; i++) expect(v[i]!).toBeGreaterThan(0)
    for (let i = 1; i < v.length; i++) expect(v[i]!).toBeGreaterThan(v[i - 1]!)
  })

  it("no starter limit anywhere is unlimited", () => {
    for (const l of [...STARTER_LIMITS, ...ATTACHMENT_STARTER_LIMITS])
      expect(l.value, l.key).toBeGreaterThanOrEqual(0)
  })
})

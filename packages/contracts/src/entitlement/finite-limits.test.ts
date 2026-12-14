import { describe, expect, it } from "vitest"

import {
  ATTACHMENT_STARTER_LIMITS,
  ATTACHMENT_MAX_BYTES_KEY,
  ATTACHMENT_STORAGE_KEY,
} from "../attachment/index.js"
import { ENTITLEMENT_LIMIT_CATALOG } from "./catalog.js"
import { DOCUMENT_QUOTA_TYPES } from "./document-quotas.js"
import { isFiniteOnlyLimit } from "./finite-limits.js"
import { PlanEntitlementSchema } from "./schemas.js"

describe("finite-only limits", () => {
  it("covers storage, file size and every document quota", () => {
    expect(isFiniteOnlyLimit(ATTACHMENT_STORAGE_KEY)).toBe(true)
    expect(isFiniteOnlyLimit(ATTACHMENT_MAX_BYTES_KEY)).toBe(true)
    for (const t of DOCUMENT_QUOTA_TYPES)
      expect(isFiniteOnlyLimit(t.key)).toBe(true)
    expect(isFiniteOnlyLimit("limit.users")).toBe(false)
  })

  it("never defaults a finite-only limit to unlimited", () => {
    for (const l of ENTITLEMENT_LIMIT_CATALOG)
      if (isFiniteOnlyLimit(l.key))
        expect(l.defaultValue).toBeGreaterThanOrEqual(0)
  })

  it("refuses -1 for a finite-only limit but not for others", () => {
    const row = (key: string, value: number) =>
      PlanEntitlementSchema.safeParse({
        id: crypto.randomUUID(),
        planId: crypto.randomUUID(),
        key,
        value,
      }).success
    expect(row(ATTACHMENT_STORAGE_KEY, -1)).toBe(false)
    expect(row(ATTACHMENT_STORAGE_KEY, 5)).toBe(true)
    expect(row("limit.users", -1)).toBe(true)
  })

  it("starts attachment limits finite and rising Free < Pro < Max", () => {
    const v = (key: string, plan: string) =>
      ATTACHMENT_STARTER_LIMITS.find((r) => r.key === key && r.plan === plan)!
        .value
    const MB = 1024 * 1024
    expect(v(ATTACHMENT_MAX_BYTES_KEY, "free")).toBe(10 * MB)
    expect(v(ATTACHMENT_MAX_BYTES_KEY, "pro")).toBe(25 * MB)
    expect(v(ATTACHMENT_MAX_BYTES_KEY, "max")).toBe(50 * MB)
    for (const key of [ATTACHMENT_MAX_BYTES_KEY, ATTACHMENT_STORAGE_KEY]) {
      expect(v(key, "free")).toBeLessThan(v(key, "pro"))
      expect(v(key, "pro")).toBeLessThan(v(key, "max"))
    }
  })
})

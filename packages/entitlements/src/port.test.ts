import type { EntitlementSnapshot } from "@avuny/contracts/entitlement"
import { describe, expect, it } from "vitest"

import {
  checkLimit,
  isFeatureEffective,
  isModuleEffective,
  limitFromSnapshot,
} from "./port.js"

const snap = {
  orgId: "o",
  version: 1,
  accessState: "full",
  modules: {
    core: { state: "enabled", entitled: true, switchedOn: true },
    crm: { state: "off", entitled: true, switchedOn: false },
    inventory: { state: "locked", entitled: false, switchedOn: false },
  },
  features: { "feature.a": true, "feature.b": false, "feature.mode": "fifo" },
  limits: { "limit.users": 2, "limit.items": -1 },
  computedAt: "2026-01-01T00:00:00.000Z",
} as unknown as EntitlementSnapshot

describe("entitlement port (pure)", () => {
  it("answers modules with a reason", () => {
    expect(isModuleEffective(snap, "core" as never)).toEqual({
      effective: true,
    })
    expect(isModuleEffective(snap, "crm" as never)).toEqual({
      effective: false,
      reason: "off",
    })
    expect(isModuleEffective(snap, "inventory" as never)).toEqual({
      effective: false,
      reason: "locked",
    })
    expect(isModuleEffective(snap, "nope" as never)).toEqual({
      effective: false,
      reason: "unknown_key",
    })
  })
  it("answers features", () => {
    expect(isFeatureEffective(snap, "feature.a").effective).toBe(true)
    expect(isFeatureEffective(snap, "feature.mode").effective).toBe(true)
    expect(isFeatureEffective(snap, "feature.b")).toEqual({
      effective: false,
      reason: "off",
    })
    expect(isFeatureEffective(snap, "feature.zzz")).toEqual({
      effective: false,
      reason: "locked",
    })
  })
  it("never reads storage or document quotas as unlimited", () => {
    const s2 = { ...snap, limits: { "limit.storage_bytes": -1 } }
    expect(checkLimit(s2, "limit.storage_bytes", 0)).toMatchObject({
      allowed: false,
    })
    expect(checkLimit(s2, "limit.sales_invoices_per_month", 0)).toMatchObject({
      allowed: false,
    })
  })

  it("checks limits, -1 and missing are unlimited", () => {
    expect(limitFromSnapshot(snap, "limit.items")).toBeNull()
    expect(limitFromSnapshot(snap, "limit.none")).toBeNull()
    expect(checkLimit(snap, "limit.users", 1)).toEqual({
      allowed: true,
      limit: 2,
    })
    expect(checkLimit(snap, "limit.users", 2)).toEqual({
      allowed: false,
      limit: 2,
      current: 2,
    })
    expect(checkLimit(snap, "limit.items", 9999).allowed).toBe(true)
  })
})

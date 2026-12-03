import { describe, expect, it, vi } from "vitest"
import { createInventoryCostingApi } from "./inventory-costing.api.js"

const make = (allowed: boolean, convertResult: unknown) => {
  const conversion = {
    convertToWeightedAverage: vi.fn(async () => convertResult),
    readinessReport: vi.fn(async () => ({ notReady: [], flaggedLayers: 0 })),
  }
  const record = vi.fn(async () => undefined)
  const check = vi.fn(async () => allowed)
  const api = createInventoryCostingApi({
    conversion: conversion as never,
    permissions: { check },
    activityLog: { record },
  })
  return { api, conversion, record, check }
}

describe("inventory-costing api", () => {
  it("refuses without convert permission and does not touch the conversion", async () => {
    const t = make(false, {})
    const r = await t.api.convert("u", "o", "i")
    expect(r.success).toBe(false)
    expect(t.check).toHaveBeenCalledWith({ userId: "u" }, "convert:inventory-costing", { resourceId: "i", orgId: "o" })
    expect(t.conversion.convertToWeightedAverage).not.toHaveBeenCalled()
  })

  it("logs activity on an actual conversion", async () => {
    const t = make(true, { ok: true, converted: true, method: "weighted_average", qty: "5", valueMinor: "500", poolId: "p" })
    const r = await t.api.convert("u", "o", "i")
    expect(r.success).toBe(true)
    expect(t.record).toHaveBeenCalledOnce()
  })

  it("does not log when already converted (idempotent)", async () => {
    const t = make(true, { ok: true, converted: false, method: "weighted_average", qty: "5", valueMinor: "500", poolId: "p" })
    await t.api.convert("u", "o", "i")
    expect(t.record).not.toHaveBeenCalled()
  })

  it("returns a drift refusal as data and does not log", async () => {
    const refusal = { ok: false, error: "COSTING_DRIFT", msg: "drift", drift: [] }
    const t = make(true, refusal)
    const r = await t.api.convert("u", "o", "i")
    expect(r.success && r.data).toEqual(refusal)
    expect(t.record).not.toHaveBeenCalled()
  })

  it("readiness needs read permission", async () => {
    const t = make(false, {})
    expect((await t.api.readiness("u", "o")).success).toBe(false)
    expect(t.conversion.readinessReport).not.toHaveBeenCalled()
  })
})

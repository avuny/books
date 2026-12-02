import { beforeAll, describe, expect, it } from "vitest"

import { consumeUsage, readUsage, releaseUsage } from "@avuny/entitlements"

import { db } from "./db.js"
import {
  createTestApp,
  createUserWithOrganization,
} from "./test-support/index.js"

const KEY = "limit.sales_invoices_per_month"

describe("usage counters (real database)", () => {
  let orgId: string

  beforeAll(async () => {
    const t = await createTestApp()
    const { org } = await createUserWithOrganization(t.app)
    orgId = org.id
  })

  it("adds up to the limit and refuses the next one", async () => {
    const input = { orgId, key: KEY, period: "2026-12", limit: 2 }
    expect(await consumeUsage(db, { ...input, amount: 1 })).toEqual({
      ok: true,
      used: 1,
    })
    expect(await consumeUsage(db, { ...input, amount: 1 })).toEqual({
      ok: true,
      used: 2,
    })
    expect(await consumeUsage(db, { ...input, amount: 1 })).toEqual({
      ok: false,
      limit: 2,
      used: 2,
    })
    expect(await readUsage(db, orgId, KEY, "2026-12")).toBe(2)
  })

  it("keeps each period separate", async () => {
    const r = await consumeUsage(db, {
      orgId,
      key: KEY,
      period: "2027-01",
      amount: 1,
      limit: 2,
    })
    expect(r).toEqual({ ok: true, used: 1 })
  })

  it("never passes the limit under parallel requests", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        consumeUsage(db, {
          orgId,
          key: "limit.storage_bytes",
          amount: 1,
          limit: 3,
        })
      )
    )
    expect(results.filter((r) => r.ok)).toHaveLength(3)
    expect(await readUsage(db, orgId, "limit.storage_bytes")).toBe(3)
  })

  it("refuses an amount above the limit even on the first use", async () => {
    const r = await consumeUsage(db, {
      orgId,
      key: "limit.storage_bytes",
      period: "big",
      amount: 10,
      limit: 5,
    })
    expect(r.ok).toBe(false)
    expect(await readUsage(db, orgId, "limit.storage_bytes", "big")).toBe(0)
  })

  it("treats a null limit as unlimited and gives usage back without going below zero", async () => {
    const key = "limit.sales_invoices_per_month"
    await consumeUsage(db, {
      orgId,
      key,
      period: "free",
      amount: 5,
      limit: null,
    })
    await releaseUsage(db, { orgId, key, period: "free", amount: 3 })
    expect(await readUsage(db, orgId, key, "free")).toBe(2)
    await releaseUsage(db, { orgId, key, period: "free", amount: 99 })
    expect(await readUsage(db, orgId, key, "free")).toBe(0)
  })
})

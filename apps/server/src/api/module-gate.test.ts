import { MODULES, PRODUCT_MODULES } from "@avuny/contracts/modules"
import type { EntitlementPort } from "@avuny/entitlements"
import { readFileSync } from "node:fs"
import { Hono } from "hono"
import { describe, expect, it } from "vitest"

import { MODULE_ROUTE_GROUPS, createModuleGate } from "./module-gate.js"

const ORG = "11111111-1111-4111-8111-111111111111"

const portFor = (on: string[]): EntitlementPort =>
  ({
    isModuleEffective: async (_org: string, key: string) =>
      on.includes(key)
        ? { effective: true }
        : { effective: false, reason: "locked" },
  }) as unknown as EntitlementPort

const appWith = (modules: string[], on: string[]) => {
  const app = new Hono()
  app.use("/x/*", createModuleGate(modules as never, portFor(on)))
  app.get("/x/organizations/:id/things", (c) => c.json({ ok: true }))
  app.get("/x/other", (c) => c.json({ ok: true }))
  return app
}

describe("module gate", () => {
  it("passes when the module is effective", async () => {
    const res = await appWith(["sales"], ["sales"]).request(
      `/x/organizations/${ORG}/things`
    )
    expect(res.status).toBe(200)
  })
  it("refuses with MODULE_NOT_ENABLED when it is not", async () => {
    const res = await appWith(["sales"], ["inventory"]).request(
      `/x/organizations/${ORG}/things`
    )
    expect(res.status).toBe(403)
    expect(((await res.json()) as { code: string }).code).toBe(
      "MODULE_NOT_ENABLED"
    )
  })
  it("passes when any listed module is effective", async () => {
    const res = await appWith(["sales", "purchasing"], ["purchasing"]).request(
      `/x/organizations/${ORG}/things`
    )
    expect(res.status).toBe(200)
  })
  it("leaves routes without an organization id alone", async () => {
    const res = await appWith(["sales"], []).request("/x/other")
    expect(res.status).toBe(200)
  })
  it("only names real, switchable-or-core product modules", () => {
    for (const mods of Object.values(MODULE_ROUTE_GROUPS))
      for (const m of mods) expect(PRODUCT_MODULES).toHaveProperty(m)
  })
  it("matches the contracts registry for each group", () => {
    for (const [prefix, mods] of Object.entries(MODULE_ROUTE_GROUPS)) {
      const key = prefix.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase())
      const product = (MODULES as Record<string, { product: string }>)[key]
        ?.product
      if (product) expect(mods).toContain(product)
    }
  })

  it("gates every mounted route group unless it is listed as ungated", () => {
    // Groups that are always on (auth, billing, organization, sidebar and so on), CRM groups with
    // their own service-level gate, and groups whose module mapping is still open with their owner.
    const UNGATED = new Set([
      "activity",
      "admin",
      "attachment",
      "auth",
      "billing",
      "campaign",
      "dashboard",
      "dataExchange",
      "employee",
      "geo",
      "lead",
      "opportunity",
      "organizationFeature",
      "organizations",
      "otp",
      "paymentAccount",
      "roles",
      "sidebar",
      "sync",
      "users",
    ])
    const src = readFileSync(new URL("./routes.ts", import.meta.url), "utf8")
    const mounted = [...src.matchAll(/app\.route\("\/(\w+)"/g)].map(
      (m) => m[1] ?? ""
    )
    const missing = mounted.filter(
      (p) => !(p in MODULE_ROUTE_GROUPS) && !UNGATED.has(p)
    )
    expect(missing).toEqual([])
  })
  it("gates the assembly, costing and POS sale groups", () => {
    expect(MODULE_ROUTE_GROUPS.assemblyOrder).toEqual(["inventory"])
    expect(MODULE_ROUTE_GROUPS.inventoryCosting).toEqual(["inventory_costing"])
    expect(MODULE_ROUTE_GROUPS.posSale).toEqual(["sales"])
  })
})

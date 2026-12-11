import { MODULES, PRODUCT_MODULES } from "@avuny/contracts/modules"
import type { EntitlementPort } from "@avuny/entitlements"
import { readFileSync } from "node:fs"
import { Hono } from "hono"
import { describe, expect, it } from "vitest"

import {
  MODULE_ROUTE_GROUPS,
  SHARED_ROUTE_GROUPS,
  createModuleGate,
  isModuleEnabled,
} from "./module-gate.js"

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
    // their own service-level gate, and sync (offline checkpoint and promotion path, open on purpose).
    const UNGATED = new Set([
      "activity",
      "admin",
      "auth",
      "billing",
      "businessApplications",
      "dashboard",
      "geo",
      "lead",
      "opportunity",
      "organizationFeature",
      "organizationModule",
      "organizations",
      // Branches are a `core` resource (OD-7 on #658): every organization has them, there is no
      // module to gate them on, and a one-branch organization never turns anything on.
      "operationalBranch",
      "otp",
      "roles",
      "sidebar",
      "sync",
      "users",
      // Mounted on `dev` without an entry here: `workspace` was registered by the routes generator
      // before this list was updated, so a regenerated `routes.ts` surfaces it. Its routes are not
      // module-gated.
      "workspace",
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

describe("shared route groups (issue #689)", () => {
  it("documents every group that lists more than one suite, and only those", () => {
    const multi = Object.entries(MODULE_ROUTE_GROUPS)
      .filter(([, modules]) => modules.length > 1)
      .map(([group]) => group)
      .sort()
    expect(Object.keys(SHARED_ROUTE_GROUPS).sort()).toEqual(multi)
    for (const reason of Object.values(SHARED_ROUTE_GROUPS))
      expect(reason.length).toBeGreaterThan(40)
  })

  it("names the suites each shared group accepts", () => {
    for (const [group, modules] of Object.entries(MODULE_ROUTE_GROUPS)) {
      if (modules.length < 2) continue
      const reason = SHARED_ROUTE_GROUPS[group]!
      expect(reason, group).toMatch(/sales|purchasing|inventory|accounting/)
    }
  })

  it("lets a sales-only organization read payment terms", async () => {
    // A sales order and an invoice carry a payment term, so the gate cannot be purchasing-only.
    const salesOnly = appWith(MODULE_ROUTE_GROUPS.paymentTerm as never, [
      "inventory",
      "sales",
    ])
    const res = await salesOnly.request(`/x/organizations/${ORG}/things`)
    expect(res.status).toBe(200)
    const purchasingOnly = appWith(MODULE_ROUTE_GROUPS.paymentTerm as never, [
      "inventory",
      "purchasing",
    ])
    expect(
      (await purchasingOnly.request(`/x/organizations/${ORG}/things`)).status
    ).toBe(200)
    const neither = appWith(MODULE_ROUTE_GROUPS.paymentTerm as never, [
      "inventory",
    ])
    const refused = await neither.request(`/x/organizations/${ORG}/things`)
    expect(refused.status).toBe(403)
    expect(((await refused.json()) as { code: string }).code).toBe(
      "MODULE_NOT_ENABLED"
    )
  })

  it("isModuleEnabled reports the suite for a service that has to check it itself", async () => {
    expect(
      await isModuleEnabled(ORG, "inventory", portFor(["inventory"]))
    ).toBe(true)
    expect(await isModuleEnabled(ORG, "inventory", portFor(["sales"]))).toBe(
      false
    )
  })

  it("isModuleEnabled lets the request through when the entitlement read fails", async () => {
    const broken = {
      isModuleEffective: async () => {
        throw new Error("no such organization")
      },
    } as unknown as EntitlementPort
    expect(await isModuleEnabled(ORG, "inventory", broken)).toBe(true)
  })
})

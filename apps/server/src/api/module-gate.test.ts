import { MODULES, PRODUCT_MODULES } from "@avuny/contracts/modules"
import type { EntitlementPort } from "@avuny/entitlements"
import { readFileSync } from "node:fs"
import { Hono } from "hono"
import { describe, expect, it } from "vitest"

import {
  MODULE_GATE_EXEMPTIONS,
  MODULE_ROUTE_GROUPS,
  SHARED_ROUTE_GROUPS,
  createModuleGate,
  hasVerifiableAccessToken,
  isJournalReadExempt,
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
  app.use(
    "/x/*",
    createModuleGate(modules as never, portFor(on), undefined, () => true)
  )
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
    // Groups that are always on (auth, billing, organization, sidebar and so on), groups with
    // their own service-level gate (dashboard, CRM lead/opportunity/activity, self-service),
    // and sync (offline checkpoint and promotion path, open on purpose).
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
      // Core membership surface, always on like organizations/users/roles:
      // invitations and member administration carry their own auth +
      // permission checks and belong to no switchable product module.
      "organization-invitations",
      "organization-users",
      "organizationFeature",
      "organizationModule",
      // The workspace routes mount here too; there is no /workspace prefix.
      "organizations",
      // Branches are a `core` resource (OD-7 on #658): every organization has them, there is no
      // module to gate them on, and a one-branch organization never turns anything on.
      "operationalBranch",
      "otp",
      "roles",
      // HR self-service self-gates in its service (dashboard-pattern
      // snapshot gate on writes; reads deliberately ungated, H11), so the
      // prefix carries no middleware gate.
      "self-service",
      "sidebar",
      "sync",
      "users",
    ])
    const src = readFileSync(new URL("./routes.ts", import.meta.url), "utf8")
    // Hyphenated prefixes are mounts too: a \w+ capture silently skipped
    // organization-invitations, organization-users and self-service
    // (#2018), leaving them classified by nobody.
    const mounted = [...src.matchAll(/app\.route\("\/([\w-]+)"/g)].map(
      (m) => m[1] ?? ""
    )
    expect(mounted).toEqual(
      expect.arrayContaining([
        "organization-invitations",
        "organization-users",
        "self-service",
      ])
    )
    const missing = mounted.filter(
      (p) => !(p in MODULE_ROUTE_GROUPS) && !UNGATED.has(p)
    )
    expect(missing).toEqual([])
    // No stale classifications either: every ungated entry names a prefix
    // that is actually mounted (the old "workspace" entry named none).
    expect([...UNGATED].filter((p) => !mounted.includes(p))).toEqual([])
  })
  it("gates the assembly, costing and POS sale groups", () => {
    expect(MODULE_ROUTE_GROUPS.assemblyOrder).toEqual(["inventory"])
    expect(MODULE_ROUTE_GROUPS.inventoryCosting).toEqual(["inventory_costing"])
    expect(MODULE_ROUTE_GROUPS.posSale).toEqual(["sales"])
  })
})

describe("journal read exemption (#1151)", () => {
  const ENTRY = "22222222-2222-4222-8222-222222222222"
  const base = `/accounting/organizations/${ORG}/journal-entries`
  const accountingApp = () => {
    const app = new Hono()
    app.use(
      "/accounting/*",
      createModuleGate(["accounting"], portFor([]), isJournalReadExempt, () => true)
    )
    app.get("/accounting/organizations/:id/journal-entries", (c) =>
      c.json({ ok: true })
    )
    app.get("/accounting/organizations/:id/journal-entries/:entryId", (c) =>
      c.json({ ok: true })
    )
    app.post("/accounting/organizations/:id/journal-entries", (c) =>
      c.json({ ok: true })
    )
    app.patch("/accounting/organizations/:id/journal-entries/:entryId", (c) =>
      c.json({ ok: true })
    )
    app.delete("/accounting/organizations/:id/journal-entries/:entryId", (c) =>
      c.json({ ok: true })
    )
    app.post(
      "/accounting/organizations/:id/journal-entries/:entryId/post",
      (c) => c.json({ ok: true })
    )
    app.post(
      "/accounting/organizations/:id/journal-entries/:entryId/reverse",
      (c) => c.json({ ok: true })
    )
    app.get("/accounting/organizations/:id/accounts", (c) =>
      c.json({ ok: true })
    )
    app.get("/accounting/organizations/:id/reports/trial-balance", (c) =>
      c.json({ ok: true })
    )
    return app
  }

  it("lets both journal reads through with accounting off", async () => {
    expect((await accountingApp().request(base)).status).toBe(200)
    expect((await accountingApp().request(`${base}/${ENTRY}`)).status).toBe(200)
  })

  it("keeps every mutating journal route gated with accounting off", async () => {
    for (const [method, path] of [
      ["POST", base],
      ["PATCH", `${base}/${ENTRY}`],
      ["DELETE", `${base}/${ENTRY}`],
      ["POST", `${base}/${ENTRY}/post`],
      ["POST", `${base}/${ENTRY}/reverse`],
    ] as const) {
      const res = await accountingApp().request(path, { method })
      expect(res.status, `${method} ${path}`).toBe(403)
      expect(((await res.json()) as { code: string }).code).toBe(
        "MODULE_NOT_ENABLED"
      )
    }
  })

  it("keeps other accounting reads gated with accounting off", async () => {
    for (const path of [
      `/accounting/organizations/${ORG}/accounts`,
      `/accounting/organizations/${ORG}/reports/trial-balance`,
    ]) {
      const res = await accountingApp().request(path)
      expect(res.status, path).toBe(403)
      expect(((await res.json()) as { code: string }).code).toBe(
        "MODULE_NOT_ENABLED"
      )
    }
  })

  it("matches GET on the two journal paths only", () => {
    expect(isJournalReadExempt("GET", base)).toBe(true)
    expect(isJournalReadExempt("GET", `${base}/${ENTRY}`)).toBe(true)
    expect(isJournalReadExempt("POST", base)).toBe(false)
    expect(isJournalReadExempt("PATCH", `${base}/${ENTRY}`)).toBe(false)
    expect(isJournalReadExempt("DELETE", `${base}/${ENTRY}`)).toBe(false)
    expect(isJournalReadExempt("GET", `${base}/${ENTRY}/post`)).toBe(false)
    expect(isJournalReadExempt("GET", `${base}/not-a-uuid`)).toBe(false)
    expect(
      isJournalReadExempt("GET", `/accounting/organizations/${ORG}/accounts`)
    ).toBe(false)
    expect(MODULE_GATE_EXEMPTIONS.accounting).toBe(isJournalReadExempt)
    expect(Object.keys(MODULE_GATE_EXEMPTIONS)).toEqual(["accounting"])
    // The real app mounts under the /api base path, and c.req.path carries it.
    expect(isJournalReadExempt("GET", `/api${base}`)).toBe(true)
    expect(isJournalReadExempt("GET", `/api${base}/${ENTRY}`)).toBe(true)
    expect(isJournalReadExempt("DELETE", `/api${base}/${ENTRY}`)).toBe(false)
    expect(isJournalReadExempt("GET", `/api${base}/${ENTRY}/reverse`)).toBe(
      false
    )
    expect(
      isJournalReadExempt(
        "GET",
        `/xaccounting/organizations/${ORG}/journal-entries`
      )
    ).toBe(false)
  })

  it("lets journal reads through under the /api base path, like the real app", async () => {
    const app = new Hono().basePath("/api")
    app.use(
      "/accounting/*",
      createModuleGate(["accounting"], portFor([]), isJournalReadExempt, () => true)
    )
    app.get("/accounting/organizations/:id/journal-entries", (c) =>
      c.json({ ok: true })
    )
    app.delete("/accounting/organizations/:id/journal-entries/:entryId", (c) =>
      c.json({ ok: true })
    )
    expect((await app.request(`/api${base}`)).status).toBe(200)
    expect(
      (await app.request(`/api${base}/${ENTRY}`, { method: "DELETE" })).status
    ).toBe(403)
  })

  it("without the exemption the journal reads stay gated (exemption is opt-in)", async () => {
    const app = new Hono()
    app.use(
      "/accounting/*",
      createModuleGate(["accounting"], portFor([]), undefined, () => true)
    )
    app.get("/accounting/organizations/:id/journal-entries", (c) =>
      c.json({ ok: true })
    )
    expect((await app.request(base)).status).toBe(403)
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

describe("anonymous requests (#2004)", () => {
  const countingPort = () => {
    let calls = 0
    const port = {
      isModuleEffective: async () => {
        calls += 1
        return { effective: false, reason: "locked" }
      },
    } as unknown as EntitlementPort
    return { port, calls: () => calls }
  }

  it("does not pay an entitlement read without a verifiable token", async () => {
    const { port, calls } = countingPort()
    const app = new Hono()
    app.use("/x/*", createModuleGate(["sales"] as never, port))
    app.get("/x/organizations/:id/things", (c) =>
      c.json({ code: "UNAUTHENTICATED" }, 401)
    )
    // No Authorization header, and a malformed one: the route's own auth answers
    // 401 and the gate never touches the entitlement port.
    const headerSets: Record<string, string>[] = [{}, { authorization: "Bearer not-a-token" }]
    for (const headers of headerSets) {
      const res = await app.request(`/x/organizations/${ORG}/things`, {
        headers,
      })
      expect(res.status).toBe(401)
    }
    expect(calls()).toBe(0)
  })

  it("still gates a request whose token verifies", async () => {
    const { port, calls } = countingPort()
    const app = new Hono()
    app.use(
      "/x/*",
      createModuleGate(["sales"] as never, port, undefined, () => true)
    )
    app.get("/x/organizations/:id/things", (c) => c.json({ ok: true }))
    const res = await app.request(`/x/organizations/${ORG}/things`)
    expect(res.status).toBe(403)
    expect(calls()).toBe(1)
  })

  it("hasVerifiableAccessToken mirrors requireAuth's free checks", () => {
    const withHeader = (authorization?: string) => ({
      req: { header: () => authorization },
    })
    expect(hasVerifiableAccessToken(withHeader(undefined))).toBe(false)
    expect(hasVerifiableAccessToken(withHeader("Basic abc"))).toBe(false)
    expect(hasVerifiableAccessToken(withHeader("Bearer "))).toBe(false)
    expect(hasVerifiableAccessToken(withHeader("Bearer not-a-token"))).toBe(
      false
    )
  })
})

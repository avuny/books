import { describe, expect, it } from "vitest"
import type { AppModeDef, GlobalDestinationDef } from "@avuny/contracts"
import {
  createNavigationService,
  type NavigationEntitlementSource,
  type NavigationPermissionGate,
} from "./navigation.service.js"

/** Unit tests for the orchestration: snapshot mapping, gate wiring, version passthrough. */

const L = (en: string) => ({ en, ar: `ar:${en}` })

const modes: AppModeDef[] = [
  {
    id: "inventory",
    label: L("Inventory"),
    description: L("Inventory"),
    icon: "package",
    order: 10,
    status: "ga",
    layout: "standard",
    ready: { web: true, mobile: false },
    home: "inventory.items",
    sections: [{ id: "main", label: L("Main") }],
    destinations: [
      {
        id: "inventory.items",
        section: "main",
        module: "item",
        route: "/items",
        label: L("Items"),
        icon: "package",
        permissionKeys: ["read:item"],
        ready: { web: true, mobile: false },
      },
    ],
    mobilePrimaryDestinationIds: ["inventory.items"],
    viewerDefaultAccess: true,
  },
]

const globals: GlobalDestinationDef[] = [
  {
    id: "global.tax",
    module: "tax_code",
    route: "/tax",
    label: L("Tax"),
    icon: "percent",
    permissionKeys: ["list:tax-code"],
    ready: { web: true, mobile: false },
  },
]

const gate = (granted: Record<string, boolean>): NavigationPermissionGate => ({
  check: async (_s, key, resourceId) =>
    granted[`${key}#${resourceId ?? ""}`] ?? false,
})

const source = (
  modules: Record<string, "enabled" | "off">,
  version = 3
): NavigationEntitlementSource => ({
  snapshot: async () => ({
    version,
    modules: Object.fromEntries(
      Object.entries(modules).map(([k, state]) => [k, { state }])
    ) as never,
  }),
})

const input = {
  userId: "u1",
  orgId: "11111111-1111-4111-8111-111111111111",
  lang: "en" as const,
  platform: "web" as const,
}

describe("navigation service", () => {
  it("resolves modes from snapshot states and gate decisions", async () => {
    const svc = createNavigationService({
      gate: gate({ "access:mode#inventory": true, "read:item#": true }),
      source: source({ inventory: "enabled" }),
      modes,
      globals,
    })
    const r = await svc.getForUser(input)
    if (!r.success) throw new Error("cannot fail")
    expect(r.data.modes.map((m) => m.id)).toEqual(["inventory"])
    expect(r.data.version).toBe(3)
    expect(r.data.orgId).toBe(input.orgId)
    expect(r.data.platform).toBe("web")
  })

  it("hides the mode when the suite is off in the snapshot", async () => {
    const svc = createNavigationService({
      gate: gate({ "access:mode#inventory": true, "read:item#": true }),
      source: source({ inventory: "off" }),
      modes,
      globals,
    })
    const r = await svc.getForUser(input)
    if (!r.success) throw new Error("cannot fail")
    expect(r.data.modes).toEqual([])
  })

  it("grants nothing when the gate denies everything", async () => {
    const svc = createNavigationService({
      gate: gate({}),
      source: source({ inventory: "enabled" }),
      modes,
      globals,
    })
    const r = await svc.getForUser(input)
    if (!r.success) throw new Error("cannot fail")
    expect(r.data.modes).toEqual([])
    expect(r.data.globals).toEqual([])
  })

  it("resolves globals separately with their own product entitlement", async () => {
    const svc = createNavigationService({
      gate: gate({ "list:tax-code#": true }),
      source: source({ tax: "enabled" }),
      modes,
      globals,
    })
    const r = await svc.getForUser(input)
    if (!r.success) throw new Error("cannot fail")
    expect(r.data.globals.map((g) => g.id)).toEqual(["global.tax"])
    const svc2 = createNavigationService({
      gate: gate({ "list:tax-code#": true }),
      source: source({ tax: "off" }),
      modes,
      globals,
    })
    const r2 = await svc2.getForUser(input)
    if (!r2.success) throw new Error("cannot fail")
    expect(r2.data.globals).toEqual([])
  })
})

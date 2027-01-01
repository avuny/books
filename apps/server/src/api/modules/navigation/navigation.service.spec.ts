import { describe, expect, it } from "vitest"
import type {
  AppModeDef,
  GlobalDestinationDef,
  OrganizationModeCatalogEntry,
} from "@avuny/contracts"
import {
  createNavigationService,
  modesForOrganization,
  type NavigationEntitlementSource,
  type NavigationPermissionGate,
  type OrganizationModeCatalogSource,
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

  it("retries a permission check once when its connection drops (#1389)", async () => {
    let calls = 0
    const droppingGate: NavigationPermissionGate = {
      check: async (_s, key, resourceId) => {
        calls += 1
        if (calls === 1)
          throw Object.assign(new Error("server shutting down"), {
            code: "08P01",
          })
        return gate({
          "access:mode#inventory": true,
          "read:item#": true,
        }).check(_s, key, resourceId)
      },
    }
    const svc = createNavigationService({
      gate: droppingGate,
      source: source({ inventory: "enabled" }),
      modes,
      globals,
    })
    const r = await svc.getForUser(input)
    if (!r.success) throw new Error("cannot fail")
    expect(r.data.modes.map((m) => m.id)).toEqual(["inventory"])
    // Three needed checks, plus exactly one retry of the dropped one.
    expect(calls).toBe(4)
  })

  it("does not retry a genuine query error from the gate (#1389)", async () => {
    let calls = 0
    const failingGate: NavigationPermissionGate = {
      check: async () => {
        calls += 1
        throw Object.assign(new Error('relation "roles" does not exist'), {
          code: "42P01",
        })
      },
    }
    const svc = createNavigationService({
      gate: failingGate,
      source: source({ inventory: "enabled" }),
      modes,
      globals,
    })
    await expect(svc.getForUser(input)).rejects.toThrow(
      'relation "roles" does not exist'
    )
    // Every needed check ran once; none was repeated.
    expect(calls).toBe(3)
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

/** One catalog entry, as the shared resolver returns it. */
const catalogEntry = (
  modeId: string,
  order: number,
  extra: Partial<OrganizationModeCatalogEntry> = {}
): OrganizationModeCatalogEntry => ({
  applicationKey: "books",
  versionId: "version-1",
  versionNumber: 1,
  isPrimary: true,
  applicationOrder: 1,
  modeId,
  labelEn: modeId,
  labelAr: `ar:${modeId}`,
  isDefault: order === 1,
  order,
  ...extra,
})

const catalogSource = (
  entries: OrganizationModeCatalogEntry[],
  retiredModeIds: string[] = []
): OrganizationModeCatalogSource => ({
  catalog: async () => ({ entries, retiredModeIds }),
})

describe("organization mode catalog (#1192)", () => {
  const secondMode: AppModeDef = { ...modes[0]!, id: "sales", order: 20 }

  it("offers only the catalog's modes, in catalog order, not the registry's", () => {
    const resolved = modesForOrganization(
      [catalogEntry("sales", 1), catalogEntry("inventory", 2)],
      [modes[0]!, secondMode]
    )
    expect(resolved.map((mode) => mode.id)).toEqual(["sales", "inventory"])
  })

  it("keeps the registry list when the organization has no assignment", () => {
    expect(modesForOrganization([], [modes[0]!, secondMode])).toEqual([
      modes[0],
      secondMode,
    ])
  })

  it("drops a catalog mode this build has no destinations for", () => {
    expect(
      modesForOrganization([catalogEntry("ghost", 1)], [modes[0]!])
    ).toEqual([])
  })

  it("serves navigation from the catalog, not from APP_MODES", async () => {
    const svc = createNavigationService({
      gate: gate({ "access:mode#inventory": true, "read:item#": true }),
      source: source({ inventory: "enabled" }),
      modes: [modes[0]!, secondMode],
      globals,
      catalog: catalogSource([catalogEntry("inventory", 1)]),
    })
    const r = await svc.getForUser(input)
    if (!r.success) throw new Error("cannot fail")
    // "sales" is in the registry passed in, and is not in this organization's catalog.
    expect(r.data.modes.map((m) => m.id)).toEqual(["inventory"])
  })

  it("keeps serving the registry list when the catalog is empty", async () => {
    const svc = createNavigationService({
      gate: gate({ "access:mode#inventory": true, "read:item#": true }),
      source: source({ inventory: "enabled" }),
      modes: [modes[0]!],
      globals,
      catalog: catalogSource([]),
    })
    const r = await svc.getForUser(input)
    if (!r.success) throw new Error("cannot fail")
    expect(r.data.modes.map((m) => m.id)).toEqual(["inventory"])
  })
})

import { describe, expect, it } from "vitest"
import { Hono } from "hono"
import {
  resolveModeWorkspace,
  type AppModuleCatalogEntry,
  type PermissionKey,
} from "@avuny/contracts"
import type { EntitlementPort } from "@avuny/entitlements"
import { createModuleGate } from "../../module-gate.js"
import {
  assembleAssignedApplications,
  type AssembleWorkspaceInput,
} from "./workspace.assemble.js"

/**
 * #623 slice 3, criterion 3 — server half: application composition
 * never grants module entitlement or business permissions.
 *
 * One composed fixture (an assigned application whose inventory
 * mode composes `inventory.items`, catalog-ready on mobile) is run
 * through the whole chain a mobile request travels: assembly
 * (entitlement from the snapshot only), workspace resolution
 * (permission + mode-access filtering, requested mode is a request
 * only), and the module gate on the destination's own endpoint
 * (presentation parameters change nothing). The mobile half —
 * selection/cache/preference are presentation only — is pinned in
 * apps/mobile workspace-module `non-grant.test.ts`.
 */

const ORG = "11111111-1111-4111-8111-111111111111"

const catalogEntry: AppModuleCatalogEntry = {
  key: "inventory.items",
  label: { en: "Items", ar: "Items" },
  description: { en: "", ar: "" },
  icon: "box",
  route: "/inventory/items",
  modules: ["item"],
  permissionKeys: ["read:item" as PermissionKey],
  ready: { web: true, mobile: true },
  status: "released",
}

const composedInput = (
  overrides: Partial<AssembleWorkspaceInput> = {}
): AssembleWorkspaceInput => ({
  assignments: [
    {
      applicationKey: "general-business",
      applicationLabelEn: "General Business",
      applicationLabelAr: "General Business",
      versionId: "v1",
      isPrimary: true,
    },
  ],
  modes: [
    {
      id: "m-row-1",
      versionId: "v1",
      modeId: "inventory",
      labelEn: "Inventory",
      labelAr: "Inventory",
      isDefault: true,
      sortOrder: 0,
    },
  ],
  sections: [
    {
      id: "s-row-1",
      versionModeId: "m-row-1",
      key: "catalog",
      labelEn: "Catalog",
      labelAr: "Catalog",
      sortOrder: 0,
    },
  ],
  modules: [
    { versionSectionId: "s-row-1", moduleKey: "inventory.items", sortOrder: 0 },
  ],
  widgets: [],
  moduleStates: {},
  lang: "en",
  platform: "mobile",
  moduleCatalog: [catalogEntry],
  widgetCatalog: [],
  ...overrides,
})

const resolve = (
  input: AssembleWorkspaceInput,
  hasPermission: (key: string) => boolean,
  requestedModeId = "inventory"
) =>
  resolveModeWorkspace({
    orgId: ORG,
    applications: assembleAssignedApplications(input),
    requestedModeId,
    version: 1,
    hasPermission,
  })

describe("composition never grants entitlement or permission (#623 slice 3)", () => {
  it("assigned + composed + mobile-ready still entitles nothing without the snapshot", () => {
    for (const moduleStates of [{}, { inventory: "off" }] as const) {
      const applications = assembleAssignedApplications(
        composedInput({ moduleStates })
      )
      const destination =
        applications[0]!.modes[0]!.sections[0]!.destinations[0]!
      expect(destination.key).toBe("inventory.items")
      expect(destination.catalogReady).toBe(true)
      expect(destination.entitled).toBe(false)
      expect(destination.locked).toBeUndefined()

      // Even a member holding every permission, explicitly
      // requesting the composed mode, is offered nothing.
      const result = resolve(composedInput({ moduleStates }), () => true)
      expect(result.availableModes).toEqual([])
      expect(result.selectedModeId).not.toBe("inventory")
    }
  })

  it("the entitlement snapshot is the only switch: enabling it is what opens the destination", () => {
    const result = resolve(
      composedInput({ moduleStates: { inventory: "enabled" } }),
      () => true
    )
    expect(result.availableModes.map((mode) => mode.modeId)).toEqual([
      "inventory",
    ])
    expect(
      result.availableModes[0]!.sections[0]!.destinations.map((d) => d.key)
    ).toEqual(["inventory.items"])
    expect(result.selectedModeId).toBe("inventory")
    expect(result.fallbackApplied).toBe(false)
  })

  it("entitled + composed still grants no business permission the member lacks", () => {
    const entitled = composedInput({
      moduleStates: { inventory: "enabled" },
    })
    // Destination permission denied: the destination is filtered
    // and the mode it alone populated is dropped, however the
    // application composes it and whatever mode was requested.
    const noRead = resolve(entitled, (key) => key !== "read:item")
    expect(noRead.availableModes).toEqual([])

    // Mode access denied: the mode is never offered or selected.
    const noModeAccess = resolve(
      entitled,
      (key) => key !== "access:mode#inventory"
    )
    expect(noModeAccess.availableModes).toEqual([])
    expect(noModeAccess.selectedModeId).not.toBe("inventory")
  })

  it("selecting the mode at the destination endpoint changes no gate answer", async () => {
    const portFor = (on: string[]): EntitlementPort =>
      ({
        isModuleEffective: async (_org: string, key: string) =>
          on.includes(key)
            ? { effective: true }
            : { effective: false, reason: "locked" },
      }) as unknown as EntitlementPort
    const appWith = (on: string[]) => {
      const app = new Hono()
      app.use("/item/*", createModuleGate(["inventory"] as never, portFor(on)))
      app.get("/item/organizations/:id/items", (c) => c.json({ ok: true }))
      return app
    }
    // Everything a stale/cached mobile shell could present: the
    // composed mode selected, platform=mobile, a mode header.
    const presented = {
      headers: { "x-app-mode": "inventory" },
    }
    const path = `/item/organizations/${ORG}/items?mode=inventory&platform=mobile`

    const denied = await appWith([]).request(path, presented)
    expect(denied.status).toBe(403)
    expect(((await denied.json()) as { code: string }).code).toBe(
      "MODULE_NOT_ENABLED"
    )

    // Control: the same presentation passes only when the
    // entitlement snapshot actually enables the module.
    const allowed = await appWith(["inventory"]).request(path, presented)
    expect(allowed.status).toBe(200)
  })
})

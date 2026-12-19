import { describe, it, expect, vi } from "vitest"
import {
  SIDEBAR_TREE,
  type ModuleState,
  type ProductModuleKey,
} from "@avuny/contracts"
import {
  createSidebarService,
  SIDEBAR_CATALOG_CACHE_KEY,
  type SidebarCache,
  type SidebarModuleGate,
} from "./sidebar.service.js"
import type { SidebarCatalogRow } from "./sidebar.repository.js"
import { createPermissionCheckerGate } from "./sidebar.permissions.js"
import { createPermissionResolver, type PermissionChecker } from "../role/index.js"

const row = (
  headingName: SidebarCatalogRow["headingName"],
  optionName: SidebarCatalogRow["optionName"],
  path = `/${optionName}`
): SidebarCatalogRow => ({
  headingId: `h-${headingName}`,
  headingName,
  headingIcon: `${headingName}-icon`,
  optionId: `o-${optionName}`,
  optionName,
  optionIcon: null,
  optionPath: path,
})

// Deliberately NOT in sidebar order: the registry decides the order, not the database.
const catalog: SidebarCatalogRow[] = [
  row("inventory", "item"),
  row("users", "organizationUser"),
  row("users", "role"),
]

const input = { userId: "u1", orgId: "org1" }

/** Gate that grants exactly the given permission keys. */
function gateFor(granted: string[]) {
  return {
    hasAny: vi.fn(async (_s: unknown, keys: readonly string[]) =>
      keys.some((k) => granted.includes(k))
    ),
    filterAllowed: vi.fn(
      async (_s: unknown, keysByOption: readonly (readonly string[])[]) =>
        keysByOption.map((keys) => keys.some((k) => granted.includes(k)))
    ),
  }
}

function build(granted: string[], rows = catalog, cache?: SidebarCache) {
  const repository = { listActiveCatalog: vi.fn(async () => rows) }
  const gate = gateFor(granted)
  const service = createSidebarService({ repository, gate, cache })
  return { service, repository, gate }
}

const unwrap = <T>(r: { success: boolean; data?: T }): T => {
  if (!r.success || !("data" in r)) throw new Error("Expected success")
  return r.data as T
}

describe("sidebarService.getForUser, options without a web page (audit B5)", () => {
  it("hides the accounting link even for a user who holds its permissions", async () => {
    const rows = [
      row("inventory", "item"),
      row("accounting", "accounting"),
    ] as SidebarCatalogRow[]
    const { service } = build(["read:item", "read:accounting"], rows)
    const data = unwrap(await service.getForUser(input))
    const names = data.flatMap((h) => h.options.map((o) => o.name))
    expect(names).toContain("item")
    expect(names).not.toContain("accounting")
  })
})

describe("sidebarService.getForUser", () => {
  it("keeps only permitted options and drops headings left with none", async () => {
    const { service } = build(["read:role", "delete:item"])
    const result = await service.getForUser(input)
    const data = unwrap(result)

    expect(data.map((h) => h.name)).toEqual(["users", "inventory"])
    expect(data[0]!.options.map((o) => o.name)).toEqual(["role"])
    expect(data[1]!.options.map((o) => o.name)).toEqual(["item"])
  })

  it("a single action (even delete) is enough to show an option", async () => {
    const { service } = build(["delete:item"])
    const result = await service.getForUser(input)
    expect(unwrap(result)).toHaveLength(1)
    expect(unwrap(result)[0]!.name).toBe("inventory")
  })

  it("any action the module defines counts, not only create/read/update/delete", async () => {
    const { service } = build(["deactivate:organization-user"])
    const data = unwrap(await service.getForUser(input))
    expect(data.flatMap((h) => h.options.map((o) => o.name))).toEqual([
      "organizationUser",
    ])
  })

  it("returns an empty sidebar when the user has no permissions", async () => {
    const { service } = build([])
    const result = await service.getForUser(input)
    expect(unwrap(result)).toEqual([])
  })

  it("returns everything in registry order, whatever order the database returns", async () => {
    const all = SIDEBAR_TREE.flatMap((h) => h.options).flatMap(
      (o) => o.permissionKeys
    )
    const { service } = build(all)
    const data = unwrap(await service.getForUser(input))
    expect(data.map((h) => h.name)).toEqual(["users", "inventory"])
    expect(data.flatMap((h) => h.options.map((o) => o.name))).toEqual([
      "role",
      "organizationUser",
      "item",
    ])
  })

  it("asks the gate for every grantable action of the option's module", async () => {
    const { service, gate } = build([], [row("users", "organizationUser")])
    await service.getForUser(input)
    expect(gate.filterAllowed).toHaveBeenCalledWith({ userId: "u1", orgId: "org1" }, [
      [
        "read:organization-user",
        "update:organization-user",
        "deactivate:organization-user",
        "remove:organization-user",
      ],
    ])
  })

  it("localizes labels and falls back to English", async () => {
    const { service } = build(["read:role"])
    const ar = unwrap(await service.getForUser({ ...input, lang: "ar-EG" }))
    expect(ar[0]!.label).toBe("المستخدمون")
    expect(ar[0]!.options[0]!.label).toBe("الأدوار")
    const xx = unwrap(await service.getForUser({ ...input, lang: "xx" }))
    expect(xx[0]!.label).toBe("Users")
    expect(xx[0]!.options[0]!.label).toBe("Roles")
  })

  it("ignores catalog rows the registry no longer knows (until the next seed removes them)", async () => {
    const stale = row("users", "legacyThing" as SidebarCatalogRow["optionName"])
    const { service, gate } = build(
      ["read:role"],
      [row("users", "role"), stale]
    )
    const data = unwrap(await service.getForUser(input))
    expect(data.flatMap((h) => h.options.map((o) => o.name))).toEqual(["role"])
    expect(gate.filterAllowed).toHaveBeenCalledTimes(1)
  })

  describe("catalog cache", () => {
    function memoryCache(): SidebarCache & { store: Map<string, unknown> } {
      const store = new Map<string, unknown>()
      return {
        store,
        get: async <T>(k: string) => (store.get(k) as T | undefined) ?? null,
        set: async (k, v) => void store.set(k, v),
        del: async (k) => void store.delete(k),
      }
    }

    it("hits the repository once, then serves the catalog from cache", async () => {
      const cache = memoryCache()
      const { service, repository } = build(["read:role"], catalog, cache)
      await service.getForUser(input)
      await service.getForUser(input)
      expect(repository.listActiveCatalog).toHaveBeenCalledTimes(1)
    })

    it("invalidateCatalog forces a reload", async () => {
      const cache = memoryCache()
      const { service, repository } = build(["read:role"], catalog, cache)
      await service.getForUser(input)
      await service.invalidateCatalog()
      expect(cache.store.has(SIDEBAR_CATALOG_CACHE_KEY)).toBe(false)
      await service.getForUser(input)
      expect(repository.listActiveCatalog).toHaveBeenCalledTimes(2)
    })

    it("still works when the cache throws", async () => {
      const broken: SidebarCache = {
        get: async () => {
          throw new Error("down")
        },
        set: async () => {
          throw new Error("down")
        },
        del: async () => {},
      }
      const { service } = build(["read:role"], catalog, broken)
      expect(unwrap(await service.getForUser(input))).toHaveLength(1)
    })

    it("never caches the per-user result", async () => {
      const cache = memoryCache()
      const { service } = build(["read:role"], catalog, cache)
      await service.getForUser(input)
      expect([...cache.store.keys()]).toEqual([SIDEBAR_CATALOG_CACHE_KEY])
    })
  })
})

describe("sidebarService.getForUser, module gating (lead SPEC §B)", () => {
  const leadRows = [
    row("crm", "lead"),
    row("inventory", "item"),
  ] as SidebarCatalogRow[]

  function buildWithModules(
    granted: string[],
    crmState: ModuleState,
    rows = leadRows,
    overrides: Partial<Record<ProductModuleKey, ModuleState>> = {}
  ) {
    const repository = { listActiveCatalog: vi.fn(async () => rows) }
    const modules: SidebarModuleGate = {
      getModuleStates: vi.fn(async (_orgId: string) => ({
        crm: crmState,
        inventory: "enabled" as ModuleState,
        ...overrides,
      })),
    }
    const service = createSidebarService({
      repository,
      gate: gateFor(granted),
      modules,
    })
    return { service, modules }
  }

  it("shows the lead option marked locked when crm is locked, because crm is showLocked", async () => {
    const { service, modules } = buildWithModules(
      ["read:lead", "read:item"],
      "locked"
    )
    const data = unwrap(await service.getForUser(input))
    expect(data.map((h) => h.name)).toEqual(["crm", "inventory"])
    const lead = data
      .flatMap((h) => h.options)
      .find((o) => o.name === "lead")
    expect(lead?.locked).toEqual({ module: "crm", plan: "Pro" })
    expect(modules.getModuleStates).toHaveBeenCalledWith("org1")
  })

  it("hides the lead option when crm is switched off", async () => {
    const { service } = buildWithModules(["read:lead", "read:item"], "off")
    const data = unwrap(await service.getForUser(input))
    expect(data.flatMap((h) => h.options.map((o) => o.name))).toEqual([
      "item",
    ])
  })

  it("shows the lead option when crm is enabled", async () => {
    const { service } = buildWithModules(["read:lead", "read:item"], "enabled")
    const data = unwrap(await service.getForUser(input))
    expect(data.map((h) => h.name)).toEqual(["crm", "inventory"])
    expect(data.flatMap((h) => h.options.map((o) => o.name))).toEqual([
      "lead",
      "item",
    ])
  })

  it("shows the lead option on permission alone when no module gate is wired", async () => {
    const { service } = build(["read:lead", "read:item"], leadRows)
    const data = unwrap(await service.getForUser(input))
    expect(data.flatMap((h) => h.options.map((o) => o.name))).toEqual([
      "lead",
      "item",
    ])
  })

  it("does not consult the module gate when no candidate requires it", async () => {
    const { service, modules } = buildWithModules(["read:role"], "locked", [
      row("users", "role"),
    ] as SidebarCatalogRow[])
    const data = unwrap(await service.getForUser(input))
    expect(data.flatMap((h) => h.options.map((o) => o.name))).toEqual([
      "role",
    ])
    expect(modules.getModuleStates).not.toHaveBeenCalled()
  })

  it("marks Customers/Vendors locked on a plan without sales/purchasing, hides them when switched off (#986)", async () => {
    const partyRows = [
      row("sales", "customer"),
      row("purchases", "vendor"),
      row("inventory", "item"),
    ] as SidebarCatalogRow[]
    const granted = ["read:customer", "read:vendor", "read:item"]

    // Free plan: sales/purchasing locked (showLocked), inventory enabled.
    const lockedSvc = buildWithModules(granted, "locked", partyRows, {
      sales: "locked",
      purchasing: "locked",
    })
    const lockedData = unwrap(await lockedSvc.service.getForUser(input))
    const lockedOpts = lockedData.flatMap((h) => h.options)
    expect(lockedOpts.find((o) => o.name === "customer")?.locked).toEqual({
      module: "sales",
      plan: "Pro",
    })
    expect(lockedOpts.find((o) => o.name === "vendor")?.locked).toEqual({
      module: "purchasing",
      plan: "Pro",
    })
    expect(lockedOpts.find((o) => o.name === "item")?.locked).toBeUndefined()

    // Owner switched the suites off: entries hidden, no fillable form offered.
    const offSvc = buildWithModules(granted, "locked", partyRows, {
      sales: "off",
      purchasing: "off",
    })
    const offData = unwrap(await offSvc.service.getForUser(input))
    expect(offData.flatMap((h) => h.options.map((o) => o.name))).toEqual([
      "item",
    ])
  })
})

describe("createPermissionCheckerGate", () => {
  it("stops at the first granted key", async () => {
    const check = vi.fn(async (_s: unknown, key: unknown) => key === "read:role")
    const checker: PermissionChecker = { check }
    const gate = createPermissionCheckerGate(checker)
    expect(
      await gate.hasAny({ userId: "u", orgId: "o" }, [
        "read:role",
        "create:role",
      ])
    ).toBe(true)
    expect(check).toHaveBeenCalledTimes(1)
  })

  it("returns false when nothing is granted", async () => {
    const check = vi.fn(async () => false)
    const gate = createPermissionCheckerGate({ check })
    expect(
      await gate.hasAny({ userId: "u", orgId: "o" }, [
        "read:role",
        "create:role",
      ])
    ).toBe(false)
    expect(check).toHaveBeenCalledTimes(2)
  })
})

describe("sidebarService.getForUser, admin overrides (A3-02)", () => {
  const none = { labelAr: null, icon: null, sortOrder: null, hidden: null }

  it("applies a label override to a permitted option", async () => {
    const repository = {
      listActiveCatalog: vi.fn(async () => catalog),
      listOverrides: vi.fn(async () => [
        { kind: "option" as const, name: "item", ...none, labelEn: "Products" },
      ]),
    }
    const service = createSidebarService({
      repository,
      gate: gateFor(["read:item"]),
    })
    const data = unwrap(await service.getForUser(input))
    expect(data[0]!.options[0]!.label).toBe("Products")
  })

  it("cannot reveal an option the user has no permission for (PA-R15)", async () => {
    const repository = {
      listActiveCatalog: vi.fn(async () => catalog),
      listOverrides: vi.fn(async () => [
        {
          kind: "option" as const,
          name: "role",
          ...none,
          labelEn: null,
          hidden: false,
          sortOrder: 0,
        },
      ]),
    }
    const service = createSidebarService({
      repository,
      gate: gateFor(["read:item"]),
    })
    const data = unwrap(await service.getForUser(input))
    expect(data.flatMap((h) => h.options.map((o) => o.name))).toEqual(["item"])
  })

  it("falls back to the registry when the override read fails", async () => {
    const repository = {
      listActiveCatalog: vi.fn(async () => catalog),
      listOverrides: vi.fn(async () => {
        throw new Error("db down")
      }),
    }
    const service = createSidebarService({
      repository,
      gate: gateFor(["read:item"]),
    })
    expect(unwrap(await service.getForUser(input))).toHaveLength(1)
  })
})

describe("sidebarService.getForUser, HR group (#949)", () => {
  it("shows the HR group when hr_core is enabled, marks it locked when the plan lacks it, and hides it when the owner switched it off", async () => {
    const hrRows = [
      row("hr", "employee"),
      row("inventory", "item"),
    ] as SidebarCatalogRow[]
    const repository = { listActiveCatalog: vi.fn(async () => hrRows) }
    const serviceFor = (hrCore: ModuleState) =>
      createSidebarService({
        repository,
        gate: gateFor(["read:employee", "read:item"]),
        modules: {
          getModuleStates: vi.fn(async () => ({
            hr_core: hrCore,
            inventory: "enabled" as ModuleState,
          })),
        },
      })
    const shown = unwrap(await serviceFor("enabled").getForUser(input))
    expect(shown.map((h) => h.name)).toEqual(["hr", "inventory"])
    expect(shown.flatMap((h) => h.options.map((o) => o.name))).toEqual([
      "employee",
      "item",
    ])
    expect(
      shown.flatMap((h) => h.options).find((o) => o.name === "employee")?.locked
    ).toBeUndefined()

    // A plan that does not include hr_core shows the suite marked with the plan that
    // unlocks it (Q9, #957) instead of hiding it.
    const locked = unwrap(await serviceFor("locked").getForUser(input))
    expect(locked.map((h) => h.name)).toEqual(["hr", "inventory"])
    expect(
      locked.flatMap((h) => h.options).find((o) => o.name === "employee")
        ?.locked
    ).toEqual({ module: "hr_core", plan: "Pro" })

    // An entitled module the owner switched off is a choice, not an advert, so it stays hidden.
    const off = unwrap(await serviceFor("off").getForUser(input))
    expect(off.map((h) => h.name)).toEqual(["inventory"])
  })
})

describe("sidebarService.getForUser, read-only HR member (#1392)", () => {
  const hrRows = [
    row("hr", "employee"),
    row("hr", "hrReview"),
    row("hr", "hrGoal"),
  ] as SidebarCatalogRow[]

  /** Real resolver + gate: the member holds only read/list on goals and reviews. */
  function serviceWithStates(
    states: Partial<Record<ProductModuleKey, ModuleState>>
  ) {
    const resolver = createPermissionResolver({
      repository: {
        findMembership: vi.fn(async () => ({
          id: "m-hr",
          isActive: true,
          type: "managed",
        })),
        listMemberPermissionBundle: vi.fn(async () => ({
          statements: [
            { effect: "allow", resource: "hr_goal", action: "read", resourceId: "*" },
            { effect: "allow", resource: "hr_goal", action: "list", resourceId: "*" },
            { effect: "allow", resource: "hr_review", action: "read", resourceId: "*" },
            { effect: "allow", resource: "hr_review", action: "list", resourceId: "*" },
          ],
          onlySystemRoles: false,
        })),
        listAssignedOrgUserIds: vi.fn(async () => []),
      } as never,
    })
    const checker: PermissionChecker = { check: vi.fn(async () => false) }
    return createSidebarService({
      repository: { listActiveCatalog: vi.fn(async () => hrRows) },
      gate: createPermissionCheckerGate(checker, resolver),
      modules: { getModuleStates: vi.fn(async () => states) },
    })
  }

  it("shows Goals and Reviews under HR when hr_performance is enabled", async () => {
    const data = unwrap(
      await serviceWithStates({
        hr_core: "enabled",
        hr_performance: "enabled",
      }).getForUser(input)
    )
    expect(data.map((h) => h.name)).toEqual(["hr"])
    expect(data.flatMap((h) => h.options.map((o) => o.name))).toEqual([
      "hrReview",
      "hrGoal",
    ])
  })

  it("still shows Goals and Reviews when the snapshot has no hr_performance state", async () => {
    const data = unwrap(
      await serviceWithStates({ hr_core: "enabled" }).getForUser(input)
    )
    expect(data.map((h) => h.name)).toEqual(["hr"])
    expect(data.flatMap((h) => h.options.map((o) => o.name))).toEqual([
      "hrReview",
      "hrGoal",
    ])
  })

  it("shows Goals and Reviews marked locked when hr_performance is blocked by its dependency", async () => {
    const data = unwrap(
      await serviceWithStates({
        hr_core: "locked",
        hr_performance: "blocked_by_dependency",
      }).getForUser(input)
    )
    expect(data.map((h) => h.name)).toEqual(["hr"])
    const options = data.flatMap((h) => h.options)
    expect(options.map((o) => o.name)).toEqual(["hrReview", "hrGoal"])
    expect(options.every((o) => o.locked?.module === "hr_performance")).toBe(
      true
    )
  })

  it.each(["off", "winding_down"] as const)(
    "hides Goals and Reviews when hr_performance is %s",
    async (state) => {
      const data = unwrap(
        await serviceWithStates({
          hr_core: "enabled",
          hr_performance: state,
        }).getForUser(input)
      )
      expect(data).toEqual([])
    }
  )
})

describe("one permission resolution per sidebar request (#1442)", () => {
  type Membership = { id: string; isActive: boolean; type: string } | null

  /** The real resolver over a repository that counts what it is asked. */
  function realGate(membership: Membership, statements: unknown[] = []) {
    const findMembership = vi.fn(async () => membership)
    const listMemberPermissionBundle = vi.fn(async () => ({
      statements,
      onlySystemRoles: false,
    }))
    const resolver = createPermissionResolver({
      repository: {
        findMembership,
        listMemberPermissionBundle,
        listAssignedOrgUserIds: vi.fn(async () => []),
      } as never,
    })
    const checker: PermissionChecker = { check: vi.fn(async () => false) }
    return {
      gate: createPermissionCheckerGate(checker, resolver),
      findMembership,
      listMemberPermissionBundle,
    }
  }

  it("reads the membership once for an owner, however many options the catalog holds", async () => {
    const { gate, findMembership } = realGate({ id: "m1", isActive: true, type: "owner" })
    const service = createSidebarService({
      repository: { listActiveCatalog: vi.fn(async () => catalog) },
      gate,
    })

    const data = unwrap(await service.getForUser(input))

    expect(findMembership).toHaveBeenCalledTimes(1)
    // The owner keeps every option the catalog lists, so the single read is not a short circuit.
    expect(data.flatMap((h) => h.options.map((o) => o.name))).toEqual([
      "role",
      "organizationUser",
      "item",
    ])
  })

  it("reads the membership and the statements once for a managed member, and still honours a deny", async () => {
    const { gate, findMembership, listMemberPermissionBundle } = realGate(
      { id: "m2", isActive: true, type: "managed" },
      [
        { effect: "allow", resource: "item", action: "read", resourceId: "*" },
        { effect: "allow", resource: "role", action: "read", resourceId: "*" },
        { effect: "deny", resource: "role", action: "read", resourceId: "*" },
      ]
    )
    const service = createSidebarService({
      repository: { listActiveCatalog: vi.fn(async () => catalog) },
      gate,
    })

    const data = unwrap(await service.getForUser(input))
    const names = data.flatMap((h) => h.options.map((o) => o.name))

    expect(findMembership).toHaveBeenCalledTimes(1)
    expect(listMemberPermissionBundle).toHaveBeenCalledTimes(1)
    expect(names).toContain("item")
    // The deny beats the allow, exactly as the checker would have decided it.
    expect(names).not.toContain("role")
  })

  it("gives a caller with no membership no options and one read", async () => {
    const { gate, findMembership } = realGate(null)
    const service = createSidebarService({
      repository: { listActiveCatalog: vi.fn(async () => catalog) },
      gate,
    })

    const data = unwrap(await service.getForUser(input))

    expect(findMembership).toHaveBeenCalledTimes(1)
    expect(data).toEqual([])
  })
})

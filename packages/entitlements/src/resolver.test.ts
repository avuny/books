import { describe, expect, it } from "vitest"
import { LIMIT_UNLIMITED } from "@avuny/contracts/entitlement"
import { PRODUCT_MODULES, PRODUCT_MODULE_KEYS } from "@avuny/contracts/modules"
import {
  EntitlementKeyUnknownError,
  EntitlementValueInvalidError,
  resolveEntitlements,
  type ResolveInput,
} from "./resolver.js"

const NOW = new Date("2026-11-28T12:00:00.000Z")
const ORG = "11111111-1111-4111-8111-111111111111"

const base = (over: Partial<ResolveInput> = {}): ResolveInput => ({
  orgId: ORG,
  version: 1,
  now: NOW,
  planEntitlements: [],
  ...over,
})

const FREE = [
  { key: "module.inventory", value: true },
  { key: "limit.items", value: 50 },
  { key: "feature.custom_roles", value: false },
]

describe("resolver: plan values (R1, R8)", () => {
  it("resolves with no plan at all: core on, everything else locked or off (R8)", () => {
    const s = resolveEntitlements(base({ planEntitlements: null }))
    expect(s.modules.core.state).toBe("enabled")
    expect(s.modules.purchasing.state).toBe("locked")
    expect(s.accessState).toBe("full")
    expect(Object.keys(s.modules).sort()).toEqual(
      [...PRODUCT_MODULE_KEYS].sort()
    )
  })

  it("is a pure function: same inputs, same snapshot", () => {
    const input = base({ planEntitlements: FREE })
    expect(resolveEntitlements(input)).toEqual(resolveEntitlements(input))
  })

  it("copies plan features and limits into the snapshot", () => {
    const s = resolveEntitlements(base({ planEntitlements: FREE }))
    expect(s.limits["limit.items"]).toBe(50)
    expect(s.features["feature.custom_roles"]).toBe(false)
    expect(s.modules.inventory.state).toBe("enabled")
    expect(s.version).toBe(1)
    expect(s.computedAt).toBe(NOW.toISOString())
  })
})

describe("resolver: add-ons (R1)", () => {
  it("adds limit increments times quantity", () => {
    const s = resolveEntitlements(
      base({
        planEntitlements: FREE,
        addons: [{ key: "limit.items", increment: 100, quantity: 3 }],
      })
    )
    expect(s.limits["limit.items"]).toBe(350)
  })

  it("keeps unlimited unlimited", () => {
    const s = resolveEntitlements(
      base({
        planEntitlements: [{ key: "limit.items", value: LIMIT_UNLIMITED }],
        addons: [{ key: "limit.items", increment: 100, quantity: 1 }],
      })
    )
    expect(s.limits["limit.items"]).toBe(LIMIT_UNLIMITED)
  })

  it("counts a missing plan limit as zero", () => {
    const s = resolveEntitlements(
      base({ addons: [{ key: "limit.warehouses", increment: 2, quantity: 2 }] })
    )
    expect(s.limits["limit.warehouses"]).toBe(4)
  })

  it("grants a module through an add-on", () => {
    const s = resolveEntitlements(
      base({
        planEntitlements: FREE,
        addons: [{ key: "module.purchasing", increment: 1, quantity: 1 }],
        switches: [{ moduleKey: "purchasing", enabled: true }],
      })
    )
    expect(s.modules.purchasing).toMatchObject({
      entitled: true,
      state: "enabled",
    })
  })

  it("an add-on with quantity 0 grants nothing", () => {
    const s = resolveEntitlements(
      base({
        addons: [{ key: "module.purchasing", increment: 1, quantity: 0 }],
      })
    )
    expect(s.modules.purchasing.state).toBe("locked")
  })

  it("an add-on does not overwrite an enum feature value", () => {
    const s = resolveEntitlements(
      base({
        planEntitlements: [{ key: "feature.accounting_level", value: "basic" }],
        addons: [
          { key: "feature.accounting_level", increment: 1, quantity: 1 },
        ],
      })
    )
    expect(s.features["feature.accounting_level"]).toBe("basic")
  })
})

describe("resolver: overrides replace last (R1)", () => {
  it("override beats plan and add-ons", () => {
    const s = resolveEntitlements(
      base({
        planEntitlements: FREE,
        addons: [{ key: "limit.items", increment: 100, quantity: 1 }],
        overrides: [{ key: "limit.items", value: 7 }],
      })
    )
    expect(s.limits["limit.items"]).toBe(7)
  })

  it("an override can take a module away", () => {
    const s = resolveEntitlements(
      base({
        planEntitlements: FREE,
        overrides: [{ key: "module.inventory", value: false }],
      })
    )
    expect(s.modules.inventory.state).toBe("locked")
  })

  it("ignores an expired override and keeps one that expires later", () => {
    const s = resolveEntitlements(
      base({
        planEntitlements: FREE,
        overrides: [
          {
            key: "limit.items",
            value: 9,
            expiresAt: new Date("2026-11-28T11:59:59.000Z"),
          },
          {
            key: "feature.custom_roles",
            value: true,
            expiresAt: new Date("2026-12-01T00:00:00.000Z"),
          },
        ],
      })
    )
    expect(s.limits["limit.items"]).toBe(50)
    expect(s.features["feature.custom_roles"]).toBe(true)
  })

  it("an override that expires exactly now is expired", () => {
    const s = resolveEntitlements(
      base({
        planEntitlements: FREE,
        overrides: [{ key: "limit.items", value: 9, expiresAt: NOW }],
      })
    )
    expect(s.limits["limit.items"]).toBe(50)
  })
})

describe("resolver: module states (R2, SPEC 3.3)", () => {
  const ALL_ON = PRODUCT_MODULE_KEYS.filter(
    (k) => PRODUCT_MODULES[k].switchable
  ).map((k) => ({
    key: `module.${k}`,
    value: true,
  }))

  it("core is always enabled, even if the plan says nothing or the owner tries to switch it", () => {
    const s = resolveEntitlements(
      base({
        planEntitlements: [],
        switches: [{ moduleKey: "core", enabled: false }],
      })
    )
    expect(s.modules.core).toMatchObject({
      state: "enabled",
      entitled: true,
      switchedOn: true,
    })
  })

  it("entitled and switched on is enabled; every switchable module can be enabled together", () => {
    const s = resolveEntitlements(
      base({
        planEntitlements: ALL_ON,
        switches: PRODUCT_MODULE_KEYS.map((k) => ({
          moduleKey: k,
          enabled: true,
        })),
      })
    )
    for (const k of PRODUCT_MODULE_KEYS)
      expect(s.modules[k].state).toBe("enabled")
  })

  it("a missing switch row means the catalog default (Q7)", () => {
    const s = resolveEntitlements(base({ planEntitlements: ALL_ON }))
    for (const k of PRODUCT_MODULE_KEYS) {
      if (PRODUCT_MODULES[k].switchable) {
        expect(s.modules[k].switchedOn).toBe(PRODUCT_MODULES[k].defaultOn)
      }
    }
    const defaultOff = PRODUCT_MODULE_KEYS.filter(
      (k) => PRODUCT_MODULES[k].switchable && !PRODUCT_MODULES[k].defaultOn
    )
    for (const k of defaultOff) expect(s.modules[k].state).toBe("off")
  })

  it("an owner switch turns an entitled module off, and on", () => {
    const off = resolveEntitlements(
      base({
        planEntitlements: ALL_ON,
        switches: [{ moduleKey: "inventory", enabled: false }],
      })
    )
    expect(off.modules.inventory.state).toBe("off")
    const on = resolveEntitlements(
      base({
        planEntitlements: ALL_ON,
        switches: [{ moduleKey: "sales", enabled: true }],
      })
    )
    expect(on.modules.sales.switchedOn).toBe(true)
  })

  it("not entitled is locked even when switched on", () => {
    const s = resolveEntitlements(
      base({
        planEntitlements: [],
        switches: [{ moduleKey: "purchasing", enabled: true }],
      })
    )
    expect(s.modules.purchasing).toMatchObject({
      state: "locked",
      entitled: false,
      switchedOn: true,
    })
  })

  it("dependency chain: a module is blocked when a dependency is not enabled", () => {
    const dependent = PRODUCT_MODULE_KEYS.find(
      (k) =>
        PRODUCT_MODULES[k].switchable &&
        PRODUCT_MODULES[k].dependsOn.some((d) => d !== "core")
    )
    expect(dependent).toBeDefined()
    const dep = PRODUCT_MODULES[dependent!].dependsOn.find((d) => d !== "core")!
    const s = resolveEntitlements(
      base({
        planEntitlements: ALL_ON,
        switches: [
          { moduleKey: dependent!, enabled: true },
          { moduleKey: dep, enabled: false },
        ],
      })
    )
    expect(s.modules[dep].state).toBe("off")
    expect(s.modules[dependent!]).toMatchObject({
      entitled: true,
      state: "blocked_by_dependency",
    })
  })

  it("blocking follows the chain transitively", () => {
    // Every module with a non-core hard dependency is blocked when the root of its chain is locked.
    const roots = PRODUCT_MODULE_KEYS.filter(
      (k) =>
        k !== "core" && PRODUCT_MODULES[k].dependsOn.every((d) => d === "core")
    )
    for (const root of roots) {
      const s = resolveEntitlements(
        base({
          planEntitlements: ALL_ON.filter((e) => e.key !== `module.${root}`),
          switches: PRODUCT_MODULE_KEYS.map((k) => ({
            moduleKey: k,
            enabled: true,
          })),
        })
      )
      expect(s.modules[root].state).toBe("locked")
      for (const k of PRODUCT_MODULE_KEYS) {
        if (PRODUCT_MODULES[k].dependsOn.includes(root)) {
          expect(s.modules[k].state).toBe("blocked_by_dependency")
        }
      }
    }
  })
})

describe("resolver: winding down (Q6)", () => {
  it("a module that was enabled and is no longer entitled is winding_down", () => {
    const s = resolveEntitlements(
      base({ planEntitlements: [], previousStates: { purchasing: "enabled" } })
    )
    expect(s.modules.purchasing.state).toBe("winding_down")
  })

  it("a module switched off after being enabled is winding_down, then off once done", () => {
    const input = base({
      planEntitlements: [{ key: "module.purchasing", value: true }],
      switches: [{ moduleKey: "purchasing", enabled: false }],
      previousStates: { purchasing: "enabled" },
    })
    expect(resolveEntitlements(input).modules.purchasing.state).toBe(
      "winding_down"
    )
    const done = resolveEntitlements({
      ...input,
      windDownDone: new Set(["purchasing"]),
    })
    expect(done.modules.purchasing.state).toBe("off")
  })

  it("keeps winding_down until the caller says it is done; a module that was never live is locked", () => {
    const s = resolveEntitlements(
      base({
        planEntitlements: [],
        previousStates: { sales: "winding_down", purchasing: "locked" },
      })
    )
    expect(s.modules.sales.state).toBe("winding_down")
    expect(s.modules.purchasing.state).toBe("locked")
  })

  it("re-enabling clears the wind-down", () => {
    const s = resolveEntitlements(
      base({
        planEntitlements: [
          { key: "module.sales", value: true },
          { key: "module.inventory", value: true },
        ],
        switches: [{ moduleKey: "sales", enabled: true }],
        previousStates: { sales: "winding_down" },
      })
    )
    expect(s.modules.sales.state).toBe("enabled")
  })
})

describe("resolver: unknown keys (R6)", () => {
  const known = new Set(["limit.items", "feature.custom_roles"])

  it("rejects an unknown module key in plan, add-on and override", () => {
    for (const input of [
      base({ planEntitlements: [{ key: "module.nope", value: true }] }),
      base({ addons: [{ key: "module.nope", increment: 1, quantity: 1 }] }),
      base({ overrides: [{ key: "module.nope", value: true }] }),
    ]) {
      expect(() => resolveEntitlements(input)).toThrow(
        EntitlementKeyUnknownError
      )
    }
  })

  it("rejects a key without a kind prefix", () => {
    expect(() =>
      resolveEntitlements(
        base({ planEntitlements: [{ key: "items", value: 1 }] })
      )
    ).toThrow(EntitlementKeyUnknownError)
  })

  it("rejects feature and limit keys outside the known catalog set", () => {
    expect(() =>
      resolveEntitlements(
        base({
          planEntitlements: [{ key: "limit.ghosts", value: 1 }],
          knownKeys: known,
        })
      )
    ).toThrow(EntitlementKeyUnknownError)
    expect(() =>
      resolveEntitlements(
        base({
          overrides: [{ key: "feature.ghosts", value: true }],
          knownKeys: known,
        })
      )
    ).toThrow(EntitlementKeyUnknownError)
  })

  it("accepts known keys and reports the code", () => {
    expect(() =>
      resolveEntitlements(
        base({ planEntitlements: FREE.slice(1), knownKeys: known })
      )
    ).not.toThrow()
    try {
      resolveEntitlements(
        base({ planEntitlements: [{ key: "module.nope", value: true }] })
      )
    } catch (e) {
      expect((e as EntitlementKeyUnknownError).code).toBe(
        "ENTITLEMENT_KEY_UNKNOWN"
      )
    }
  })

  it("rejects wrong value shapes", () => {
    expect(() =>
      resolveEntitlements(
        base({ planEntitlements: [{ key: "module.sales", value: 1 }] })
      )
    ).toThrow(EntitlementValueInvalidError)
    expect(() =>
      resolveEntitlements(
        base({ planEntitlements: [{ key: "limit.items", value: -2 }] })
      )
    ).toThrow(EntitlementValueInvalidError)
    expect(() =>
      resolveEntitlements(
        base({ overrides: [{ key: "limit.items", value: "many" }] })
      )
    ).toThrow(EntitlementValueInvalidError)
  })
})

describe("resolver: access state", () => {
  it("passes the access state through and defaults to full", () => {
    expect(resolveEntitlements(base()).accessState).toBe("full")
    expect(
      resolveEntitlements(base({ accessState: "grace" })).accessState
    ).toBe("grace")
  })
})

describe("feature states", () => {
  const base = { orgId: "o", version: 1, now: new Date("2026-12-01T00:00:00Z") }
  it("enabled when entitled and not switched off", () => {
    const s = resolveEntitlements({
      ...base,
      planEntitlements: [{ key: "feature.x", value: true }],
    })
    expect(s.featureStates?.["feature.x"]).toBe("enabled")
  })
  it("off when the organization switched it off", () => {
    const s = resolveEntitlements({
      ...base,
      planEntitlements: [{ key: "feature.x", value: true }],
      featureSwitches: [{ key: "feature.x", enabled: false }],
    })
    expect(s.featureStates?.["feature.x"]).toBe("off")
  })
  it("frozen when it was enabled and the plan dropped it, locked otherwise", () => {
    const frozen = resolveEntitlements({
      ...base,
      planEntitlements: [{ key: "feature.x", value: false }],
      previousFeatureStates: { "feature.x": "enabled" },
    })
    expect(frozen.featureStates?.["feature.x"]).toBe("frozen")
    const locked = resolveEntitlements({
      ...base,
      planEntitlements: [{ key: "feature.x", value: false }],
    })
    expect(locked.featureStates?.["feature.x"]).toBe("locked")
  })
})

describe("resolver: CRM and HR are on for an entitled organization (#949)", () => {
  const PRO = [
    ...FREE,
    { key: "module.crm", value: true },
    { key: "module.hr_core", value: true },
    { key: "module.hr_attendance", value: true },
    { key: "module.hr_leave", value: true },
  ]

  it("enables crm and the HR modules with no owner switch row", () => {
    const s = resolveEntitlements(base({ planEntitlements: PRO }))
    expect(s.modules.crm.state).toBe("enabled")
    expect(s.modules.hr_core.state).toBe("enabled")
    expect(s.modules.hr_attendance.state).toBe("enabled")
    expect(s.modules.hr_leave.state).toBe("enabled")
  })

  it("keeps them locked on a plan that does not include them", () => {
    const s = resolveEntitlements(base({ planEntitlements: FREE }))
    expect(s.modules.crm.state).toBe("locked")
    expect(s.modules.hr_core.state).toBe("locked")
  })
})

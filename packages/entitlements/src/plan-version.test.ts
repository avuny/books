import { describe, expect, it } from "vitest"
import { validatePlanVersion, type CatalogSnapshot } from "./plan-version.js"

const catalog: CatalogSnapshot = {
  modules: new Set(["module.inventory", "module.purchasing", "module.sales"]),
  features: new Map([
    ["feature.level", { valueType: "enum", enumValues: ["basic", "full"] }],
  ]),
  limits: new Set(["limit.warehouses"]),
}
const deps = {
  "module.purchasing": ["module.inventory"],
  "module.sales": ["module.inventory"],
}
const base = {
  catalog,
  moduleDependsOn: deps,
  isPurchasable: false,
  activePriceCount: 0,
}

describe("validatePlanVersion", () => {
  it("accepts a valid draft", () => {
    expect(
      validatePlanVersion({
        ...base,
        entries: [
          { key: "module.inventory", value: true },
          { key: "module.purchasing", value: true },
          { key: "feature.level", value: "full" },
          { key: "limit.warehouses", value: -1 },
        ],
      })
    ).toEqual([])
  })

  it("rejects unknown keys (R6)", () => {
    const issues = validatePlanVersion({
      ...base,
      entries: [
        { key: "module.nope", value: true },
        { key: "limit.x", value: 1 },
        { key: "other", value: 1 },
      ],
    })
    expect(issues.map((i) => i.code)).toEqual([
      "KEY_UNKNOWN",
      "KEY_UNKNOWN",
      "KEY_UNKNOWN",
    ])
  })

  it("rejects bad values", () => {
    const issues = validatePlanVersion({
      ...base,
      entries: [
        { key: "module.inventory", value: "yes" },
        { key: "feature.level", value: "huge" },
        { key: "limit.warehouses", value: -2 },
      ],
    })
    expect(issues.map((i) => i.code)).toEqual([
      "VALUE_INVALID",
      "VALUE_INVALID",
      "VALUE_INVALID",
    ])
  })

  it("requires dependency closure (PA-R9)", () => {
    const issues = validatePlanVersion({
      ...base,
      entries: [{ key: "module.purchasing", value: true }],
    })
    expect(issues).toEqual([
      {
        code: "DEPENDENCY_MISSING",
        key: "module.purchasing",
        message: "module.purchasing needs module.inventory",
      },
    ])
  })

  it("ignores a disabled module's dependencies", () => {
    expect(
      validatePlanVersion({
        ...base,
        entries: [{ key: "module.purchasing", value: false }],
      })
    ).toEqual([])
  })

  it("reports a missing price as a warning, not a blocking error (#1447)", () => {
    const [price] = validatePlanVersion({
      ...base,
      isPurchasable: true,
      entries: [],
    })
    expect(price).toMatchObject({
      code: "PRICE_REQUIRED",
      severity: "warning",
    })
    // Every other rule still blocks: only the price rule sets a warning severity, so an unknown key
    // carries none and `publishDraft` treats it as an error.
    const [unknown] = validatePlanVersion({
      ...base,
      entries: [{ key: "module.nope", value: true }],
    })
    expect(unknown?.severity).toBeUndefined()
  })

  it("requires an active price for a purchasable plan (PA-R10)", () => {
    expect(
      validatePlanVersion({ ...base, isPurchasable: true, entries: [] }).map(
        (i) => i.code
      )
    ).toEqual(["PRICE_REQUIRED"])
    expect(
      validatePlanVersion({
        ...base,
        isPurchasable: true,
        activePriceCount: 1,
        entries: [],
      })
    ).toEqual([])
  })
})

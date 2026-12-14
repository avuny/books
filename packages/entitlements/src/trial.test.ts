import { describe, expect, it } from "vitest"
import type { KeyInfo } from "./plan-diff.js"
import { withTrialEntitlements } from "./trial.js"

const info = new Map<string, KeyInfo>([
  ["feature.multi_unit", { kind: "bool", enumValues: [], defaultValue: false }],
  [
    "feature.valuation",
    { kind: "enum", enumValues: ["a", "b"], defaultValue: "a" },
  ],
  ["limit.documents", { kind: "limit", enumValues: [], defaultValue: 0 }],
])

describe("withTrialEntitlements", () => {
  const out = Object.fromEntries(
    withTrialEntitlements(
      [
        { key: "module.sales", value: false },
        { key: "feature.valuation", value: "a" },
        { key: "limit.documents", value: 50 },
      ],
      info
    ).map((r) => [r.key, r.value])
  )

  it("turns on every switchable module, including CRM and HR", () => {
    for (const k of ["module.sales", "module.crm", "module.hr_core"])
      expect(out[k]).toBe(true)
    expect(out["module.core"]).toBeUndefined()
  })

  it("turns on boolean features and leaves enums and limits to the plan", () => {
    expect(out["feature.multi_unit"]).toBe(true)
    expect(out["feature.valuation"]).toBe("a")
    expect(out["limit.documents"]).toBe(50)
  })
})

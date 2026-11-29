import { describe, expect, it } from "vitest"

import { diffEntries, hasChanges, toEntryMap, withValue } from "./plan-draft"

describe("plan draft helpers", () => {
  it("diffs set and removed keys", () => {
    const saved = toEntryMap([
      { key: "module.sales", value: true },
      { key: "limit.members", value: 3 },
    ])
    const edited = {
      "module.sales": true,
      "limit.members": 10,
      "module.inventory": true,
    }
    expect(diffEntries(saved, edited)).toEqual({
      set: [
        { key: "limit.members", value: 10 },
        { key: "module.inventory", value: true },
      ],
      remove: [],
    })
    expect(diffEntries(saved, {})).toEqual({
      set: [],
      remove: ["module.sales", "limit.members"],
    })
  })

  it("reports no changes for equal maps", () => {
    const map = { "module.sales": true }
    expect(hasChanges(diffEntries(map, { ...map }))).toBe(false)
  })

  it("drops a key when it is switched off or cleared", () => {
    expect(withValue({ "module.sales": true }, "module.sales", false)).toEqual(
      {}
    )
    expect(withValue({ "limit.a": 1 }, "limit.a", null)).toEqual({})
    expect(withValue({}, "limit.a", 0)).toEqual({ "limit.a": 0 })
  })
})

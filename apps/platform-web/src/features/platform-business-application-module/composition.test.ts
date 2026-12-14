import { describe, expect, it } from "vitest"

import {
  activeModes,
  assignableModules,
  isValidKey,
  nextOrder,
  sectionsOf,
} from "./composition"
import { selectable, toCatalogModules } from "./catalog"

describe("composition helpers", () => {
  it("lists active modes in order and hides retired ones", () => {
    const modes = [
      { key: "b", order: 2, retired: false },
      { key: "gone", order: 0, retired: true },
      { key: "a", order: 1, retired: false },
    ]
    expect(activeModes(modes).map((m) => m.key)).toEqual(["a", "b"])
  })

  it("filters sections by mode", () => {
    const sections = [
      { modeKey: "x", key: "s2", order: 2 },
      { modeKey: "y", key: "s9", order: 0 },
      { modeKey: "x", key: "s1", order: 1 },
    ]
    expect(sectionsOf(sections, "x").map((s) => s.key)).toEqual(["s1", "s2"])
  })

  it("appends new rows after the last order", () => {
    expect(nextOrder([])).toBe(0)
    expect(nextOrder([{ order: 0 }, { order: 4 }])).toBe(5)
  })

  it("offers only allow-listed modules not yet used in the mode", () => {
    const rows = [
      { modeKey: "x", sectionKey: "s", moduleKey: "m1", order: 0 },
      { modeKey: "y", sectionKey: "s", moduleKey: "m2", order: 0 },
    ]
    expect(assignableModules(["m1", "m2", "m3"], rows, "x")).toEqual([
      "m2",
      "m3",
    ])
  })

  it("validates keys like the server pattern", () => {
    expect(isValidKey("sales-pos")).toBe(true)
    expect(isValidKey("Sales")).toBe(false)
    expect(isValidKey("1x")).toBe(false)
    expect(isValidKey("a".repeat(61))).toBe(false)
  })
})

describe("catalog narrowing", () => {
  it("drops malformed entries and retired ones are not selectable", () => {
    const mods = toCatalogModules([
      {
        key: "a",
        label: { en: "A", ar: "ا" },
        route: "/a",
        status: "released",
      },
      { key: "b" },
      { key: "c", label: { en: "C", ar: "س" }, status: "retired" },
    ])
    expect(mods.map((m) => m.key)).toEqual(["a", "c"])
    expect(selectable(mods).map((m) => m.key)).toEqual(["a"])
  })
})

import { describe, expect, it } from "vitest"
import {
  APP_MODULE_CATALOG,
  APP_WIDGET_CATALOG,
} from "../app-catalog/catalog.js"
import {
  BaVersionSummarySchema,
  validateBaVersionComposition,
  type BaVersionComposition,
} from "./business-applications.js"

const moduleKey = APP_MODULE_CATALOG[0]!.key
const widget = APP_WIDGET_CATALOG[0]!

const valid = (): BaVersionComposition => ({
  moduleKeys: [moduleKey],
  modes: [{ key: "main", isDefault: true, retired: false }],
  sections: [{ modeKey: "main", key: "core" }],
  moduleAssignments: [{ modeKey: "main", sectionKey: "core", moduleKey }],
  widgetAssignments: [
    { modeKey: "main", widgetKey: widget.key, size: widget.sizes[0]! },
  ],
})

const problems = (c: BaVersionComposition) =>
  validateBaVersionComposition(c).map((p) => p.problem)

describe("validateBaVersionComposition (#733 step 4)", () => {
  it("accepts a valid composition", () => {
    expect(validateBaVersionComposition(valid())).toEqual([])
  })

  it("flags duplicate mode keys", () => {
    const c = valid()
    c.modes = [...c.modes, { key: "main", isDefault: false, retired: false }]
    expect(problems(c)).toContain("duplicate mode key")
  })

  it("flags duplicate section keys inside a mode", () => {
    const c = valid()
    c.sections = [...c.sections, { modeKey: "main", key: "core" }]
    expect(problems(c)).toContain("duplicate section key in the mode")
  })

  it("flags an orphan section", () => {
    const c = valid()
    c.sections = [...c.sections, { modeKey: "main", key: "empty" }]
    expect(problems(c)).toContain("orphan section: no module is assigned to it")
  })

  it("flags a module outside the allow-list", () => {
    const c = valid()
    c.moduleKeys = []
    expect(problems(c)).toContain(
      "module is outside the application allow-list"
    )
  })

  it("flags unknown module and widget keys", () => {
    const c = valid()
    c.moduleKeys = [...c.moduleKeys, "nope.module"]
    c.widgetAssignments = [
      { modeKey: "main", widgetKey: "nope.widget", size: "md" },
    ]
    const out = problems(c)
    expect(out).toContain("unknown catalog module key")
    expect(out).toContain("unknown catalog widget key")
  })

  it("flags an unsupported widget size", () => {
    const c = valid()
    c.widgetAssignments = [
      { modeKey: "main", widgetKey: widget.key, size: "huge-unsupported" },
    ]
    expect(
      problems(c).some((p) => p.includes("not supported by the widget"))
    ).toBe(true)
  })

  it("flags a missing fallback mode", () => {
    const c = valid()
    c.modes = [{ key: "main", isDefault: false, retired: false }]
    expect(problems(c)).toContain("no default/fallback mode is set")
  })

  it("flags more than one fallback mode", () => {
    const c = valid()
    c.modes = [
      { key: "main", isDefault: true, retired: false },
      { key: "alt", isDefault: true, retired: false },
    ]
    expect(
      problems(c).some((p) => p.startsWith("more than one default mode"))
    ).toBe(true)
  })

  it("flags a version without modes", () => {
    const c = valid()
    c.modes = []
    expect(problems(c)).toContain("a version needs at least one mode")
  })
})

describe("catalog snapshot pinning (#785)", () => {
  // Failing by design: it.fails passes while the assertion below fails and turns
  // red once #785 lands and the version carries a snapshot id. When that happens,
  // remove `.fails`, use the real field from #785 and pin it on publish.
  it.fails(
    "a published version records the catalog snapshot id (TODO #785)",
    () => {
      expect(Object.keys(BaVersionSummarySchema.shape)).toContain(
        "catalogSnapshotId"
      )
    }
  )
})

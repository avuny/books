import { describe, expect, it } from "vitest"
import {
  APP_MODULE_CATALOG,
  APP_WIDGET_CATALOG,
} from "../app-catalog/catalog.js"
import type {
  AppModuleCatalogEntry,
  AppWidgetCatalogEntry,
} from "../app-catalog/types.js"
import {
  BaVersionSummarySchema,
  validateBaVersionComposition,
  withSnapshotRowStatus,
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
  // The deferred half of #733 step 3/4: a published version records the
  // catalog snapshot generation it was validated against.
  it("a published version records the catalog snapshot id", () => {
    expect(Object.keys(BaVersionSummarySchema.shape)).toContain(
      "catalogSnapshotId"
    )
  })

  it("a carried-forward module retired in its snapshot row cannot publish, even when its payload says released", () => {
    // SPEC 5.3 rule 6: the seed carries a removed key forward with row status
    // retired while the entry payload keeps the released status code shipped.
    const row = {
      status: "retired" as const,
      entry: {
        ...APP_MODULE_CATALOG[0]!,
        status: "released",
      } as AppModuleCatalogEntry,
    }
    const modules = [withSnapshotRowStatus(row.entry, row.status)]
    const c = valid()
    c.moduleKeys = [modules[0]!.key]
    c.moduleAssignments = [
      { modeKey: "main", sectionKey: "core", moduleKey: modules[0]!.key },
    ]
    expect(
      validateBaVersionComposition(c, modules, [widget]).map((p) => p.problem)
    ).toContain("a retired catalog module cannot publish")
  })

  it("a carried-forward widget retired in its snapshot row cannot publish, even when its payload says released", () => {
    const row = {
      status: "retired" as const,
      entry: { ...widget, status: "released" } as AppWidgetCatalogEntry,
    }
    const widgets = [withSnapshotRowStatus(row.entry, row.status)]
    expect(
      validateBaVersionComposition(valid(), undefined, widgets).map(
        (p) => p.problem
      )
    ).toContain("a retired catalog widget cannot publish")
  })

  it("uses the passed catalog, not the code default: a code key missing from the snapshot is unknown", () => {
    const c = valid()
    c.moduleKeys = [moduleKey]
    c.moduleAssignments = []
    // The key exists in APP_MODULE_CATALOG; an empty passed snapshot must flag
    // it, proving the passed catalog is the validation source.
    expect(
      validateBaVersionComposition(c, [], [widget]).map((p) => p.problem)
    ).toContain("unknown catalog module key")
  })

  it("uses the passed catalog, not the code default: a snapshot-only key is accepted", () => {
    const legacy = {
      key: "legacy.removed-module",
      status: "released",
    } as AppModuleCatalogEntry
    const c = valid()
    c.moduleKeys = [legacy.key]
    c.moduleAssignments = []
    const out = validateBaVersionComposition(c, [legacy], [widget])
    expect(out.some((p) => p.path.startsWith("allow-list:"))).toBe(false)
  })
})

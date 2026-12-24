import { describe, expect, it } from "vitest"
import {
  APP_MODULE_CATALOG,
  APP_WIDGET_CATALOG,
  deriveAppModuleCatalog,
} from "../app-catalog/catalog.js"
import { APP_MODES } from "../modes/registry.js"
import type {
  AppModuleCatalogEntry,
  AppWidgetCatalogEntry,
} from "../app-catalog/types.js"
import {
  BaModeUpsertSchema,
  BaSectionUpsertSchema,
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

describe("specialized layouts at publish (#624 criterion 1)", () => {
  // A POS assignment may publish only when the catalog entry supports the
  // mode's layout. Until now the validator had no layout input at all, so a
  // register entry could be dropped into a standard mode (and a standard page
  // into a register) and publish clean.
  const posEntry = {
    ...APP_MODULE_CATALOG[0]!,
    key: "pos.register",
    route: "/pos/register",
    layouts: ["pos"],
  } as AppModuleCatalogEntry
  // No `layouts` is the catalog's "standard only" default.
  const standardEntry = {
    ...APP_MODULE_CATALOG[0]!,
    key: "general.items",
  } as AppModuleCatalogEntry

  const twoModes = (): BaVersionComposition => ({
    moduleKeys: [standardEntry.key, posEntry.key],
    modes: [
      { key: "main", isDefault: true, retired: false, layout: "standard" },
      { key: "register", isDefault: false, retired: false, layout: "pos" },
    ],
    sections: [
      { modeKey: "main", key: "core" },
      { modeKey: "register", key: "till" },
    ],
    moduleAssignments: [
      { modeKey: "main", sectionKey: "core", moduleKey: standardEntry.key },
      { modeKey: "register", sectionKey: "till", moduleKey: posEntry.key },
    ],
    widgetAssignments: [],
  })
  const both = [standardEntry, posEntry]

  it("publishes a register that composes a pos-capable entry into a pos mode", () => {
    expect(validateBaVersionComposition(twoModes(), both, [])).toEqual([])
  })

  it("refuses a pos-capable entry composed into a standard mode", () => {
    const c = twoModes()
    c.moduleKeys = [posEntry.key]
    c.moduleAssignments = [
      { modeKey: "main", sectionKey: "core", moduleKey: posEntry.key },
      { modeKey: "register", sectionKey: "till", moduleKey: posEntry.key },
    ]
    expect(
      validateBaVersionComposition(c, both, []).map((p) => p.problem)
    ).toContain(
      "the catalog entry supports the pos layout but the mode's layout is standard"
    )
  })

  it("refuses a standard-only entry composed into a pos mode", () => {
    const c = twoModes()
    c.moduleKeys = [standardEntry.key]
    c.moduleAssignments = [
      { modeKey: "main", sectionKey: "core", moduleKey: standardEntry.key },
      { modeKey: "register", sectionKey: "till", moduleKey: standardEntry.key },
    ]
    expect(
      validateBaVersionComposition(c, both, []).map((p) => p.problem)
    ).toContain(
      "the catalog entry supports the standard layout but the mode's layout is pos"
    )
  })

  it("a pos mode is never the version's fallback", () => {
    const c = twoModes()
    c.modes = [
      { key: "main", isDefault: false, retired: false, layout: "standard" },
      { key: "register", isDefault: true, retired: false, layout: "pos" },
    ]
    expect(
      validateBaVersionComposition(c, both, []).map((p) => p.problem)
    ).toContain("a pos mode cannot be the fallback")
  })

  it("a composition with no layout still reads as standard and publishes", () => {
    // Stored drafts and hand-built compositions predate the layout input; the
    // column is NOT NULL with a standard default, so absent means standard.
    expect(validateBaVersionComposition(valid())).toEqual([])
  })
})

describe("the pos layout through the real derivation (#624 criterion 1)", () => {
  // The shipped catalog cannot reach the `layouts: ["pos"]` branch:
  // deriveAppModuleCatalog admits only `status === "ga"` modes and POS is
  // `beta`. Passing sources and details is the function's own seam for exactly
  // this, so the branch runs through the real code over the real POS
  // destinations rather than over a hand-built entry that only a test can
  // produce. No shipped catalog data changes.
  const posMode = APP_MODES.find((m) => m.id === "pos")!
  const posSources = posMode.destinations.map((dest) => ({
    layout: posMode.layout,
    dest,
  }))
  const posDetails = Object.fromEntries(
    posMode.destinations.map((dest) => [
      dest.id,
      {
        key: dest.id,
        description: { en: dest.label.en, ar: dest.label.ar },
      },
    ])
  )
  const derived = deriveAppModuleCatalog(posSources, posDetails)
  const posEntry = derived.entries[0]!

  it("derives the pos destinations with a pos layout", () => {
    expect(derived.entries.length).toBe(posMode.destinations.length)
    for (const entry of derived.entries) expect(entry.layouts).toEqual(["pos"])
  })

  it("refuses the derived entry in a standard mode", () => {
    const c: BaVersionComposition = {
      moduleKeys: [posEntry.key],
      modes: [{ key: "main", isDefault: true, retired: false }],
      sections: [{ modeKey: "main", key: "core" }],
      moduleAssignments: [
        { modeKey: "main", sectionKey: "core", moduleKey: posEntry.key },
      ],
      widgetAssignments: [],
    }
    expect(
      validateBaVersionComposition(c, derived.entries, []).map((p) => p.problem)
    ).toContain(
      "the catalog entry supports the pos layout but the mode's layout is standard"
    )
  })

  it("publishes the derived entry in a pos mode", () => {
    const standardEntry = APP_MODULE_CATALOG[0]!
    const c: BaVersionComposition = {
      moduleKeys: [standardEntry.key, posEntry.key],
      modes: [
        { key: "main", isDefault: true, retired: false, layout: "standard" },
        { key: "register", isDefault: false, retired: false, layout: "pos" },
      ],
      sections: [
        { modeKey: "main", key: "core" },
        { modeKey: "register", key: "till" },
      ],
      moduleAssignments: [
        { modeKey: "main", sectionKey: "core", moduleKey: standardEntry.key },
        { modeKey: "register", sectionKey: "till", moduleKey: posEntry.key },
      ],
      widgetAssignments: [],
    }
    expect(
      validateBaVersionComposition(
        c,
        [...APP_MODULE_CATALOG, ...derived.entries],
        []
      )
    ).toEqual([])
  })
})


describe("readiness at publish (#625 criterion 2)", () => {
  // TEST-PLAN §3: "Retired, unready or unsupported entries fail publishing."
  // Readiness is per platform, so only ready-on-neither fails: every widget
  // is mobile-unready today and web-only destinations are legitimate.
  const moduleWith = (ready: { web: boolean; mobile: boolean }) =>
    ({ ...APP_MODULE_CATALOG[0]!, ready }) as AppModuleCatalogEntry
  const widgetWith = (ready: { web: boolean; mobile: boolean }) =>
    ({ ...widget, ready }) as AppWidgetCatalogEntry

  it("refuses a module ready on no platform", () => {
    const entry = moduleWith({ web: false, mobile: false })
    expect(
      validateBaVersionComposition(valid(), [entry], [widget]).map(
        (p) => p.problem
      )
    ).toContain("a catalog module ready on no platform cannot publish")
  })

  it("refuses a widget ready on no platform", () => {
    const entry = widgetWith({ web: false, mobile: false })
    expect(
      validateBaVersionComposition(valid(), undefined, [entry]).map(
        (p) => p.problem
      )
    ).toContain("a catalog widget ready on no platform cannot publish")
  })

  it("still publishes web-only and mobile-only entries", () => {
    for (const ready of [
      { web: true, mobile: false },
      { web: false, mobile: true },
    ]) {
      expect(
        validateBaVersionComposition(valid(), [moduleWith(ready)], [
          widgetWith(ready),
        ])
      ).toEqual([])
    }
  })
})

describe("versioned label translation write maps (#2073)", () => {
  it("accepts an optional labelTranslations map on mode and section upserts", () => {
    const mode = BaModeUpsertSchema.parse({
      key: "main",
      label: { en: "Main", ar: "رئيسي" },
      labelTranslations: { ar: "رئيسي" },
      icon: "mode-main",
      order: 0,
      layout: "standard",
      isDefault: true,
    })
    expect(mode.labelTranslations).toEqual({ ar: "رئيسي" })
    const section = BaSectionUpsertSchema.parse({
      modeKey: "main",
      key: "core",
      label: { en: "Core", ar: "الأساسي" },
      labelTranslations: { ar: "الأساسي" },
      icon: "section-core",
      order: 0,
    })
    expect(section.labelTranslations).toEqual({ ar: "الأساسي" })
    // Older clients omit the map entirely.
    expect(
      BaModeUpsertSchema.parse({
        key: "main",
        label: { en: "Main", ar: "رئيسي" },
        icon: "mode-main",
        order: 0,
        layout: "standard",
      }).labelTranslations
    ).toBeUndefined()
  })
})

import { describe, expect, it } from "vitest"
import { MODULES, type ModuleSpec } from "../modules/registry.js"
import type { PlatformRegistryView } from "./plans.js"
import {
  applyModuleOverrides,
  isKnownModuleKey,
  registryModulePresentation,
  type ModuleOverride,
} from "./module-overrides.js"

const entries = Object.entries(MODULES as Record<string, ModuleSpec>)
const withSidebar = entries.find(([, m]) => m.sidebar)!
const withoutSidebar = entries.find(([, m]) => !m.sidebar)!

const override = (
  o: Partial<ModuleOverride> & { module: string }
): ModuleOverride => ({
  nameEn: null,
  nameAr: null,
  descriptionEn: null,
  descriptionAr: null,
  ...o,
})

const view = (): PlatformRegistryView => ({
  groups: [],
  modules: entries.map(([key]) => {
    const p = registryModulePresentation(key)
    return {
      key,
      product: "core",
      scopable: false,
      name: p.name,
      description: p.description,
      overridden: { name: false, description: false },
      sidebar: null,
      actions: [],
    }
  }),
  platformModules: [],
})

describe("registryModulePresentation", () => {
  it("uses the sidebar label when the module has one", () => {
    const [key, spec] = withSidebar
    expect(registryModulePresentation(key).name).toEqual({
      en: spec.sidebar!.label.en,
      ar: spec.sidebar!.label.ar,
    })
  })

  it("falls back to a readable key and an empty description otherwise", () => {
    const [key] = withoutSidebar
    const p = registryModulePresentation(key)
    expect(p.name.en).toBe(
      key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())
    )
    expect(p.description).toEqual({ en: "", ar: "" })
  })

  it("only recognises registry modules", () => {
    expect(isKnownModuleKey(withSidebar[0])).toBe(true)
    expect(isKnownModuleKey("not_a_module")).toBe(false)
  })
})

describe("applyModuleOverrides", () => {
  it("returns the view untouched when nothing is stored", () => {
    const base = view()
    expect(applyModuleOverrides(base, [])).toBe(base)
  })

  it("renames one language and leaves the other at the registry value", () => {
    const key = withSidebar[0]
    const registry = registryModulePresentation(key)
    const out = applyModuleOverrides(view(), [
      override({ module: key, nameEn: "Products" }),
    ])
    const module = out.modules.find((m) => m.key === key)!
    expect(module.name).toEqual({ en: "Products", ar: registry.name.ar })
    expect(module.overridden).toEqual({ name: true, description: false })
  })

  it("sets a description without touching the name", () => {
    const key = withoutSidebar[0]
    const registry = registryModulePresentation(key)
    const out = applyModuleOverrides(view(), [
      override({
        module: key,
        descriptionEn: "Stocked goods",
        descriptionAr: "بضاعة",
      }),
    ])
    const module = out.modules.find((m) => m.key === key)!
    expect(module.description).toEqual({ en: "Stocked goods", ar: "بضاعة" })
    expect(module.name).toEqual(registry.name)
    expect(module.overridden).toEqual({ name: false, description: true })
  })

  it("map Arabic wins over the legacy column; absent key inherits registry Arabic, not English (#2073)", () => {
    const key = withSidebar[0]
    const registry = registryModulePresentation(key)
    const mapped = applyModuleOverrides(view(), [
      override({
        module: key,
        nameEn: "Products",
        nameAr: "قديم",
        nameTranslations: { ar: "منتجات" },
      }),
    ]).modules.find((m) => m.key === key)!
    expect(mapped.name).toEqual({ en: "Products", ar: "منتجات" })

    // Per-locale inherit: English overridden, no Arabic anywhere -> registry Arabic.
    const inherited = applyModuleOverrides(view(), [
      override({ module: key, nameEn: "Products", nameTranslations: {} }),
    ]).modules.find((m) => m.key === key)!
    expect(inherited.name).toEqual({ en: "Products", ar: registry.name.ar })
    expect(inherited.name.ar).not.toBe("Products")
  })

  it("ignores a row whose module the registry no longer has", () => {
    const out = applyModuleOverrides(view(), [
      override({ module: "retired_module", nameEn: "Gone" }),
    ])
    expect(out.modules.some((m) => m.key === "retired_module")).toBe(false)
    expect(out.modules.every((m) => m.overridden.name === false)).toBe(true)
  })
})

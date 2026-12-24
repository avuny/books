import { describe, expect, it } from "vitest"

import { APP_MODULE_CATALOG } from "../app-catalog/catalog.js"
import { APP_MODES } from "../modes/registry.js"
import { deriveGeneralBusinessComposition } from "./general-business.js"

/**
 * #734: the backfill is tested against the composition an editor would publish, and that composition
 * has to be the one the tenant seed writes. These assertions are the contract between the two: the
 * derivation is a pure function of the code-owned catalog, so it can be pinned here without a database.
 */
describe("General Business composition", () => {
  const composition = deriveGeneralBusinessComposition()
  const catalogKeys = new Set(APP_MODULE_CATALOG.map((m) => m.key))

  it("is not empty and comes from the modes the catalog says are ready", () => {
    expect(composition.length).toBeGreaterThan(0)
    const expected = APP_MODES.filter((m) => m.status === "ga" && m.ready.web)
      .sort((a, b) => a.order - b.order)
      .map((m) => m.id)
    expect(composition.map((m) => m.key)).toEqual(expected)
  })

  it("has exactly one default mode, and it is the first one", () => {
    expect(composition.filter((m) => m.isDefault)).toHaveLength(1)
    expect(composition[0]?.isDefault).toBe(true)
    expect(composition.slice(1).every((m) => !m.isDefault)).toBe(true)
  })

  it("numbers sections from one, in registry order, with no empty section", () => {
    for (const mode of composition) {
      expect(mode.sections.map((s) => s.sortOrder)).toEqual(
        mode.sections.map((_, i) => i + 1)
      )
      for (const section of mode.sections) expect(section.moduleKeys.length).toBeGreaterThan(0)
    }
  })

  it("assigns only catalog keys, once each, within a mode", () => {
    for (const mode of composition) {
      const keys = mode.sections.flatMap((s) => [...s.moduleKeys])
      for (const key of keys) expect(catalogKeys.has(key)).toBe(true)
      expect(new Set(keys).size).toBe(keys.length)
    }
  })

  it("dual-writes every label map from the Arabic label (#2073)", () => {
    for (const mode of composition) {
      expect(mode.labelTranslations).toEqual({ ar: mode.labelAr })
      for (const section of mode.sections)
        expect(section.labelTranslations).toEqual({ ar: section.labelAr })
    }
  })

  it("is stable across calls", () => {
    expect(deriveGeneralBusinessComposition()).toEqual(composition)
  })
})

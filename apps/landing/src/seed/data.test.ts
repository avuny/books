import { describe, expect, it } from "vitest"

import {
  SEED_DEFAULT_SEO,
  SEED_FAQS,
  SEED_FOOTER,
  SEED_HEADER,
  SEED_HOMEPAGE_BLOCKS,
  SEED_INDUSTRIES,
  SEED_INDUSTRIES_AR,
  SEED_MODULES,
  SEED_MODULES_AR,
  SEED_SITE_SETTINGS,
} from "./data"

describe("seed data completeness and en/ar parity", () => {
  it("provides en and ar globals", () => {
    expect(SEED_SITE_SETTINGS.en.siteName).toBeTruthy()
    expect(SEED_SITE_SETTINGS.ar.siteName).toBeTruthy()
    expect(SEED_DEFAULT_SEO.en.defaultTitle).toBeTruthy()
    expect(SEED_DEFAULT_SEO.ar.defaultTitle).toBeTruthy()
    expect(SEED_HEADER.en.navItems.length).toBe(SEED_HEADER.ar.navItems.length)
    expect(SEED_FOOTER.en.columns.length).toBe(SEED_FOOTER.ar.columns.length)
  })

  it("provides 1:1 Arabic translations for every module", () => {
    expect(SEED_MODULES.length).toBeGreaterThanOrEqual(8)
    for (const mod of SEED_MODULES) {
      const ar = SEED_MODULES_AR[mod.key]
      expect(ar, `Missing Arabic translation for module "${mod.key}"`).toBeDefined()
      expect(ar?.name).toBeTruthy()
      expect(ar?.tagline).toBeTruthy()
      expect(ar?.description).toBeTruthy()
    }
  })

  it("provides 1:1 Arabic translations for every industry", () => {
    expect(SEED_INDUSTRIES.length).toBeGreaterThanOrEqual(7)
    for (const ind of SEED_INDUSTRIES) {
      const ar = SEED_INDUSTRIES_AR[ind.key]
      expect(ar, `Missing Arabic translation for industry "${ind.key}"`).toBeDefined()
      expect(ar?.name).toBeTruthy()
      expect(ar?.tagline).toBeTruthy()
      expect(ar?.description).toBeTruthy()
    }
  })

  it("provides en and ar for every FAQ", () => {
    expect(SEED_FAQS.length).toBeGreaterThanOrEqual(5)
    for (const faq of SEED_FAQS) {
      expect(faq.en.question).toBeTruthy()
      expect(faq.en.answer).toBeTruthy()
      expect(faq.ar.question).toBeTruthy()
      expect(faq.ar.answer).toBeTruthy()
    }
  })

  it("provides matching homepage block sequences for en and ar", () => {
    const enTypes = SEED_HOMEPAGE_BLOCKS.en.map((b) => b.blockType)
    const arTypes = SEED_HOMEPAGE_BLOCKS.ar.map((b) => b.blockType)
    expect(enTypes.length).toBeGreaterThanOrEqual(6)
    expect(enTypes).toEqual(arTypes)
  })
})

import { describe, expect, it } from "vitest"
import {
  SITE_BLOCK_DEFAULTS,
  SITE_BLOCK_SCHEMAS,
  SITE_BLOCK_TYPES,
  SiteHrefSchema,
  isSiteBlockType,
  parseSiteBlockData,
} from "./site-blocks.js"

/** A minimal valid document for each block type, so a schema change has to keep a real block parseable. */
const minimal: Record<string, unknown> = {
  hero: {
    headline: { en: "Warehouse to ledger" },
    subheadline: { en: "Stock, purchasing and accounting in one place" },
    primaryCta: { label: { en: "Start" }, target: "/signup" },
    secondaryCta: null,
    mediaId: null,
    badges: [],
  },
  logo_strip: { items: [] },
  feature_grid: {
    heading: { en: "Everything" },
    items: [{ iconKey: "box", title: { en: "Stock" }, text: { en: "Counts that agree" } }],
  },
  module_showcase: {
    heading: { en: "Modules" },
    tabs: [
      {
        moduleKey: "inventory",
        title: { en: "Inventory" },
        text: { en: "Movements, not guesswork" },
        mediaId: null,
        bullets: [{ en: "Batch tracking" }],
      },
    ],
  },
  steps: { heading: { en: "How it works" }, items: [{ title: { en: "Import" }, text: { en: "Bring your items" } }] },
  stats: { items: [{ value: "12,400", label: { en: "Movements posted" }, asOf: "2026-11-30" }] },
  pricing: { heading: { en: "Pricing" }, notes: {}, showIntervalToggle: true, defaultInterval: "month" },
  comparison_table: { heading: { en: "Compare" }, notes: {}, groupOrder: [] },
  faq: { heading: { en: "Questions" }, items: [{ question: { en: "Is there a trial?" }, answer: { en: "Yes, 14 days." } }] },
  testimonial: { items: [{ quote: { en: "It fits how we work" }, name: "A customer", role: {}, mediaId: null }] },
  cta_banner: { headline: { en: "Ready" }, text: {}, cta: { label: { en: "Book" }, target: "https://example.com/demo" } },
  rich_text: {
    blocks: [
      { kind: "paragraph", spans: [{ text: "We keep your data.", bold: false, href: null }] },
      { kind: "bullets", items: [{ spans: [{ text: "Contact us", bold: false, href: "mailto:hello@example.com" }] }] },
    ],
  },
}

describe("landing block schemas (landing spec 3.3)", () => {
  it("covers every block type the spec lists", () => {
    expect([...SITE_BLOCK_TYPES].sort()).toEqual(
      [
        "comparison_table",
        "cta_banner",
        "faq",
        "feature_grid",
        "hero",
        "logo_strip",
        "module_showcase",
        "pricing",
        "rich_text",
        "stats",
        "steps",
        "testimonial",
      ].sort()
    )
    expect(Object.keys(minimal).sort()).toEqual([...SITE_BLOCK_TYPES].sort())
  })

  it("parses a minimal document for every type", () => {
    for (const type of SITE_BLOCK_TYPES) {
      const result = parseSiteBlockData(type, minimal[type])
      expect({ type, ok: result.ok, issues: result.ok ? [] : result.issues }).toEqual({
        type,
        ok: true,
        issues: [],
      })
    }
  })

  it("has a blank document that every type accepts, so adding a block always works", () => {
    for (const type of SITE_BLOCK_TYPES) {
      const result = parseSiteBlockData(type, SITE_BLOCK_DEFAULTS[type])
      expect({ type, ok: result.ok, issues: result.ok ? [] : result.issues }).toEqual({
        type,
        ok: true,
        issues: [],
      })
    }
  })

  it("refuses an unknown key in every type, so nothing unreviewed can be stored", () => {
    for (const type of SITE_BLOCK_TYPES) {
      const withExtra = { ...(minimal[type] as Record<string, unknown>), surprise: true }
      expect(parseSiteBlockData(type, withExtra).ok).toBe(false)
    }
  })

  it("keeps a hand-typed price out of the pricing block (LR5)", () => {
    const priced = {
      heading: { en: "Pricing" },
      notes: {},
      showIntervalToggle: true,
      defaultInterval: "month",
      price: 499,
      currency: "EGP",
    }
    const result = parseSiteBlockData("pricing", priced)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.issues.join(" ")).toMatch(/price/)
    }
  })

  it("requires a dated figure for stats", () => {
    expect(
      parseSiteBlockData("stats", { items: [{ value: "99.9%", label: { en: "Uptime" } }] }).ok
    ).toBe(false)
    expect(
      parseSiteBlockData("stats", {
        items: [{ value: "99.9%", label: { en: "Uptime" }, asOf: "30-11-2026" }],
      }).ok
    ).toBe(false)
  })

  it("refuses an unknown block type by name instead of throwing", () => {
    const result = parseSiteBlockData("carousel", {})
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.issues[0]).toContain("carousel")
    expect(isSiteBlockType("hero")).toBe(true)
    expect(isSiteBlockType("toString")).toBe(false)
    expect(isSiteBlockType("carousel")).toBe(false)
  })

  it("accepts only safe link shapes", () => {
    for (const ok of ["/pricing", "#faq", "https://avuny.com/x", "mailto:a@b.co", "tel:+201559977969"]) {
      expect(SiteHrefSchema.safeParse(ok).success).toBe(true)
    }
    for (const bad of ["javascript:alert(1)", "http://avuny.com", "pricing", "//evil.example", ""]) {
      expect(SiteHrefSchema.safeParse(bad).success).toBe(false)
    }
  })

  it("stores rich text as structure, never as markup", () => {
    expect(
      parseSiteBlockData("rich_text", {
        blocks: [{ kind: "paragraph", spans: [{ text: "<script>alert(1)</script>", bold: false, href: null }] }],
      }).ok
    ).toBe(true)
    expect(
      parseSiteBlockData("rich_text", {
        blocks: [{ kind: "heading", spans: [] }],
      }).ok
    ).toBe(false)
    expect(
      parseSiteBlockData("rich_text", {
        blocks: [{ kind: "paragraph", spans: [{ text: "x", bold: false, href: "javascript:alert(1)" }] }],
      }).ok
    ).toBe(false)
  })

  it("keeps each schema's inferred type distinct from its neighbours", () => {
    // A hero document is not a valid cta_banner and vice versa: the registry is a real discriminator.
    expect(parseSiteBlockData("cta_banner", minimal.hero).ok).toBe(false)
    expect(parseSiteBlockData("hero", minimal.cta_banner).ok).toBe(false)
    expect(SITE_BLOCK_SCHEMAS.hero.safeParse(minimal.hero).success).toBe(true)
  })
})

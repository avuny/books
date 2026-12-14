import { describe, expect, it } from "vitest"
import { projectPlans, projectSiteSnapshot, projectVersion, resolveLocalized } from "./site-public.js"
import type { PublishedSite } from "./site-public.js"
import type { SiteSnapshot } from "./site-snapshot.js"

const snapshot: SiteSnapshot = {
  version: 1,
  pages: [
    {
      key: "home",
      slug: { en: "/", ar: "/ar" },
      seo: { title: { en: "Avuny", ar: "أفوني" }, description: { en: "Ledger", ar: "دفاتر" } },
      blocks: [
        {
          type: "hero",
          position: 0,
          isVisible: true,
          data: {
            headline: { en: "Stock that agrees", ar: "مخزون متطابق" },
            badges: [{ label: { en: "New", ar: "جديد" } }],
            mediaId: "m1",
          },
        },
      ],
    },
  ],
  settings: { nav: { items: [{ label: { en: "Pricing", ar: "الأسعار" } }] } },
  media: {
    m1: { path: "site/hero.png", width: 1200, height: 600, alt: { en: "Warehouse", ar: "مخزن" } },
  },
  plans: [
    {
      code: "pro",
      name: "Pro",
      tagline: { en: "For growing shops", ar: "للمتاجر النامية" },
      badge: null,
      isHighlighted: true,
      ctaLabel: { en: "Start", ar: "ابدأ" },
      ctaTarget: "/signup",
      bullets: [{ key: "inventory.stock_movements", label: { en: "Movements", ar: "الحركات" } }],
      prices: [{ currency: "EGP", interval: "month", amountMinor: 49900 }],
    },
  ],
  matrix: [
    { catalogKey: "inventory.stock_movements", group: "inventory", position: 0, label: { en: "Movements", ar: "الحركات" } },
  ],
}

const published: PublishedSite = {
  snapshot,
  contentHash: "a".repeat(64),
  publishedAt: new Date("2026-12-07T06:00:00.000Z"),
}

describe("public site projection (A8-03)", () => {
  it("resolves every localized value to the requested locale", () => {
    const en = projectSiteSnapshot(published, "en")
    const ar = projectSiteSnapshot(published, "ar")

    expect(en.pages[0]!.slug).toBe("/")
    expect(ar.pages[0]!.slug).toBe("/ar")
    expect(en.pages[0]!.blocks[0]!.data).toMatchObject({
      headline: "Stock that agrees",
      badges: [{ label: "New" }],
      mediaId: "m1",
    })
    expect(ar.pages[0]!.blocks[0]!.data).toMatchObject({
      headline: "مخزون متطابق",
      badges: [{ label: "جديد" }],
    })
    expect(en.settings).toMatchObject({ nav: { items: [{ label: "Pricing" }] } })
    expect(ar.matrix[0]!.label).toBe("الحركات")
    expect(ar.plans[0]!.tagline).toBe("للمتاجر النامية")
    expect(ar.plans[0]!.bullets[0]!.label).toBe("الحركات")
    expect(ar.media.m1!.alt).toBe("مخزن")
  })

  it("keeps non-localized values untouched and falls back to English", () => {
    expect(resolveLocalized({ count: 3, nested: { en: "x" } }, "ar")).toEqual({
      count: 3,
      nested: "x",
    })
    expect(resolveLocalized({ ar: "عربي" }, "en")).toBe("عربي")
  })

  it("carries the hash, the publish time and a media url only when a base is configured", () => {
    const withoutBase = projectSiteSnapshot(published, "en")
    expect(withoutBase.contentHash).toBe("a".repeat(64))
    expect(withoutBase.publishedAt).toBe("2026-12-07T06:00:00.000Z")
    expect(withoutBase.media.m1!.url).toBeNull()
    expect(withoutBase.media.m1!.path).toBe("site/hero.png")

    const withBase = projectSiteSnapshot(published, "en", "https://media.example.com/")
    expect(withBase.media.m1!.url).toBe("https://media.example.com/site/hero.png")
  })

  it("answers the plans and version documents from the same snapshot", () => {
    const plans = projectPlans(published, "en")
    expect(plans.locale).toBe("en")
    expect(plans.contentHash).toBe("a".repeat(64))
    expect(plans.plans.map((plan) => plan.code)).toEqual(["pro"])
    expect(plans.plans[0]!.prices[0]).toEqual({
      currency: "EGP",
      interval: "month",
      amountMinor: 49900,
    })

    expect(projectVersion(published)).toEqual({
      contentHash: "a".repeat(64),
      publishedAt: "2026-12-07T06:00:00.000Z",
      snapshotVersion: 1,
    })
  })
})

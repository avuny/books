import { describe, expect, it } from "vitest"
import {
  buildSiteSnapshot,
  canonicalSnapshotJson,
  hashSnapshot,
  type BuildSnapshotInput,
} from "./site-snapshot.js"

const input = (): BuildSnapshotInput => ({
  pages: [
    {
      key: "home",
      status: "published",
      slug: { en: "/", ar: "/ar" },
      seo: null,
      blocks: [
        { type: "faq", position: 1, isVisible: true, data: { heading: { en: "Q" } } },
        { type: "hero", position: 0, isVisible: true, data: { headline: { en: "Hi" } } },
      ],
    },
    {
      key: "old",
      status: "archived",
      slug: { en: "/old" },
      seo: null,
      blocks: [],
    },
  ],
  settings: [{ key: "nav", data: { items: [] } }],
  media: [
    {
      id: "m1",
      r2Key: "site/hero.webp",
      width: 1200,
      height: 800,
      alt: { en: "A warehouse", ar: "مستودع" },
    },
  ],
  plans: [
    {
      code: "pro",
      name: "Pro",
      tagline: { en: "For growing teams" },
      badge: null,
      isHighlighted: true,
      ctaLabel: { en: "Choose Pro" },
      ctaTarget: "/signup?plan=pro",
      bullets: ["inventory.stock_movements", "ghost.key"],
      prices: [{ currency: "EGP", interval: "month", amountMinor: 49900 }],
    },
  ],
  catalogLabels: new Map([
    ["inventory.stock_movements", { en: "Stock movements", ar: "حركات المخزون" }],
  ]),
  matrix: [
    { catalogKey: "inventory.stock_movements", group: "inventory", position: 0, isPublic: true },
    { catalogKey: "crm.leads", group: "crm", position: 1, isPublic: false },
  ],
})

describe("site snapshot assembly (A8-03 step 1)", () => {
  it("orders pages and blocks and leaves archived pages out", () => {
    const { snapshot } = buildSiteSnapshot(input())
    expect(snapshot.pages.map((p) => p.key)).toEqual(["home"])
    expect(snapshot.pages[0]!.blocks.map((b) => b.type)).toEqual(["hero", "faq"])
  })

  it("keeps media as a path, so the public hostname stays a deploy setting", () => {
    const { snapshot } = buildSiteSnapshot(input())
    expect(snapshot.media.m1).toEqual({
      path: "site/hero.webp",
      width: 1200,
      height: 800,
      alt: { en: "A warehouse", ar: "مستودع" },
    })
  })

  it("resolves catalog labels and hides non-public matrix rows", () => {
    const { snapshot } = buildSiteSnapshot(input())
    expect(snapshot.matrix).toEqual([
      {
        catalogKey: "inventory.stock_movements",
        group: "inventory",
        position: 0,
        label: { en: "Stock movements", ar: "حركات المخزون" },
      },
    ])
    expect(snapshot.plans[0]!.bullets).toEqual([
      { key: "inventory.stock_movements", label: { en: "Stock movements", ar: "حركات المخزون" } },
      { key: "ghost.key", label: {} },
    ])
  })

  it("hashes the same content the same way, whatever the key order", () => {
    const first = buildSiteSnapshot(input())
    const shuffled = input()
    shuffled.settings = [{ key: "nav", data: { items: [] } }]
    shuffled.pages = [...shuffled.pages].reverse()
    const second = buildSiteSnapshot(shuffled)
    expect(second.hash).toBe(first.hash)
    expect(first.hash).toMatch(/^[0-9a-f]{64}$/)
  })

  it("changes the hash when the content changes", () => {
    const base = buildSiteSnapshot(input())
    const edited = input()
    edited.pages[0]!.blocks[1]!.data = { heading: { en: "Q", ar: "س" } }
    expect(buildSiteSnapshot(edited).hash).not.toBe(base.hash)
  })

  it("orders plans and their prices before hashing, so caller order cannot change the hash", () => {
    const withPlans = (reversed: boolean): BuildSnapshotInput => {
      const base = input()
      const starter = {
        code: "starter",
        name: "Starter",
        tagline: null,
        badge: null,
        isHighlighted: false,
        ctaLabel: null,
        ctaTarget: null,
        bullets: [],
        prices: [
          { currency: "EGP", interval: "month", amountMinor: 9900 },
          { currency: "USD", interval: "month", amountMinor: 500 },
        ],
      }
      const pro = {
        ...base.plans[0]!,
        prices: [
          { currency: "EGP", interval: "month", amountMinor: 49900 },
          { currency: "USD", interval: "year", amountMinor: 199000 },
        ],
      }
      base.plans = reversed
        ? [
            { ...starter, prices: [...starter.prices].reverse() },
            { ...pro, prices: [...pro.prices].reverse() },
          ]
        : [pro, starter]
      return base
    }

    const first = buildSiteSnapshot(withPlans(false))
    const second = buildSiteSnapshot(withPlans(true))

    // The snapshot itself is ordered, not only the hash: the reader renders this list as it stands.
    expect(second.snapshot.plans.map((plan) => plan.code)).toEqual(["pro", "starter"])
    expect(
      second.snapshot.plans.map((plan) =>
        plan.prices.map((price) => price.currency + ":" + price.interval)
      )
    ).toEqual([
      ["EGP:month", "USD:year"],
      ["EGP:month", "USD:month"],
    ])
    expect(second.hash).toBe(first.hash)
  })

  it("writes the canonical document with sorted keys and no undefined values", () => {
    const { snapshot } = buildSiteSnapshot(input())
    const json = canonicalSnapshotJson(snapshot)
    expect(json).not.toContain("undefined")
    expect(json.indexOf('"media"')).toBeLessThan(json.indexOf('"pages"'))
    expect(hashSnapshot(snapshot)).toHaveLength(64)
  })
})

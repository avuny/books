import { describe, expect, it } from "vitest"
import {
  SITE_SNAPSHOT_MAX_BYTES,
  validateSiteCandidate,
} from "./site-publish.js"

const page = (overrides: Record<string, unknown> = {}) => ({
  key: "home",
  slug: { en: "/", ar: "/ar" },
  blocks: [],
  ...overrides,
})

/** `/signup` exists so the hero's CTA in the fixtures resolves; LR3 has its own test below. */
const signupPage = {
  key: "signup",
  slug: { en: "/signup", ar: "/ar/signup" },
  blocks: [],
}

const base = {
  pages: [page(), signupPage],
  media: [],
  matrixCatalogKeys: [],
  knownCatalogKeys: new Set<string>(),
}

const heroBlock = (data: Record<string, unknown>) => ({
  id: "b1",
  type: "hero",
  isVisible: true,
  data: {
    headline: { en: "Headline", ar: "عنوان" },
    subheadline: { en: "Sub", ar: "فرعي" },
    primaryCta: { label: { en: "Start", ar: "ابدأ" }, target: "/signup" },
    secondaryCta: null,
    mediaId: null,
    badges: [],
    ...data,
  },
})

describe("publish validation (LR1 to LR6, first cut)", () => {
  it("passes a complete page", () => {
    expect(validateSiteCandidate(base)).toEqual([])
  })

  it("LR1: reports a missing locale per field, not per block", () => {
    const issues = validateSiteCandidate({
      ...base,
      pages: [
        page({
          blocks: [
            heroBlock({
              headline: { en: "Headline" },
              subheadline: { en: "Sub", ar: "" },
            }),
          ],
        }),
        signupPage,
      ],
    })
    expect(issues.map((i) => [i.rule, i.path])).toEqual([
      ["LR1", "pages.home.blocks[0].headline.ar"],
      ["LR1", "pages.home.blocks[0].subheadline.ar"],
    ])
  })

  it("LR1: a page needs a slug in every locale", () => {
    const issues = validateSiteCandidate({
      ...base,
      pages: [page({ slug: { en: "/" } }), signupPage],
    })
    expect(issues).toEqual([
      expect.objectContaining({ rule: "LR1", path: "pages.home.slug.ar" }),
    ])
  })

  it("LR2: an image must exist and carry alt text in both locales", () => {
    const missing = validateSiteCandidate({
      ...base,
      pages: [
        page({
          blocks: [
            heroBlock({ mediaId: "00000000-0000-4000-8000-000000000001" }),
          ],
        }),
        signupPage,
      ],
    })
    expect(missing.map((i) => i.rule)).toEqual(["LR2"])

    const noAlt = validateSiteCandidate({
      ...base,
      pages: [
        page({
          blocks: [
            heroBlock({ mediaId: "00000000-0000-4000-8000-000000000001" }),
          ],
        }),
        signupPage,
      ],
      media: [
        {
          id: "00000000-0000-4000-8000-000000000001",
          alt: { en: "A warehouse" },
        },
      ],
    })
    expect(noAlt.map((i) => i.path)).toEqual(["pages.home.blocks[0].mediaId"])
    expect(noAlt[0]!.message).toContain("ar")

    const complete = validateSiteCandidate({
      ...base,
      pages: [
        page({
          blocks: [
            heroBlock({ mediaId: "00000000-0000-4000-8000-000000000001" }),
          ],
        }),
        signupPage,
      ],
      media: [
        {
          id: "00000000-0000-4000-8000-000000000001",
          alt: { en: "A warehouse", ar: "مستودع" },
        },
      ],
    })
    expect(complete).toEqual([])
  })

  it("LR3: an internal link must land on a page of the site", () => {
    const issues = validateSiteCandidate({
      ...base,
      pages: [
        page({
          blocks: [
            heroBlock({
              primaryCta: {
                label: { en: "Go", ar: "اذهب" },
                target: "/nowhere",
              },
            }),
          ],
        }),
        page({ key: "pricing", slug: { en: "/pricing", ar: "/ar/pricing" } }),
      ],
    })
    expect(issues).toEqual([
      expect.objectContaining({
        rule: "LR3",
        path: "pages.home.blocks[0].primaryCta.target",
      }),
    ])
  })

  it("LR3: an Arabic slug is a page of the site too", () => {
    const issues = validateSiteCandidate({
      ...base,
      pages: [
        page({
          blocks: [
            heroBlock({
              primaryCta: {
                label: { en: "Go", ar: "اذهب" },
                target: "/ar/pricing",
              },
            }),
          ],
        }),
        page({ key: "pricing", slug: { en: "/pricing", ar: "/ar/pricing" } }),
      ],
    })
    expect(issues).toEqual([])
  })

  it("LR6: counts the settings document and the matrix, not the pages alone", () => {
    const big = "x".repeat(SITE_SNAPSHOT_MAX_BYTES)
    const pagesOnly = validateSiteCandidate({ ...base })
    expect(pagesOnly).toEqual([])

    const withSettings = validateSiteCandidate({
      ...base,
      settings: { notice: big },
    })
    expect(withSettings).toEqual([
      expect.objectContaining({ rule: "LR6", path: "pages" }),
    ])

    const withMatrix = validateSiteCandidate({
      ...base,
      matrixRows: [{ note: big }],
    })
    expect(withMatrix).toEqual([
      expect.objectContaining({ rule: "LR6", path: "pages" }),
    ])
  })

  it("LR4: a matrix row must point at a known public catalog key", () => {
    const issues = validateSiteCandidate({
      ...base,
      matrixCatalogKeys: ["inventory.stock_movements", "crm.nope"],
      knownCatalogKeys: new Set(["inventory.stock_movements"]),
    })
    expect(issues).toEqual([
      expect.objectContaining({ rule: "LR4", path: "matrix[1]" }),
    ])
  })

  it("LR6: refuses an unknown block type and a document that does not match its schema", () => {
    const unknown = validateSiteCandidate({
      ...base,
      pages: [
        page({
          blocks: [{ id: "b", type: "carousel", isVisible: true, data: {} }],
        }),
      ],
    })
    expect(unknown[0]).toMatchObject({ rule: "LR6" })

    const wrongShape = validateSiteCandidate({
      ...base,
      pages: [
        page({
          blocks: [
            {
              id: "b",
              type: "hero",
              isVisible: true,
              data: { headline: { en: "x" } },
            },
          ],
        }),
      ],
    })
    expect(wrongShape[0]).toMatchObject({ rule: "LR6" })
  })

  it("checks only the locales the site has enabled", () => {
    const issues = validateSiteCandidate({
      ...base,
      locales: ["en"],
      pages: [
        page({
          slug: { en: "/" },
          blocks: [
            heroBlock({
              headline: { en: "Headline" },
              subheadline: { en: "Sub" },
            }),
          ],
        }),
        signupPage,
      ],
    })
    expect(issues).toEqual([])
  })
})

describe("LR8: plan marketing bullets", () => {
  const withPlan = (bullets: string[], entitlementKeys: string[]) => ({
    ...base,
    plans: [{ code: "pro", entitlementKeys, bullets }],
  })

  it("passes a bullet the plan includes", () => {
    expect(
      validateSiteCandidate(
        withPlan(["module.inventory"], ["module.inventory", "limit.members"])
      )
    ).toEqual([])
  })

  it("reports a bullet the plan does not include, naming where it is", () => {
    const issues = validateSiteCandidate(
      withPlan(["module.inventory", "module.hr_core"], ["module.inventory"])
    )
    expect(issues.map((i) => [i.rule, i.path])).toEqual([
      ["LR8", "plans.pro.bullets[1]"],
    ])
  })
})

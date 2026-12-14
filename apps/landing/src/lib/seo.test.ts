import { describe, expect, it } from "vitest"

import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildOrganizationJsonLd,
  buildPageMetadata,
  buildSoftwareApplicationJsonLd,
} from "./seo"

const DEFAULTS = {
  titleTemplate: "%s | Avuny",
  defaultTitle: "Avuny — One platform. Every industry.",
  defaultDescription: "A modular, multi-industry business platform.",
  organizationName: "Avuny",
}

describe("SEO builders", () => {
  it("buildPageMetadata: applies seo overrides", () => {
    const md = buildPageMetadata({
      locale: "en",
      seo: { title: "Custom Title", description: "Custom desc" },
      defaults: DEFAULTS,
      slugPath: "modules",
    })
    expect(md.title).toBe("Custom Title")
    expect(md.description).toBe("Custom desc")
  })

  it("buildPageMetadata: falls back to defaults", () => {
    const md = buildPageMetadata({ locale: "ar", defaults: DEFAULTS })
    expect(md.title).toBe(DEFAULTS.defaultTitle)
    expect((md.alternates as { canonical?: string }).canonical).toContain("/ar")
  })

  it("buildPageMetadata: noIndex sets robots correctly", () => {
    const md = buildPageMetadata({ locale: "en", seo: { noIndex: true }, defaults: DEFAULTS })
    expect((md.robots as { index?: boolean }).index).toBe(false)
  })

  it("buildFaqJsonLd: empty list returns null", () => {
    expect(buildFaqJsonLd([])).toBeNull()
  })

  it("buildFaqJsonLd: creates correct schema", () => {
    const jld = buildFaqJsonLd([{ question: "Q?", answer: "A." }])
    expect(jld?.["@type"]).toBe("FAQPage")
    expect((jld?.mainEntity as unknown[])[0]).toMatchObject({ "@type": "Question", name: "Q?" })
  })

  it("buildBreadcrumbJsonLd: positions are 1-indexed", () => {
    const jld = buildBreadcrumbJsonLd([
      { name: "Home", href: "/en" },
      { name: "Modules", href: "/en/modules" },
    ])
    const items = jld.itemListElement as Array<{ position: number }>
    expect(items[0]!.position).toBe(1)
    expect(items[1]!.position).toBe(2)
  })

  it("buildOrganizationJsonLd: includes org name", () => {
    const jld = buildOrganizationJsonLd(DEFAULTS)
    expect(jld.name).toBe("Avuny")
    expect(jld["@type"]).toBe("Organization")
  })

  it("buildSoftwareApplicationJsonLd: correct type", () => {
    const jld = buildSoftwareApplicationJsonLd(DEFAULTS)
    expect(jld["@type"]).toBe("SoftwareApplication")
  })
})

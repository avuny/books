import { describe, expect, it } from "vitest"
import {
  SITE_SETTINGS_DEFAULTS,
  SITE_SETTINGS_VERSION,
  SiteSettingsDocumentSchema,
} from "./site-settings.js"

describe("the platform-site settings document", () => {
  it("accepts the defaults, so a fresh install has something to open", () => {
    expect(SiteSettingsDocumentSchema.safeParse(SITE_SETTINGS_DEFAULTS).success).toBe(true)
  })

  it("carries its own version rather than relying on the row", () => {
    expect(SITE_SETTINGS_DEFAULTS.version).toBe(SITE_SETTINGS_VERSION)
    expect(
      SiteSettingsDocumentSchema.safeParse({ ...SITE_SETTINGS_DEFAULTS, version: 2 }).success
    ).toBe(false)
  })

  it("refuses a key the contract does not define", () => {
    const result = SiteSettingsDocumentSchema.safeParse({
      ...SITE_SETTINGS_DEFAULTS,
      analyticsKey: "abc",
    })
    expect(result.success).toBe(false)
  })

  it("refuses a navigation item without a target and a social link that is not a URL", () => {
    expect(
      SiteSettingsDocumentSchema.safeParse({
        ...SITE_SETTINGS_DEFAULTS,
        navigation: [{ label: { en: "Pricing" } }],
      }).success
    ).toBe(false)

    expect(
      SiteSettingsDocumentSchema.safeParse({
        ...SITE_SETTINGS_DEFAULTS,
        social: [{ platform: "x", url: "not-a-url" }],
      }).success
    ).toBe(false)
  })

  it("accepts an empty localized string, because a draft may be half translated", () => {
    const result = SiteSettingsDocumentSchema.safeParse({
      ...SITE_SETTINGS_DEFAULTS,
      brand: { name: { en: "Avuny" }, tagline: {} },
    })
    expect(result.success).toBe(true)
  })
})

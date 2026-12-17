import { describe, expect, it } from "vitest"

import { formatMinor } from "./labels"

describe("formatMinor", () => {
  it("formats minor units as currency", () => {
    expect(formatMinor("42000", "USD", "en-US")).toBe("$420.00")
    expect(formatMinor(null, "USD", "en-US")).toBe("—")
  })

  it("renders the bare symbol in Arabic, not the Latin disambiguator", () => {
    const ar = formatMinor("42000", "USD", "ar")
    expect(ar).toContain("$")
    expect(ar).not.toContain("US$")
    expect(formatMinor("42000", "GBP", "ar")).not.toContain("UK£")
    // Arabic-script symbols are Intl's and stay untouched.
    expect(formatMinor("42000", "EGP", "ar")).toContain("ج.م.")
  })
})

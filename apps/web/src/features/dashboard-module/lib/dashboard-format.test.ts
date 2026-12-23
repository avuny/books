import { describe, expect, it } from "vitest"
import { formatDashboardChange, formatDashboardMoney, formatDateOnly } from "./dashboard-format"

describe("dashboard exact display values", () => {
  it("keeps amounts above Number.MAX_SAFE_INTEGER exact", () => {
    expect(formatDashboardMoney("9007199254740993123", "USD", "en")).toBe(
      "$90,071,992,547,409,931.23"
    )
  })
  it("formats currencies with zero and three minor digits", () => {
    expect(formatDashboardMoney("1234", "JPY", "en")).toContain("1,234")
    expect(formatDashboardMoney("1234", "KWD", "en")).toContain("1.234")
  })
  it("keeps negative sub-unit signs and Latin digits in Arabic", () => {
    expect(formatDashboardMoney("-1", "USD", "en")).toBe("-$0.01")
    const ar = formatDashboardMoney("12345", "USD", "ar")
    expect(ar).toContain("123.45")
    expect(ar).not.toMatch(/[٠-٩]/)
  })
  it("renders the bare symbol in Arabic, not the Latin disambiguator", () => {
    const ar = formatDashboardMoney("42000", "USD", "ar")
    expect(ar).toContain("420.00")
    expect(ar).toContain("$")
    expect(ar).not.toContain("US$")
    expect(formatDashboardMoney("42000", "GBP", "ar")).not.toContain("UK£")
    // Arabic-script symbols are Intl's and stay untouched.
    expect(formatDashboardMoney("42000", "EGP", "ar")).toContain("ج.م.")
  })
  it("shows no invented percentage for a zero base", () => {
    expect(formatDashboardChange(null)).toBeNull()
    expect(formatDashboardChange("-401")).toBe("-4.01%")
    expect(formatDashboardChange("15000")).toBe("+150.00%")
    expect(formatDashboardChange("0")).toBe("0.00%")
  })
  it("rejects malformed money instead of turning it into zero", () => {
    expect(() => formatDashboardMoney("1.23", "USD", "en")).toThrow()
  })
  it("formats a document date in the interface language, not the runtime default (#1256)", () => {
    expect(formatDateOnly("2026-12-10", "en")).toBe("Dec 10, 2026")
    const ar = formatDateOnly("2026-12-10", "ar")
    expect(ar).not.toContain("Dec")
    expect(ar).toContain("2026")
    // A date-only value is parsed as UTC midnight, so the calendar day cannot shift with the viewer.
    expect(formatDateOnly("2026-01-01", "en")).toBe("Jan 1, 2026")
    expect(formatDateOnly("not-a-date", "en")).toBe("not-a-date")
  })
})

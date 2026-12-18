import { describe, expect, it } from "vitest"
import { formatDateOnly, formatDateTime } from "./format-date"

describe("formatDateOnly (#1256)", () => {
  it("renders a raw ISO document date in English, not verbatim", () => {
    const got = formatDateOnly("2026-12-09T00:00:00.000Z", "en")
    expect(got).toBe("Dec 9, 2026")
    expect(got).not.toContain("T00:00:00")
  })

  it("follows the interface language in Arabic", () => {
    const got = formatDateOnly("2026-12-09", "ar")
    expect(got).not.toBe("2026-12-09")
    expect(got).not.toContain("Dec")
    expect(got).toContain("2026")
  })

  it("keeps the calendar day in UTC, so it never slips a day west of UTC", () => {
    expect(formatDateOnly("2026-12-09T00:00:00.000Z", "en-GB")).toBe(
      formatDateOnly("2026-12-09", "en-GB")
    )
  })

  it("says nothing rather than printing null", () => {
    expect(formatDateOnly(null, "en")).toBe("\u2014")
    expect(formatDateOnly(undefined, "ar")).toBe("\u2014")
  })

  it("returns the input when it is not a date at all", () => {
    expect(formatDateOnly("not a date", "en")).toBe("not a date")
  })

  it("formats a true instant in the interface locale too (#1262)", () => {
    const instant = "2026-12-10T09:30:00.000Z"
    const ar = formatDateTime(instant, "ar")
    const en = formatDateTime(instant, "en-US")
    expect(en).toContain("Dec")
    expect(ar).not.toContain("Dec")
    expect(formatDateTime(null, "ar")).toBe("\u2014")
    expect(formatDateTime("not a date", "ar")).toBe("not a date")
  })
})

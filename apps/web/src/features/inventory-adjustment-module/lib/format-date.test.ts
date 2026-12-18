import { describe, expect, it } from "vitest"
import { formatDateOnly } from "./format-date"

describe("formatDateOnly (#1135)", () => {
  it("renders a date-only field as a date, not an instant", () => {
    const got = formatDateOnly("2026-12-08T00:00:00.000Z", "en-GB")
    expect(got).not.toContain("T00:00:00")
    expect(got).toContain("2026")
    expect(got).toContain("8")
  })

  it("keeps the calendar day in UTC, so it never slips a day west of UTC", () => {
    expect(formatDateOnly("2026-12-08T00:00:00.000Z", "en-GB")).toBe(
      formatDateOnly("2026-12-08", "en-GB")
    )
  })

  it("passes a plain date through the same way", () => {
    expect(formatDateOnly("2026-11-20", "en-GB")).toContain("2026")
  })

  it("follows the interface locale it is given (#1262)", () => {
    const ar = formatDateOnly("2026-12-10", "ar")
    const en = formatDateOnly("2026-12-10", "en-US")
    expect(en).toContain("Dec")
    // The Arabic rendering is the Intl "ar" medium date, with no English
    // month name left in it — the defect was "Dec 10, 2026" under Arabic.
    expect(ar).toBe(
      new Intl.DateTimeFormat("ar", {
        timeZone: "UTC",
        dateStyle: "medium",
      }).format(new Date(Date.UTC(2026, 11, 10)))
    )
    expect(ar).not.toContain("Dec")
  })

  it("says nothing rather than printing null", () => {
    expect(formatDateOnly(null)).toBe("\u2014")
    expect(formatDateOnly(undefined)).toBe("\u2014")
  })

  it("returns the input when it is not a date at all", () => {
    expect(formatDateOnly("not a date")).toBe("not a date")
  })
})

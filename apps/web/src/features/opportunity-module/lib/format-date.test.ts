import { describe, expect, it } from "vitest"

import { formatDateOnly } from "./format-date.js"

describe("formatDateOnly", () => {
  it("formats a date-only string in the viewer locale", () => {
    expect(formatDateOnly("2026-12-31", "en")).toBe("Dec 31, 2026")
  })

  it("does not shift the day with the timezone", () => {
    // UTC midnight; in America/New_York (UTC-5) a naive parse would show
    // Dec 30. timeZone: "UTC" keeps Dec 31.
    expect(formatDateOnly("2026-12-31", "en-US")).toBe("Dec 31, 2026")
  })

  it("returns the input unchanged when it cannot be parsed", () => {
    expect(formatDateOnly("not-a-date", "en")).toBe("not-a-date")
  })
})

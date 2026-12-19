import { describe, expect, it } from "vitest"

import { formatLocalDate } from "./self-service-format.js"

describe("formatLocalDate (#1430)", () => {
  it("renders a plain YYYY-MM-DD date as a human date, never raw ISO", () => {
    const out = formatLocalDate("2026-12-20", "en")
    expect(out).toContain("2026")
    expect(out).toContain("20")
    expect(out).not.toContain("T00:00")
  })

  it("renders a timestamp as a human date", () => {
    expect(formatLocalDate("2026-12-20T00:00:00.000Z", "en")).not.toContain(
      "T00:00"
    )
  })

  it("keeps null as an em dash", () => {
    expect(formatLocalDate(null, "en")).toBe("—")
  })
})

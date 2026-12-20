import { describe, expect, it } from "vitest"

import { formatDateColumn } from "./date-column.js"

describe("formatDateColumn (#1351)", () => {
  it("formats a driver Date as a plain YYYY-MM-DD string", () => {
    expect(formatDateColumn(new Date("2026-01-01T00:00:00.000Z"))).toBe(
      "2026-01-01"
    )
  })

  it("passes a plain date string through unchanged", () => {
    expect(formatDateColumn("2026-12-31")).toBe("2026-12-31")
  })

  it("keeps the date part of a timestamp string", () => {
    expect(formatDateColumn("2026-12-20T00:00:00.000Z")).toBe("2026-12-20")
  })

  it("keeps null null", () => {
    expect(formatDateColumn(null)).toBeNull()
  })
})

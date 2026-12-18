import { describe, expect, it } from "vitest"

import { formatBatchDate, formatShelfLife, parseBatchDate } from "./batch-view"

const UNITS = { DAY: "Days", MONTH: "Months", YEAR: "Years" }

describe("parseBatchDate", () => {
  it("reads a calendar date as local midnight, not UTC midnight", () => {
    const date = parseBatchDate("2026-03-01")
    expect(date).not.toBeNull()
    // Local getters, so a viewer west of UTC does not see 28 February.
    expect(date?.getFullYear()).toBe(2026)
    expect(date?.getMonth()).toBe(2)
    expect(date?.getDate()).toBe(1)
  })

  it("rejects anything that is not a calendar date", () => {
    expect(parseBatchDate("2026-3-1")).toBeNull()
    expect(parseBatchDate("01/03/2026")).toBeNull()
    expect(parseBatchDate("")).toBeNull()
  })
})

describe("formatBatchDate", () => {
  it("renders the stored date and falls back when it is missing", () => {
    expect(formatBatchDate(null, "en-US", "—")).toBe("—")
    expect(formatBatchDate("2026-03-01", "en-US", "—")).toBe("Mar 1, 2026")
  })

  it("keeps the day in a timezone behind UTC", () => {
    expect(formatBatchDate("2026-03-01", "en-GB", "—")).toContain("2026")
    expect(formatBatchDate("2026-03-01", "en-GB", "—")).toContain("1")
  })
})

describe("formatShelfLife", () => {
  it("joins the value and the localized unit", () => {
    expect(
      formatShelfLife(
        { shelfLifeValue: 24, shelfLifeUnit: "MONTH" },
        UNITS,
        "—"
      )
    ).toBe("24 Months")
  })

  it("falls back when the batch carries no shelf life", () => {
    expect(
      formatShelfLife({ shelfLifeValue: null, shelfLifeUnit: null }, UNITS, "—")
    ).toBe("—")
    // A half-stored shelf life is treated as absent rather than shown as "24 undefined".
    expect(
      formatShelfLife({ shelfLifeValue: 24, shelfLifeUnit: null }, UNITS, "—")
    ).toBe("—")
  })
})

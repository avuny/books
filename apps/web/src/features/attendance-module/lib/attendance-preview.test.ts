import { describe, expect, it } from "vitest"

import {
  getCorrectionDisplayName,
  getHolidayCalendarDisplayName,
  getHolidayDisplayName,
  getOvertimeRuleDisplayName,
  getRecordDisplayName,
  getShiftDisplayName,
} from "./attendance-preview"

describe("attendance preview", () => {
  it("prefers the English shift name, then Arabic, then code", () => {
    expect(
      getShiftDisplayName({ nameEn: "Morning", nameAr: "صباحية", code: "MORN" })
    ).toBe("Morning")
    expect(
      getShiftDisplayName({ nameEn: "", nameAr: "صباحية", code: "MORN" })
    ).toBe("صباحية")
    expect(getShiftDisplayName({ nameEn: "", nameAr: "", code: "MORN" })).toBe(
      "MORN"
    )
  })

  it("falls back to the date for a nameless holiday", () => {
    expect(
      getHolidayDisplayName({
        nameEn: "Eid",
        nameAr: "عيد",
        date: "2026-06-06",
      })
    ).toBe("Eid")
    expect(
      getHolidayDisplayName({ nameEn: "", nameAr: "", date: "2026-06-06" })
    ).toBe("2026-06-06")
  })

  it("names calendars like shifts", () => {
    expect(
      getHolidayCalendarDisplayName({
        nameEn: "National",
        nameAr: "وطنية",
        code: "NAT",
      })
    ).toBe("National")
  })

  it("names a record by employee and work date", () => {
    expect(
      getRecordDisplayName({ employeeId: "emp-1", workDate: "2026-12-02" })
    ).toBe("emp-1 · 2026-12-02")
  })

  it("names a correction by its reason", () => {
    expect(
      getCorrectionDisplayName({
        reason: "Forgot to clock out",
        recordId: "rec-1",
      })
    ).toBe("Forgot to clock out")
    expect(getCorrectionDisplayName({ reason: "", recordId: "rec-1" })).toBe(
      "rec-1"
    )
  })

  it("names an overtime rule by day type and multiplier", () => {
    expect(
      getOvertimeRuleDisplayName({ dayType: "HOLIDAY", multiplier: 2 })
    ).toBe("HOLIDAY × 2")
  })
})

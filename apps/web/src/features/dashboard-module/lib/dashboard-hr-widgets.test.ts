import { describe, expect, it } from "vitest"

import {
  formatHrBasisPoints,
  formatHrHalfUnits,
  HrAbsenceWidgetDataSchema,
  HrHeadcountWidgetDataSchema,
  HrLeaveLiabilityWidgetDataSchema,
} from "./dashboard-hr-widgets"
import { parseWith } from "./dashboard-widgets"
import { isHrKpiWidget, isKpiWidget } from "./dashboard-kpi"

describe("HR widget data schemas", () => {
  it("accepts a real zero headcount (AC3: zero is not failure)", () => {
    expect(
      parseWith(HrHeadcountWidgetDataSchema, {
        total: 0,
        hires: 0,
        terminations: 0,
        netMovement: 0,
        asOf: null,
      }),
    ).toMatchObject({ total: 0 })
  })

  it("refuses malformed data instead of showing zero", () => {
    expect(parseWith(HrHeadcountWidgetDataSchema, { total: "0" })).toBeNull()
    expect(
      parseWith(HrAbsenceWidgetDataSchema, {
        absentDays: 1.5,
        expectedEmployeeDays: 10,
        absenceBasisPoints: null,
        lateCount: 0,
        from: null,
        to: null,
      }),
    ).toBeNull()
    expect(
      parseWith(HrLeaveLiabilityWidgetDataSchema, { totalHalfUnits: 5 }),
    ).toBeNull()
  })

  it("keeps a null absence rate (zero denominator)", () => {
    expect(
      parseWith(HrAbsenceWidgetDataSchema, {
        absentDays: 0,
        expectedEmployeeDays: 0,
        absenceBasisPoints: null,
        lateCount: 0,
        from: "2026-11-01",
        to: "2026-11-30",
      }),
    ).toMatchObject({ absenceBasisPoints: null })
  })
})

describe("HR KPI classification", () => {
  it("classifies the three HR widgets separately from money KPIs", () => {
    expect(isHrKpiWidget("hr_headcount")).toBe(true)
    expect(isHrKpiWidget("hr_absence")).toBe(true)
    expect(isHrKpiWidget("hr_leave_liability")).toBe(true)
    expect(isHrKpiWidget("income")).toBe(false)
    // Money KPI parsing must never see HR data (no currency).
    expect(isKpiWidget("hr_headcount")).toBe(false)
  })
})

describe("HR widget formatting", () => {
  it("renders exact days and percents", () => {
    expect(formatHrHalfUnits(5)).toBe("2.5")
    expect(formatHrHalfUnits(0)).toBe("0")
    expect(formatHrBasisPoints(250)).toBe("2.50%")
    expect(formatHrBasisPoints(null)).toBe("—")
  })
})

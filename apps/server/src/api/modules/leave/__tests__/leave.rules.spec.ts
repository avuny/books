import { describe, expect, it } from "vitest"
import {
  accrualIdempotencyKey,
  accrualPeriodRange,
  computeBalance,
  countLeaveDays,
  daysStringFromHalfUnits,
  eachDate,
  halfUnitsFromDaysString,
  isValidAccrualPeriod,
  rangesOverlap,
  sumLedgerHalfUnits,
} from "../leave.rules.js"

describe("leave rules", () => {
  describe("countLeaveDays (R2)", () => {
    it("counts every day when nothing is skipped", () => {
      const result = countLeaveDays({
        startDate: "2026-01-05",
        endDate: "2026-01-09",
        startHalfDay: false,
        endHalfDay: false,
        weeklyOffDays: [],
        holidays: [],
      })
      // 5 days = 10 integer half-day units.
      expect(result.daysHalfUnits).toBe(10)
      expect(result.countedDates).toEqual([
        "2026-01-05",
        "2026-01-06",
        "2026-01-07",
        "2026-01-08",
        "2026-01-09",
      ])
      expect(result.skippedDates).toEqual([])
    })

    it("skips weekly-off days and holidays (holiday wins over weekly-off)", () => {
      const result = countLeaveDays({
        startDate: "2026-01-05",
        endDate: "2026-01-10",
        startHalfDay: false,
        endHalfDay: false,
        weeklyOffDays: [5, 6],
        // 2026-01-07 (Wed) is a holiday; 2026-01-10 (Sat) is both a
        // holiday and a weekly-off day — it counts as HOLIDAY, skipped once.
        holidays: [
          { date: "2026-01-07", paid: true },
          { date: "2026-01-10", paid: true },
        ],
      })
      // 3 counted days = 6 half-day units.
      expect(result.daysHalfUnits).toBe(6)
      expect(result.countedDates).toEqual([
        "2026-01-05",
        "2026-01-06",
        "2026-01-08",
      ])
      expect(result.skippedDates).toEqual([
        "2026-01-07",
        "2026-01-09",
        "2026-01-10",
      ])
    })

    it("halves the first and last counted days", () => {
      const both = countLeaveDays({
        startDate: "2026-01-05",
        endDate: "2026-01-07",
        startHalfDay: true,
        endHalfDay: true,
        weeklyOffDays: [],
        holidays: [],
      })
      // 3 days (6 units) minus one half at each end = 4 units.
      expect(both.daysHalfUnits).toBe(4)

      const single = countLeaveDays({
        startDate: "2026-01-05",
        endDate: "2026-01-05",
        startHalfDay: true,
        endHalfDay: true,
        weeklyOffDays: [],
        holidays: [],
      })
      // A single day with either flag counts 1 unit (never 2 minus a half twice).
      expect(single.daysHalfUnits).toBe(1)
    })

    it("returns zero when every day is skipped", () => {
      const result = countLeaveDays({
        startDate: "2026-01-09",
        endDate: "2026-01-10",
        startHalfDay: false,
        endHalfDay: false,
        weeklyOffDays: [5, 6],
        holidays: [],
      })
      expect(result.daysHalfUnits).toBe(0)
      expect(result.countedDates).toEqual([])
    })
  })

  describe("rangesOverlap", () => {
    it("detects touching and disjoint ranges", () => {
      expect(rangesOverlap("2026-01-05", "2026-01-07", "2026-01-07", "2026-01-09")).toBe(true)
      expect(rangesOverlap("2026-01-05", "2026-01-06", "2026-01-07", "2026-01-09")).toBe(false)
    })
  })

  describe("half-unit conversion (DB numeric(10, 2) days <-> integer half units)", () => {
    it("converts half units to a days string and back, exact at 2dp", () => {
      expect(daysStringFromHalfUnits(3)).toBe("1.50")
      expect(daysStringFromHalfUnits(42)).toBe("21.00")
      expect(daysStringFromHalfUnits(-2)).toBe("-1.00")
      expect(halfUnitsFromDaysString("1.5")).toBe(3)
      expect(halfUnitsFromDaysString("21.00")).toBe(42)
      expect(halfUnitsFromDaysString("-1")).toBe(-2)
    })
  })

  describe("sumLedgerHalfUnits (R1)", () => {
    it("sums signed integer half-unit quantities", () => {
      expect(
        sumLedgerHalfUnits([
          { quantityHalfUnits: 42 },
          { quantityHalfUnits: 10 },
          { quantityHalfUnits: -5 },
          { quantityHalfUnits: 1 },
        ])
      ).toBe(48)
      expect(sumLedgerHalfUnits([])).toBe(0)
    })
  })

  describe("computeBalance (R1, contracts LeaveBalanceDtoSchema)", () => {
    it("accrues ACCRUAL + CARRY_OVER + positive ADJUSTMENT, uses abs(USAGE + EXPIRY + negative ADJUSTMENT)", () => {
      expect(
        computeBalance({
          accrualHalfUnits: 42,
          usageHalfUnits: -6,
          adjustmentHalfUnits: 2,
          expiryHalfUnits: -4,
          carryOverHalfUnits: 10,
        })
      ).toEqual({
        accruedHalfUnits: 54,
        usedHalfUnits: 10,
        balanceHalfUnits: 44,
      })
    })

    it("counts a negative adjustment on the used side", () => {
      expect(
        computeBalance({
          accrualHalfUnits: 42,
          usageHalfUnits: 0,
          adjustmentHalfUnits: -4,
          expiryHalfUnits: 0,
          carryOverHalfUnits: 0,
        })
      ).toEqual({
        accruedHalfUnits: 42,
        usedHalfUnits: 4,
        balanceHalfUnits: 38,
      })
    })
  })

  describe("accrual helpers (R6)", () => {
    it("builds a stable idempotency key per employee, type and period", () => {
      expect(
        accrualIdempotencyKey({
          orgId: "org-1",
          employeeId: "employee-1",
          leaveTypeId: "leave-type-1",
          period: "2026-01",
        })
      ).toBe("org-1:employee-1:leave-type-1:2026-01")
    })

    it("validates YYYY-MM periods", () => {
      expect(isValidAccrualPeriod("2026-01")).toBe(true)
      expect(isValidAccrualPeriod("2026-13")).toBe(false)
      expect(isValidAccrualPeriod("2026-1")).toBe(false)
      expect(isValidAccrualPeriod("2026-01-05")).toBe(false)
    })

    it("resolves the first and last day of a period", () => {
      expect(accrualPeriodRange("2026-02")).toEqual({
        start: "2026-02-01",
        end: "2026-02-28",
      })
      expect(accrualPeriodRange("2024-02")).toEqual({
        start: "2024-02-01",
        end: "2024-02-29",
      })
    })
  })

  describe("eachDate", () => {
    it("lists every date in a range, inclusive", () => {
      expect(eachDate("2026-01-30", "2026-02-01")).toEqual([
        "2026-01-30",
        "2026-01-31",
        "2026-02-01",
      ])
    })
  })
})

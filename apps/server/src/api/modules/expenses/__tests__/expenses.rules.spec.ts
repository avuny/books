import { describe, expect, it } from "vitest"
import {
  addMonths,
  advanceBalanceMinor,
  buildInstallmentSchedule,
  exceedsApprovalThreshold,
  loanOutstandingMinor,
  minorToNumber,
  sumAmountsMinor,
  todayInTimezone,
} from "../expenses.rules.js"

describe("expenses rules", () => {
  describe("sumAmountsMinor", () => {
    it("sums minor-unit strings exactly (no float drift)", () => {
      expect(sumAmountsMinor(["100", "250", "50"])).toBe("400")
      expect(sumAmountsMinor([])).toBe("0")
      // 15 digits: beyond float64 exact integers, still exact here.
      expect(sumAmountsMinor(["999999999999999", "1"])).toBe("1000000000000000")
    })
  })

  describe("minorToNumber", () => {
    it("converts digit strings to numbers", () => {
      expect(minorToNumber("15000")).toBe(15000)
      expect(minorToNumber("0")).toBe(0)
    })

    it("throws past the safe-integer boundary", () => {
      expect(() => minorToNumber("9007199254740993")).toThrow(RangeError)
    })
  })

  describe("advanceBalanceMinor", () => {
    it("is amount minus settled", () => {
      expect(advanceBalanceMinor("50000", "20000")).toBe("30000")
      expect(advanceBalanceMinor("50000", "50000")).toBe("0")
    })
  })

  describe("loanOutstandingMinor", () => {
    it("is principal minus the PAID installments", () => {
      // loanOutstandingMinor takes the PAID amounts only; the PENDING
      // installment contributes nothing, so only its amount is passed.
      expect(loanOutstandingMinor("120000", ["40000"])).toBe("80000")
      expect(loanOutstandingMinor("120000", [])).toBe("120000")
    })
  })

  describe("exceedsApprovalThreshold", () => {
    it("is false with no threshold, true above it, false at it", () => {
      expect(exceedsApprovalThreshold("100000", null)).toBe(false)
      expect(exceedsApprovalThreshold("100001", "100000")).toBe(true)
      expect(exceedsApprovalThreshold("100000", "100000")).toBe(false)
      expect(exceedsApprovalThreshold("99999", "100000")).toBe(false)
    })
  })

  describe("addMonths", () => {
    it("steps monthly and clamps to the month end", () => {
      expect(addMonths("2026-01-15", 1)).toBe("2026-02-15")
      // 2026-01-31 + 1 month = 2026-02-28 (2026 is not a leap year).
      expect(addMonths("2026-01-31", 1)).toBe("2026-02-28")
      expect(addMonths("2026-01-31", 2)).toBe("2026-03-31")
      expect(addMonths("2026-12-15", 1)).toBe("2027-01-15")
    })
  })

  describe("buildInstallmentSchedule", () => {
    it("splits 100 over 3 as 33, 33, 34 (last takes the remainder)", () => {
      const schedule = buildInstallmentSchedule("100", 3, "2026-02-01")
      expect(schedule.map((r) => r.amountMinor)).toEqual(["33", "33", "34"])
      expect(schedule.map((r) => r.sequence)).toEqual([1, 2, 3])
      expect(schedule.map((r) => r.dueDate)).toEqual([
        "2026-02-01",
        "2026-03-01",
        "2026-04-01",
      ])
    })

    it("splits 101 over 3 as 34, 34, 33 (half-up base, last takes the remainder)", () => {
      expect(
        buildInstallmentSchedule("101", 3, "2026-02-01").map(
          (r) => r.amountMinor
        )
      ).toEqual(["34", "34", "33"])
    })

    it("splits 120000 over 3 evenly and sums to the principal", () => {
      const schedule = buildInstallmentSchedule("120000", 3, "2026-02-01")
      expect(schedule.map((r) => r.amountMinor)).toEqual([
        "40000",
        "40000",
        "40000",
      ])
      expect(
        schedule.reduce((sum, r) => sum + BigInt(r.amountMinor), 0n)
      ).toBe(120000n)
    })

    it("throws when the principal cannot fund one minor unit per installment", () => {
      expect(() => buildInstallmentSchedule("2", 3, "2026-02-01")).toThrow(
        RangeError
      )
      expect(() => buildInstallmentSchedule("100", 0, "2026-02-01")).toThrow(
        RangeError
      )
    })

    it("clamps due dates at the month end", () => {
      expect(
        buildInstallmentSchedule("100", 2, "2026-01-31").map((r) => r.dueDate)
      ).toEqual(["2026-01-31", "2026-02-28"])
    })
  })

  describe("todayInTimezone", () => {
    it("returns a YYYY-MM-DD date in UTC", () => {
      expect(todayInTimezone("UTC")).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(todayInTimezone(null)).toBe(todayInTimezone("UTC"))
    })

    it("falls back to UTC for an invalid time zone", () => {
      expect(todayInTimezone("Not/AZone")).toBe(todayInTimezone("UTC"))
    })
  })
})

import { describe, expect, it } from "vitest"

import {
  LEAVE_ACCRUAL_REASONS,
  currentAccrualPeriod,
  isValidAccrualPeriod,
} from "./leave-accrual"

describe("leave accrual period", () => {
  it("accepts YYYY-MM with a real month, like the server", () => {
    expect(isValidAccrualPeriod("2026-12")).toBe(true)
    expect(isValidAccrualPeriod("2026-01")).toBe(true)
  })

  it("rejects anything the run endpoint would refuse", () => {
    expect(isValidAccrualPeriod("2026-13")).toBe(false)
    expect(isValidAccrualPeriod("2026-00")).toBe(false)
    expect(isValidAccrualPeriod("2026-1")).toBe(false)
    expect(isValidAccrualPeriod("2026/12")).toBe(false)
    expect(isValidAccrualPeriod("")).toBe(false)
  })

  it("defaults to the current month, zero-padded", () => {
    expect(currentAccrualPeriod(new Date(2026, 11, 18))).toBe("2026-12")
    expect(currentAccrualPeriod(new Date(2027, 0, 1))).toBe("2027-01")
  })
})

describe("leave accrual skip reasons", () => {
  it("covers every reason the run can report, with no duplicates", () => {
    expect([...LEAVE_ACCRUAL_REASONS].sort()).toEqual([
      "ALREADY_ACCRUED",
      "EMPLOYEE_NOT_FOUND",
      "NO_ACCRUAL_RATE_CONFIGURED",
      "NO_MATCHING_POLICY",
      "POLICY_SCOPE_UNSUPPORTED",
    ])
  })
})

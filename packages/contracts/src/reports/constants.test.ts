import { describe, expect, it } from "vitest"
import {
  HEADCOUNT_COUNTED_STATUSES,
  REPORT_ABSENCE_MAX_PERIOD_DAYS,
  REPORT_AUDIT_EVENTS,
  REPORT_AVAILABILITY_STATUSES,
  REPORT_KEYS,
  REPORT_MAX_PAGE_SIZE,
  REPORT_MAX_PERIOD_DAYS,
  REPORT_ADDITIONAL_SOURCE_MODULES,
  REPORT_PERMISSION_KEYS,
  REPORT_SCOPES,
  REPORT_SOURCE_MODULES,
} from "./constants.js"

describe("reports constants", () => {
  it("report keys are the six SPEC section 5 keys", () => {
    expect(REPORT_KEYS).toEqual([
      "headcount",
      "turnover",
      "absence",
      "leave_liability",
      "payroll_cost",
      "certificates",
    ])
  })

  it("each report has a hyphenated per-report permission key", () => {
    expect(REPORT_PERMISSION_KEYS.headcount).toBe("read_headcount:hr-report")
    expect(REPORT_PERMISSION_KEYS.payroll_cost).toBe(
      "read_payroll_cost:hr-report"
    )
    expect(Object.keys(REPORT_PERMISSION_KEYS).sort()).toEqual(
      [...REPORT_KEYS].sort()
    )
  })

  it("each report names its owning source module", () => {
    expect(REPORT_SOURCE_MODULES.headcount).toBe("hr_core")
    expect(REPORT_SOURCE_MODULES.absence).toBe("hr_attendance")
    expect(REPORT_SOURCE_MODULES.leave_liability).toBe("hr_leave")
    expect(REPORT_SOURCE_MODULES.certificates).toBe("hr_training")
    expect(REPORT_SOURCE_MODULES.payroll_cost).toBe("hr_payroll")
    // Absence's second derivation input (approved leave).
    expect(REPORT_ADDITIONAL_SOURCE_MODULES.absence).toEqual(["hr_leave"])
  })

  it("availability distinguishes off from not-yet-built", () => {
    expect(REPORT_AVAILABILITY_STATUSES).toEqual([
      "AVAILABLE",
      "SOURCE_MODULE_DISABLED",
      "SOURCE_UNAVAILABLE",
    ])
  })

  it("headcount counts active, on-leave and suspended only", () => {
    expect(HEADCOUNT_COUNTED_STATUSES).toEqual([
      "ACTIVE",
      "ON_LEAVE",
      "SUSPENDED",
    ])
    expect(REPORT_SCOPES).toEqual(["all", "direct-reports", "own"])
  })

  it("bounds cap period and page size", () => {
    expect(REPORT_MAX_PERIOD_DAYS).toBe(366)
    expect(REPORT_ABSENCE_MAX_PERIOD_DAYS).toBe(92)
    expect(REPORT_MAX_PAGE_SIZE).toBe(100)
  })

  it("audit events are namespaced on hr_report", () => {
    expect(REPORT_AUDIT_EVENTS.SNAPSHOT_CAPTURED).toBe(
      "hr_report.snapshot_captured"
    )
    expect(REPORT_AUDIT_EVENTS.EXPORTED).toBe("hr_report.exported")
    expect(REPORT_AUDIT_EVENTS.SENSITIVE_READ).toBe(
      "hr_report.sensitive_read"
    )
  })
})

import { describe, expect, it } from "vitest"
import {
  CaptureReportSnapshotSchema,
  CertificatesReportQuerySchema,
  HeadcountReportResponseSchema,
  LeaveLiabilityReportResponseSchema,
  ReportCatalogResponseSchema,
  ReportExportParamSchema,
  ReportQuerySchema,
  TurnoverReportResponseSchema,
} from "./schemas.js"

const DEPARTMENT_ID = "00000000-0000-4000-8000-000000000001"

const envelope = {
  scope: "all",
  period: { from: "2026-11-01", to: "2026-11-30", asOf: "2026-11-30" },
  filters: { departmentId: null, branchId: null },
  source: { module: "hr_core", availability: "AVAILABLE" },
  pagination: { page: 1, pageSize: 20, total: 0 },
}

describe("reports schemas", () => {
  it("common query defaults pagination and rejects oversize pages", () => {
    const parsed = ReportQuerySchema.parse({ departmentId: DEPARTMENT_ID })
    expect(parsed.page).toBe(1)
    expect(parsed.pageSize).toBe(20)
    expect(() => ReportQuerySchema.parse({ pageSize: 101 })).toThrow()
    expect(() => ReportQuerySchema.parse({ from: "2026-02-30" })).toThrow()
  })

  it("certificates query defaults the expiry window to 30 days", () => {
    expect(CertificatesReportQuerySchema.parse({}).withinDays).toBe(30)
    expect(() =>
      CertificatesReportQuerySchema.parse({ withinDays: 366 })
    ).toThrow()
  })

  it("catalog entries carry permission and availability", () => {
    const parsed = ReportCatalogResponseSchema.parse({
      scope: "all",
      reports: [
        {
          reportKey: "payroll_cost",
          permissionKey: "read_payroll_cost:hr-report",
          source: { module: "hr_payroll", availability: "SOURCE_UNAVAILABLE" },
          requiresSensitive: true,
          permitted: false,
        },
      ],
    })
    expect(parsed.reports[0]?.requiresSensitive).toBe(true)
  })

  it("headcount summary names snapshot provenance", () => {
    const parsed = HeadcountReportResponseSchema.parse({
      ...envelope,
      reportKey: "headcount",
      summary: {
        total: 3,
        hires: 1,
        terminations: 0,
        netMovement: 1,
        answeredFrom: "snapshot",
        snapshotId: "00000000-0000-4000-8000-000000000002",
        snapshotVersion: 2,
      },
      rows: [],
    })
    expect(parsed.summary.answeredFrom).toBe("snapshot")
  })

  it("turnover rate is null on a zero denominator, never zero percent", () => {
    const parsed = TurnoverReportResponseSchema.parse({
      ...envelope,
      reportKey: "turnover",
      summary: {
        terminations: 0,
        openingHeadcount: 0,
        closingHeadcount: 0,
        numerator: 0,
        denominatorHalfUnits: 0,
        basisPoints: null,
      },
      rows: [],
    })
    expect(parsed.summary.basisPoints).toBeNull()
  })

  it("leave liability is exact halfUnits, never a day float", () => {
    const parsed = LeaveLiabilityReportResponseSchema.parse({
      ...envelope,
      reportKey: "leave_liability",
      source: { module: "hr_leave", availability: "AVAILABLE" },
      summary: { employeeCount: 2, totalHalfUnits: 25 },
      rows: [],
    })
    expect(parsed.summary.totalHalfUnits).toBe(25)
    expect(() =>
      LeaveLiabilityReportResponseSchema.parse({
        ...envelope,
        reportKey: "leave_liability",
        summary: { employeeCount: 2, totalHalfUnits: 12.5 },
        rows: [],
      })
    ).toThrow()
  })

  it("snapshot capture takes a month start only", () => {
    expect(CaptureReportSnapshotSchema.parse({ month: "2026-11-01" })).toEqual(
      { month: "2026-11-01" }
    )
    expect(() =>
      CaptureReportSnapshotSchema.parse({ month: "2026-11-15" })
    ).toThrow()
  })

  it("export param is a known report key", () => {
    expect(ReportExportParamSchema.parse({ reportKey: "absence" })).toEqual({
      reportKey: "absence",
    })
    expect(() =>
      ReportExportParamSchema.parse({ reportKey: "training_gap" })
    ).toThrow()
  })
})

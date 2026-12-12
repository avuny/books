import { describe, expect, it } from "vitest"
import { createReportsService } from "./reports.service.js"
import { REPORTS_PERMISSIONS as P } from "./reports.permissions.js"
import {
  createFakeReportsDeps,
  makeReportEmployee,
  type FakeReportsDeps,
} from "./testing.js"

/**
 * Service specs over the testing fakes (HR 14, #476). Written with
 * the server core; executed by CI, not by the staging verification
 * script. Fake clock: 2026-06-15 (UTC), so "today" is 2026-06-15
 * and May 2026 is the past month end 2026-05-31.
 */
const ORG = "org-1"
const ACTOR = "user-1"
const query = { page: 1, pageSize: 20 }

function build(): FakeReportsDeps & {
  service: ReturnType<typeof createReportsService>
} {
  const fake = createFakeReportsDeps()
  fake.permissions.setAllow(true)
  fake.employee
    .addEmployee(makeReportEmployee({ id: "employee-1" }))
    .addEmployee(
      makeReportEmployee({
        id: "employee-2",
        name: "Grace Hopper",
        status: "ON_LEAVE",
        managerId: "employee-1",
      })
    )
    .addEmployee(
      makeReportEmployee({ id: "employee-3", name: "Draft Person", status: "DRAFT" })
    )
  return { ...fake, service: createReportsService(fake.deps) }
}

describe("reports service", () => {
  it("permission is checked before the module and source gates", async () => {
    const { service, permissions, modules } = build()
    permissions.setAllow(false)
    modules.setState("hr_reports", "disabled")
    modules.setState("hr_attendance", "disabled")
    const result = await service.getAbsence(ACTOR, ORG, query)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toBe("ROLE_PERMISSION_DENIED")
  })

  it("source module off refuses distinctly from zero (D-REP-7)", async () => {
    const { service, modules } = build()
    modules.setState("hr_attendance", "disabled")
    const result = await service.getAbsence(ACTOR, ORG, query)
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe("HR_REPORT_SOURCE_MODULE_DISABLED")
    }
  })

  it("absence with hr_leave off refuses and catalogs source-off (D-REP-10)", async () => {
    const { service, modules } = build()
    modules.setState("hr_leave", "disabled")
    // Approved leave is an absence input: refuse rather than
    // classify approved-leave days as absent, and the catalog must
    // say so instead of AVAILABLE (CI fix round 3).
    const result = await service.getAbsence(ACTOR, ORG, query)
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe("HR_REPORT_SOURCE_MODULE_DISABLED")
    }
    const catalog = await service.getCatalog(ACTOR, ORG)
    expect(catalog.success).toBe(true)
    if (catalog.success) {
      expect(
        catalog.data.reports.find((r) => r.reportKey === "absence")?.source
          .availability
      ).toBe("SOURCE_MODULE_DISABLED")
      expect(
        catalog.data.reports.find((r) => r.reportKey === "headcount")
          ?.source.availability
      ).toBe("AVAILABLE")
    }
    const widget = await service.getWidgetData(ACTOR, ORG, "hr_absence", {
      from: "2026-06-01",
      to: "2026-06-15",
      today: "2026-06-15",
    })
    expect(widget.success).toBe(false)
    if (!widget.success) {
      expect(widget.error).toBe("HR_REPORT_SOURCE_MODULE_DISABLED")
    }
  })

  it("catalog marks payroll unavailable and per-report permission", async () => {
    const { service, permissions } = build()
    permissions.setAllow(false).allow(P.READ, P.READ_HEADCOUNT)
    const result = await service.getCatalog(ACTOR, ORG)
    expect(result.success).toBe(true)
    if (result.success) {
      const payroll = result.data.reports.find(
        (r) => r.reportKey === "payroll_cost"
      )
      expect(payroll?.source.availability).toBe("SOURCE_UNAVAILABLE")
      expect(payroll?.requiresSensitive).toBe(true)
      expect(payroll?.permitted).toBe(false)
      // The payroll key alone does not permit: the sensitive leg is
      // part of permitted (D-REP-4), so the hub locks the report.
      permissions.allow(P.READ_PAYROLL_COST)
      const oneLeg = await service.getCatalog(ACTOR, ORG)
      if (oneLeg.success) {
        expect(
          oneLeg.data.reports.find((r) => r.reportKey === "payroll_cost")
            ?.permitted
        ).toBe(false)
      }
      permissions.allow(P.READ_SENSITIVE)
      const bothLegs = await service.getCatalog(ACTOR, ORG)
      if (bothLegs.success) {
        expect(
          bothLegs.data.reports.find((r) => r.reportKey === "payroll_cost")
            ?.permitted
        ).toBe(true)
      }
      const headcount = result.data.reports.find(
        (r) => r.reportKey === "headcount"
      )
      expect(headcount?.permitted).toBe(true)
    }
  })

  it("payroll cost needs both keys, then source unavailable (AC2)", async () => {
    const { service, permissions } = build()
    permissions.setAllow(false).allow(P.READ_PAYROLL_COST)
    const denied = await service.getPayrollCost(ACTOR, ORG, query)
    expect(denied.success).toBe(false)
    if (!denied.success) expect(denied.error).toBe("ROLE_PERMISSION_DENIED")

    permissions.allow(P.READ_SENSITIVE)
    const shell = await service.getPayrollCost(ACTOR, ORG, query)
    expect(shell.success).toBe(false)
    if (!shell.success) {
      expect(shell.error).toBe("HR_REPORT_SOURCE_UNAVAILABLE")
    }
  })

  it("payroll export also requires the sensitive leg", async () => {
    const { service, permissions } = build()
    permissions
      .setAllow(false)
      .allow(P.EXPORT, P.READ_PAYROLL_COST)
    const denied = await service.exportReport(ACTOR, ORG, "payroll_cost", {
      ...query,
      withinDays: 30,
    })
    expect(denied.success).toBe(false)
    if (!denied.success) expect(denied.error).toBe("ROLE_PERMISSION_DENIED")

    permissions.allow(P.READ_SENSITIVE)
    const shell = await service.exportReport(ACTOR, ORG, "payroll_cost", {
      ...query,
      withinDays: 30,
    })
    expect(shell.success).toBe(false)
    if (!shell.success) {
      expect(shell.error).toBe("HR_REPORT_SOURCE_UNAVAILABLE")
    }
  })

  it("writes no hr_report.sensitive_read before payroll figures exist (#464)", async () => {
    const { service, activityLog } = build()
    // Catalog probe, a non-payroll export, and both payroll-cost
    // gated-shell paths disclose no figures until #469 (D-SEC-2).
    await service.getCatalog(ACTOR, ORG)
    await service.exportReport(ACTOR, ORG, "headcount", {
      ...query,
      withinDays: 30,
    })
    await service.getPayrollCost(ACTOR, ORG, query)
    await service.exportReport(ACTOR, ORG, "payroll_cost", {
      ...query,
      withinDays: 30,
    })
    expect(
      activityLog.entries.filter(
        (e) => e.action === "hr_report.sensitive_read"
      )
    ).toEqual([])
  })

  it("live headcount counts ACTIVE/ON_LEAVE/SUSPENDED only", async () => {
    const { service } = build()
    const result = await service.getHeadcount(ACTOR, ORG, query)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.summary.total).toBe(2)
      expect(result.data.summary.answeredFrom).toBe("live")
    }
  })

  it("past month end without a snapshot refuses, never reconstructs", async () => {
    const { service } = build()
    const result = await service.getHeadcount(ACTOR, ORG, {
      ...query,
      asOf: "2026-05-31",
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe("HR_REPORT_SNAPSHOT_NOT_FOUND")
    }
  })

  it("capture writes a new version each time and audits (D-REP-2/15)", async () => {
    const { service, activityLog, snapshots } = build()
    const first = await service.captureSnapshot(ACTOR, ORG, {
      month: "2026-05-01",
    })
    const second = await service.captureSnapshot(ACTOR, ORG, {
      month: "2026-05-01",
    })
    expect(first.success && first.data.snapshot.version).toBe(1)
    expect(second.success && second.data.snapshot.version).toBe(2)
    expect(first.success && first.data.snapshot.entryCount).toBe(2)
    expect(snapshots.entries).toHaveLength(4)
    expect(
      activityLog.entries.filter(
        (e) => e.action === "hr_report.snapshot_captured"
      )
    ).toHaveLength(2)

    const past = await service.getHeadcount(ACTOR, ORG, {
      ...query,
      asOf: "2026-05-31",
    })
    expect(past.success).toBe(true)
    if (past.success) {
      expect(past.data.summary.answeredFrom).toBe("snapshot")
      expect(past.data.summary.snapshotVersion).toBe(2)
      expect(past.data.summary.total).toBe(2)
    }
  })

  it("future capture month is refused", async () => {
    const { service } = build()
    const result = await service.captureSnapshot(ACTOR, ORG, {
      month: "2026-07-01",
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe("HR_REPORT_SNAPSHOT_INVALID_MONTH")
    }
  })

  it("own scope narrows aggregates; unlinked narrowed scope is 404 (D-SEC-10)", async () => {
    const { service, scope, activityLog } = build()
    scope.scope = "own"
    scope.employeeId = "employee-2"
    const own = await service.getHeadcount(ACTOR, ORG, query)
    expect(own.success && own.data.summary.total).toBe(1)
    expect(own.success && own.data.scope).toBe("own")

    // No linked employee row: every data compute answers
    // HR_REPORT_NOT_FOUND instead of an empty aggregate (#464),
    // and export and widgets inherit it from the same computes.
    scope.employeeId = null
    for (const result of [
      await service.getHeadcount(ACTOR, ORG, query),
      await service.getTurnover(ACTOR, ORG, query),
      await service.getAbsence(ACTOR, ORG, query),
      await service.getLeaveLiability(ACTOR, ORG, query),
      await service.getCertificates(ACTOR, ORG, { ...query, withinDays: 30 }),
    ]) {
      expect(result.success).toBe(false)
      if (!result.success) expect(result.error).toBe("HR_REPORT_NOT_FOUND")
    }
    const exported = await service.exportReport(ACTOR, ORG, "headcount", {
      ...query,
      withinDays: 30,
    })
    expect(exported.success).toBe(false)
    if (!exported.success) {
      expect(exported.error).toBe("HR_REPORT_NOT_FOUND")
    }
    // A refused export writes no exported audit entry.
    expect(
      activityLog.entries.filter((e) => e.action === "hr_report.exported")
    ).toEqual([])
    const widget = await service.getWidgetData(ACTOR, ORG, "hr_headcount", {
      from: "2026-06-01",
      to: "2026-06-15",
      today: "2026-06-15",
    })
    expect(widget.success).toBe(false)
    if (!widget.success) expect(widget.error).toBe("HR_REPORT_NOT_FOUND")

    // Direct-reports scope is narrowed the same way when unlinked.
    scope.scope = "direct-reports"
    const direct = await service.getHeadcount(ACTOR, ORG, query)
    expect(direct.success).toBe(false)
    if (!direct.success) expect(direct.error).toBe("HR_REPORT_NOT_FOUND")

    // Untouched legs: the catalog and snapshot list stay readable
    // (scope label only), and the payroll-cost gated shell keeps
    // its source-unavailable refusal, not the scope 404.
    const catalog = await service.getCatalog(ACTOR, ORG)
    expect(catalog.success && catalog.data.scope).toBe("direct-reports")
    const snapshots = await service.listSnapshots(ACTOR, ORG, query)
    expect(snapshots.success && snapshots.data.scope).toBe("direct-reports")
    const payroll = await service.getPayrollCost(ACTOR, ORG, query)
    expect(payroll.success).toBe(false)
    if (!payroll.success) {
      expect(payroll.error).toBe("HR_REPORT_SOURCE_UNAVAILABLE")
    }
  })

  it("export needs export plus the per-report key and audits", async () => {
    const { service, permissions, activityLog } = build()
    permissions.setAllow(false).allow(P.READ_HEADCOUNT)
    const denied = await service.exportReport(ACTOR, ORG, "headcount", {
      ...query,
      withinDays: 30,
    })
    expect(denied.success).toBe(false)

    permissions.allow(P.EXPORT)
    const exported = await service.exportReport(ACTOR, ORG, "headcount", {
      ...query,
      withinDays: 30,
    })
    expect(exported.success).toBe(true)
    if (exported.success) {
      expect(exported.data.filename).toBe("hr-report-headcount.csv")
      expect(exported.data.csv).toContain("department,branch,status,count")
      expect(exported.data.csv).not.toContain("national")
    }
    expect(
      activityLog.entries.filter((e) => e.action === "hr_report.exported")
    ).toHaveLength(1)
  })

  it("absence period over 92 days is refused (D-REP-10)", async () => {
    const { service } = build()
    const result = await service.getAbsence(ACTOR, ORG, {
      ...query,
      from: "2026-01-01",
      to: "2026-06-15",
    })
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toBe("HR_REPORT_PERIOD_TOO_LONG")
  })

  it("certificates combine expiring and mandatory gap rows", async () => {
    const { service, training } = build()
    training.expiring = [
      {
        employeeId: "employee-1",
        courseId: "course-1",
        certificateNameEn: "Safety",
        certificateNameAr: null,
        expiresOn: "2026-06-20",
      },
      {
        employeeId: "employee-2",
        courseId: null,
        certificateNameEn: "First aid",
        certificateNameAr: null,
        expiresOn: "2026-06-01",
      },
    ]
    training.mandatoryCourses = [
      { id: "course-1", nameEn: "Safety", nameAr: null },
    ]
    training.coverage = [{ employeeId: "employee-1", courseId: "course-1" }]
    const result = await service.getCertificates(ACTOR, ORG, {
      ...query,
      withinDays: 30,
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.summary.expiringCount).toBe(1)
      expect(result.data.summary.expiredCount).toBe(1)
      // Only employee-1 is ACTIVE; employee-2 is ON_LEAVE.
      expect(result.data.summary.activeEmployeeCount).toBe(1)
      expect(result.data.summary.mandatoryGapCount).toBe(0)
      expect(result.data.rows).toHaveLength(2)
    }
  })

  it("widget data shapes are exact; narrowed scope is partial", async () => {
    const { service, scope, leave } = build()
    leave.balances = [
      {
        employeeId: "employee-1",
        departmentId: "department-1",
        leaveTypeId: "type-1",
        leaveTypeNameEn: "Annual",
        leaveTypeNameAr: null,
        balanceHalfUnits: 21,
      },
    ]
    const period = { from: "2026-06-01", to: "2026-06-15", today: "2026-06-15" }
    const headcount = await service.getWidgetData(
      ACTOR,
      ORG,
      "hr_headcount",
      period
    )
    expect(headcount.success).toBe(true)
    if (headcount.success) {
      expect(headcount.data.scope).toBe("organization")
      expect(Object.keys(headcount.data.data).sort()).toEqual(
        ["asOf", "hires", "netMovement", "terminations", "total"].sort()
      )
      expect(headcount.data.data.total).toBe(2)
    }
    const liability = await service.getWidgetData(
      ACTOR,
      ORG,
      "hr_leave_liability",
      period
    )
    expect(liability.success && liability.data.data).toEqual({
      employeeCount: 1,
      totalHalfUnits: 21,
    })

    scope.scope = "own"
    scope.employeeId = "employee-1"
    const partial = await service.getWidgetData(
      ACTOR,
      ORG,
      "hr_headcount",
      period
    )
    expect(partial.success && partial.data.scope).toBe("partial")
    expect(partial.success && partial.data.data.total).toBe(1)
  })

  it("widget source off fails instead of returning zero (AC3)", async () => {
    const { service, modules } = build()
    modules.setState("hr_attendance", "disabled")
    const result = await service.getWidgetData(ACTOR, ORG, "hr_absence", {
      from: "2026-06-01",
      to: "2026-06-15",
      today: "2026-06-15",
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe("HR_REPORT_SOURCE_MODULE_DISABLED")
    }
  })
})

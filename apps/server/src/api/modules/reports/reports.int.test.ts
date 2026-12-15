import { describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { Hono } from "hono"
import type { MiddlewareHandler } from "hono"
import type { User } from "@avuny/db"
import type {
  AbsenceReportResponse,
  CaptureReportSnapshotResponse,
  CertificatesReportResponse,
  HeadcountReportResponse,
  LeaveLiabilityReportResponse,
  ReportCatalogResponse,
  ReportSnapshotListResponse,
  TurnoverReportResponse,
} from "@avuny/contracts/reports"
import { ReportErrorCode } from "@avuny/contracts/reports"
import { createReportsRoutes } from "./hono-routes/index.js"
import { createReportsService } from "./reports.service.js"
import { REPORTS_PERMISSIONS as P } from "./reports.permissions.js"
import { canDisableReports } from "./reports.can-disable.js"
import { reportsModuleFacts } from "./reports.module-facts.js"
import { createHrHandlers } from "../dashboard/dashboard.hr.js"
import {
  createFakeReportsDeps,
  makeReportEmployee,
  type FakeReportsDeps,
} from "./testing.js"
import {
  ApiClient,
  expectFailure,
  expectOk,
} from "../../test-support/api-client.js"

/**
 * Route integration test (HR 14, #476). Shape follows the training
 * int test: `createReportsRoutes` mounted on a bare Hono app with
 * the reports service built on the testing.ts fakes (fake snapshot
 * repository, permission checker, module gate, owning-module ports,
 * scope resolver and clock), so permission / scope / module states
 * are directly controllable and no test database is needed.
 * Authentication / authorization / entitlement describes first,
 * then one describe per endpoint plus the AC1/AC2/AC3 legs,
 * dashboard widget handlers and canDisable.
 *
 * Mount point mirrors production (routes.ts: basePath /api +
 * app.route("/reports", reportsRoutes)): the router is mounted at
 * /api/reports and the ApiClient prepends /api, so paths below are
 * /reports/organizations/{orgId}/hr/reports/...
 *
 * Fake clock: 2026-06-15 (UTC), so "today" is 2026-06-15, May 2026
 * ends 2026-05-31, and 2026-06-01 is a Monday. Seeded ids are real
 * UUIDs (route param/query schemas require them); the fake snapshot
 * repository generates sequential snapshot ids on capture, which are
 * asserted on their own 201 and never chained into a path param.
 *
 * Org isolation: the fake snapshot repository is genuinely
 * org-scoped, so the isolation leg proves snapshot list / past
 * month-end answers do not cross organizations and that permission
 * checks carry the path org. The fake owning-module ports are
 * org-agnostic by design (they model repository aggregates the real
 * repositories org-scope in SQL); cross-org aggregate isolation
 * against real tables is e2e/CI evidence, not claimed here.
 *
 * Failure assertions use status + error code only, never the
 * message: the server-intl `reports` namespace registration follows
 * the D-PERF-15 ruling, so the message may be the raw key.
 */

const ZERO_ORG = "00000000-0000-0000-0000-000000000000"

/** The stub auth: the Bearer token IS the user id; no token is a 401. */
const stubRequireAuth: MiddlewareHandler = async (c, next) => {
  const header = c.req.header("authorization")
  const token =
    header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : undefined
  if (!token) {
    return c.json(
      {
        success: false,
        code: "UNAUTHORIZED",
        message: "Unauthorized",
        type: "domain",
      },
      401
    )
  }
  c.set("user", { id: token } as User)
  await next()
}

interface Harness {
  app: Hono
  api: ApiClient
  anonymous: ApiClient
  fake: FakeReportsDeps
  service: ReturnType<typeof createReportsService>
  orgId: string
  actorId: string
  ids: {
    manager: string
    report: string
    onLeave: string
    suspended: string
    draft: string
    terminated: string
    departmentOps: string
    departmentSales: string
    branch: string
    course: string
    leaveAnnual: string
    leaveSick: string
  }
}

/**
 * Seed the shared cast through the fakes only:
 * - manager ACTIVE (Operations), hired 2025-01-01
 * - report ACTIVE (Operations, reports to manager), hired 2026-06-01
 * - onLeave ON_LEAVE (Sales, reports to manager)
 * - suspended SUSPENDED (Operations)
 * - draft DRAFT (never counted)
 * - terminated TERMINATED 2026-06-10 (Operations)
 * Counted headcount is therefore 4; June movement is 1 hire and
 * 1 termination. Absence, leave balances and certificates are
 * seeded per describe so each derivation reads plainly.
 */
function buildHarness(actorId: string = randomUUID()): Harness {
  const fake = createFakeReportsDeps()
  fake.permissions.setAllow(true)
  const ids = {
    manager: randomUUID(),
    report: randomUUID(),
    onLeave: randomUUID(),
    suspended: randomUUID(),
    draft: randomUUID(),
    terminated: randomUUID(),
    departmentOps: randomUUID(),
    departmentSales: randomUUID(),
    branch: randomUUID(),
    course: randomUUID(),
    leaveAnnual: randomUUID(),
    leaveSick: randomUUID(),
  }
  fake.orgStructure.departments.set(ids.departmentOps, "Operations")
  fake.orgStructure.departments.set(ids.departmentSales, "Sales")
  fake.orgStructure.branches.set(ids.branch, "Main")
  fake.employee
    .addEmployee(
      makeReportEmployee({
        id: ids.manager,
        name: "Mina Manager",
        departmentId: ids.departmentOps,
        branchId: ids.branch,
        hireDate: "2025-01-01",
      })
    )
    .addEmployee(
      makeReportEmployee({
        id: ids.report,
        name: "Rami Report",
        departmentId: ids.departmentOps,
        branchId: ids.branch,
        managerId: ids.manager,
        hireDate: "2026-06-01",
      })
    )
    .addEmployee(
      makeReportEmployee({
        id: ids.onLeave,
        name: "Lina Leave",
        status: "ON_LEAVE",
        departmentId: ids.departmentSales,
        branchId: ids.branch,
        managerId: ids.manager,
        hireDate: "2025-03-01",
      })
    )
    .addEmployee(
      makeReportEmployee({
        id: ids.suspended,
        name: "Sami Suspended",
        status: "SUSPENDED",
        departmentId: ids.departmentOps,
        branchId: ids.branch,
        hireDate: "2025-05-01",
      })
    )
    .addEmployee(
      makeReportEmployee({
        id: ids.draft,
        name: "Dana Draft",
        status: "DRAFT",
        departmentId: ids.departmentOps,
        branchId: ids.branch,
        hireDate: null,
      })
    )
    .addEmployee(
      makeReportEmployee({
        id: ids.terminated,
        name: "Tarek Terminated",
        status: "TERMINATED",
        departmentId: ids.departmentOps,
        branchId: ids.branch,
        hireDate: "2024-01-01",
        terminationDate: "2026-06-10",
      })
    )
  const service = createReportsService(fake.deps)
  const app = new Hono()
  app.route(
    "/api/reports",
    createReportsRoutes({ reports: service, requireAuth: stubRequireAuth })
  )
  return {
    app,
    api: ApiClient.create(app).withToken(actorId),
    anonymous: ApiClient.create(app),
    fake,
    service,
    orgId: randomUUID(),
    actorId,
    ids,
  }
}

/**
 * Switch the fake permission checker from allow-all to an allow-list
 * of exactly `keys` (the checker has no reset for its allowAll flag,
 * so the harness clears the private field directly; training
 * precedent).
 */
function allowOnly(t: Harness, ...keys: string[]): void {
  const checker = t.fake.permissions as unknown as {
    allowAll: boolean | null
  }
  checker.allowAll = null
  t.fake.permissions.allowed.clear()
  for (const key of keys) t.fake.permissions.allow(key as never)
}

const base = (orgId: string) => `/reports/organizations/${orgId}/hr/reports`
const catalogPath = (orgId: string) => `${base(orgId)}/catalog`
const headcountPath = (orgId: string) => `${base(orgId)}/headcount`
const turnoverPath = (orgId: string) => `${base(orgId)}/turnover`
const absencePath = (orgId: string) => `${base(orgId)}/absence`
const leaveLiabilityPath = (orgId: string) => `${base(orgId)}/leave-liability`
const payrollCostPath = (orgId: string) => `${base(orgId)}/payroll-cost`
const certificatesPath = (orgId: string) => `${base(orgId)}/certificates`
const capturePath = (orgId: string) => `${base(orgId)}/snapshots/capture`
const snapshotsPath = (orgId: string) => `${base(orgId)}/snapshots`
const exportPath = (orgId: string, reportKey: string) =>
  `${base(orgId)}/export/${reportKey}`

/** Seed the absence derivation cast for 2026-06-01..2026-06-05 (Mon-Fri). */
function seedAbsence(t: Harness): void {
  const assignment = (employeeId: string, status = "ACTIVE") => ({
    employeeId,
    departmentId: t.ids.departmentOps,
    branchId: t.ids.branch,
    status,
    hireDate: "2025-01-01",
    terminationDate: null,
    weeklyOffDays: [0, 6],
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
  })
  t.fake.attendance.assignments = [
    assignment(t.ids.manager),
    assignment(t.ids.report),
    // A DRAFT assignment is never expected (D-REP-10).
    assignment(t.ids.draft, "DRAFT"),
  ]
  t.fake.attendance.records = [
    // Manager: attended Mon (late 10) and Tue, approved leave Wed,
    // absent Thu and Fri.
    { employeeId: t.ids.manager, workDate: "2026-06-01", lateMinutes: 10 },
    { employeeId: t.ids.manager, workDate: "2026-06-02", lateMinutes: 0 },
    // Report: attended every day.
    ...["01", "02", "03", "04", "05"].map((day) => ({
      employeeId: t.ids.report,
      workDate: `2026-06-${day}`,
      lateMinutes: 0,
    })),
  ]
  t.fake.leave.approvedLeave = [
    {
      employeeId: t.ids.manager,
      startDate: "2026-06-03",
      endDate: "2026-06-03",
    },
  ]
}

/** Seed leave balances: positive grouped, zero/negative excluded. */
function seedLeaveBalances(t: Harness): void {
  t.fake.leave.balances = [
    {
      employeeId: t.ids.manager,
      departmentId: t.ids.departmentOps,
      leaveTypeId: t.ids.leaveAnnual,
      leaveTypeNameEn: "Annual",
      leaveTypeNameAr: null,
      balanceHalfUnits: 21,
    },
    {
      employeeId: t.ids.report,
      departmentId: t.ids.departmentOps,
      leaveTypeId: t.ids.leaveAnnual,
      leaveTypeNameEn: "Annual",
      leaveTypeNameAr: null,
      balanceHalfUnits: 10,
    },
    {
      employeeId: t.ids.onLeave,
      departmentId: t.ids.departmentSales,
      leaveTypeId: t.ids.leaveAnnual,
      leaveTypeNameEn: "Annual",
      leaveTypeNameAr: null,
      balanceHalfUnits: 5,
    },
    {
      employeeId: t.ids.suspended,
      departmentId: t.ids.departmentOps,
      leaveTypeId: t.ids.leaveSick,
      leaveTypeNameEn: "Sick",
      leaveTypeNameAr: null,
      balanceHalfUnits: 3,
    },
    {
      employeeId: t.ids.manager,
      departmentId: t.ids.departmentOps,
      leaveTypeId: t.ids.leaveSick,
      leaveTypeNameEn: "Sick",
      leaveTypeNameAr: null,
      balanceHalfUnits: 0,
    },
    {
      employeeId: t.ids.report,
      departmentId: t.ids.departmentOps,
      leaveTypeId: t.ids.leaveSick,
      leaveTypeNameEn: "Sick",
      leaveTypeNameAr: null,
      balanceHalfUnits: -2,
    },
  ]
}

/** Seed certificates: one expiring, one expired, one outside 30 days. */
function seedCertificates(t: Harness): void {
  t.fake.training.expiring = [
    {
      employeeId: t.ids.manager,
      courseId: t.ids.course,
      certificateNameEn: "Safety",
      certificateNameAr: null,
      expiresOn: "2026-06-20",
    },
    {
      employeeId: t.ids.onLeave,
      courseId: null,
      certificateNameEn: "First aid",
      certificateNameAr: null,
      expiresOn: "2026-06-01",
    },
    {
      employeeId: t.ids.report,
      courseId: t.ids.course,
      certificateNameEn: "Safety",
      certificateNameAr: null,
      expiresOn: "2026-07-20",
    },
  ]
  t.fake.training.mandatoryCourses = [
    { id: t.ids.course, nameEn: "Safety", nameAr: null },
  ]
  t.fake.training.coverage = [
    { employeeId: t.ids.manager, courseId: t.ids.course },
  ]
}

describe("reports routes (integration)", { timeout: 120_000 }, () => {
  /* ------------------------------------------------------- Authentication */
  describe("authentication", () => {
    it("rejects every reports route without a token", async () => {
      const t = buildHarness()
      expectFailure(await t.anonymous.get(catalogPath(ZERO_ORG)), 401)
      expectFailure(await t.anonymous.get(headcountPath(ZERO_ORG)), 401)
      expectFailure(await t.anonymous.get(turnoverPath(ZERO_ORG)), 401)
      expectFailure(await t.anonymous.get(absencePath(ZERO_ORG)), 401)
      expectFailure(await t.anonymous.get(leaveLiabilityPath(ZERO_ORG)), 401)
      expectFailure(await t.anonymous.get(payrollCostPath(ZERO_ORG)), 401)
      expectFailure(await t.anonymous.get(certificatesPath(ZERO_ORG)), 401)
      expectFailure(
        await t.anonymous.post(capturePath(ZERO_ORG), {
          json: { month: "2026-05-01" },
        }),
        401
      )
      expectFailure(await t.anonymous.get(snapshotsPath(ZERO_ORG)), 401)
      expectFailure(
        await t.anonymous.get(exportPath(ZERO_ORG, "headcount")),
        401
      )
    })
  })

  /* -------------------------------------------------------- Authorization */
  describe("authorization", () => {
    it("plain read opens the catalog and snapshot list but no report data (D-REP-3)", async () => {
      const t = buildHarness()
      allowOnly(t, P.READ)
      expectOk(await t.api.get(catalogPath(t.orgId)))
      expectOk(await t.api.get(snapshotsPath(t.orgId)))
      for (const path of [
        headcountPath(t.orgId),
        turnoverPath(t.orgId),
        absencePath(t.orgId),
        leaveLiabilityPath(t.orgId),
        payrollCostPath(t.orgId),
        certificatesPath(t.orgId),
        exportPath(t.orgId, "headcount"),
      ]) {
        expectFailure(await t.api.get(path), 403, "ROLE_PERMISSION_DENIED")
      }
      expectFailure(
        await t.api.post(capturePath(t.orgId), {
          json: { month: "2026-05-01" },
        }),
        403,
        "ROLE_PERMISSION_DENIED"
      )
    })

    it("each report checks its own read_* key and no other", async () => {
      const t = buildHarness()
      const legs: [string, string][] = [
        [P.READ_HEADCOUNT, headcountPath(t.orgId)],
        [P.READ_TURNOVER, turnoverPath(t.orgId)],
        [P.READ_ABSENCE, absencePath(t.orgId)],
        [P.READ_LEAVE_LIABILITY, leaveLiabilityPath(t.orgId)],
        [P.READ_CERTIFICATES, certificatesPath(t.orgId)],
      ]
      for (const [key, path] of legs) {
        allowOnly(t, P.READ, key)
        expectOk(await t.api.get(path))
        // The same grant opens no sibling report.
        const sibling = legs.find(([, p]) => p !== path)
        if (sibling) {
          expectFailure(
            await t.api.get(sibling[1]),
            403,
            "ROLE_PERMISSION_DENIED"
          )
        }
      }
    })

    it("catalog and snapshot list need plain read; capture needs create", async () => {
      const t = buildHarness()
      allowOnly(t, P.READ_HEADCOUNT)
      expectFailure(
        await t.api.get(catalogPath(t.orgId)),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.get(snapshotsPath(t.orgId)),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      allowOnly(t, P.CREATE)
      expectOk(
        await t.api.post(capturePath(t.orgId), {
          json: { month: "2026-05-01" },
        }),
        201
      )
    })

    it("permission is checked before the module and source gates", async () => {
      const t = buildHarness()
      allowOnly(t, P.READ)
      t.fake.modules.setState("hr_reports", "disabled")
      t.fake.modules.setState("hr_attendance", "disabled")
      expectFailure(
        await t.api.get(absencePath(t.orgId)),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.get(payrollCostPath(t.orgId)),
        403,
        "ROLE_PERMISSION_DENIED"
      )
    })
  })

  /* ---------------------------------------------------------- Entitlement */
  describe("entitlement", () => {
    it("hr_reports off refuses every route, snapshots with their own code (D-REP-14)", async () => {
      const t = buildHarness()
      t.fake.modules.setState("hr_reports", "disabled")
      for (const path of [
        catalogPath(t.orgId),
        headcountPath(t.orgId),
        turnoverPath(t.orgId),
        absencePath(t.orgId),
        leaveLiabilityPath(t.orgId),
        payrollCostPath(t.orgId),
        certificatesPath(t.orgId),
        exportPath(t.orgId, "headcount"),
      ]) {
        expectFailure(
          await t.api.get(path),
          403,
          ReportErrorCode.HR_REPORT_MODULE_DISABLED
        )
      }
      expectFailure(
        await t.api.post(capturePath(t.orgId), {
          json: { month: "2026-05-01" },
        }),
        403,
        ReportErrorCode.HR_REPORT_SNAPSHOT_MODULE_DISABLED
      )
      expectFailure(
        await t.api.get(snapshotsPath(t.orgId)),
        403,
        ReportErrorCode.HR_REPORT_SNAPSHOT_MODULE_DISABLED
      )
    })

    it("a source module off refuses only its report (D-REP-7)", async () => {
      const t = buildHarness()
      t.fake.modules.setState("hr_attendance", "disabled")
      expectFailure(
        await t.api.get(absencePath(t.orgId)),
        403,
        ReportErrorCode.HR_REPORT_SOURCE_MODULE_DISABLED
      )
      expectOk(await t.api.get(headcountPath(t.orgId)))

      const leaveOff = buildHarness()
      leaveOff.fake.modules.setState("hr_leave", "disabled")
      // Absence derives from attendance AND approved leave, so it
      // refuses rather than deriving from half its inputs — and the
      // catalog names it source-off, not AVAILABLE (CI fix round 3).
      expectFailure(
        await leaveOff.api.get(absencePath(leaveOff.orgId)),
        403,
        ReportErrorCode.HR_REPORT_SOURCE_MODULE_DISABLED
      )
      const leaveOffCatalog = expectOk<ReportCatalogResponse>(
        await leaveOff.api.get(catalogPath(leaveOff.orgId))
      )
      expect(
        leaveOffCatalog.reports.find((r) => r.reportKey === "absence")
          ?.source.availability
      ).toBe("SOURCE_MODULE_DISABLED")
      expectFailure(
        await leaveOff.api.get(leaveLiabilityPath(leaveOff.orgId)),
        403,
        ReportErrorCode.HR_REPORT_SOURCE_MODULE_DISABLED
      )

      const trainingOff = buildHarness()
      trainingOff.fake.modules.setState("hr_training", "disabled")
      expectFailure(
        await trainingOff.api.get(certificatesPath(trainingOff.orgId)),
        403,
        ReportErrorCode.HR_REPORT_SOURCE_MODULE_DISABLED
      )

      const coreOff = buildHarness()
      coreOff.fake.modules.setState("hr_core", "disabled")
      expectFailure(
        await coreOff.api.get(headcountPath(coreOff.orgId)),
        403,
        ReportErrorCode.HR_REPORT_SOURCE_MODULE_DISABLED
      )
      expectFailure(
        await coreOff.api.post(capturePath(coreOff.orgId), {
          json: { month: "2026-05-01" },
        }),
        403,
        ReportErrorCode.HR_REPORT_SOURCE_MODULE_DISABLED
      )
    })
  })

  /* -------------------------------------------------------------- Catalog */
  describe("catalog", () => {
    it("marks permitted, source availability and the payroll sensitive leg", async () => {
      const t = buildHarness()
      allowOnly(t, P.READ, P.READ_HEADCOUNT)
      t.fake.modules.setState("hr_training", "disabled")
      const data = expectOk<ReportCatalogResponse>(
        await t.api.get(catalogPath(t.orgId))
      )
      expect(data.scope).toBe("all")
      expect(data.reports.map((r) => r.reportKey)).toEqual([
        "headcount",
        "turnover",
        "absence",
        "leave_liability",
        "payroll_cost",
        "certificates",
      ])
      const byKey = new Map(data.reports.map((r) => [r.reportKey, r]))
      expect(byKey.get("headcount")?.permitted).toBe(true)
      expect(byKey.get("headcount")?.permissionKey).toBe(P.READ_HEADCOUNT)
      expect(byKey.get("headcount")?.source).toEqual({
        module: "hr_core",
        availability: "AVAILABLE",
      })
      expect(byKey.get("absence")?.permitted).toBe(false)
      expect(byKey.get("absence")?.source.module).toBe("hr_attendance")
      expect(byKey.get("certificates")?.source.availability).toBe(
        "SOURCE_MODULE_DISABLED"
      )
      expect(byKey.get("payroll_cost")?.requiresSensitive).toBe(true)
      expect(byKey.get("payroll_cost")?.source.availability).toBe(
        "SOURCE_UNAVAILABLE"
      )
      expect(
        data.reports
          .filter((r) => r.reportKey !== "payroll_cost")
          .every((r) => !r.requiresSensitive)
      ).toBe(true)
    })
  })

  /* ------------------------------------------------------------ Headcount */
  describe("headcount", () => {
    it("counts ACTIVE/ON_LEAVE/SUSPENDED live with June movement (D-REP-8)", async () => {
      const t = buildHarness()
      const data = expectOk<HeadcountReportResponse>(
        await t.api.get(headcountPath(t.orgId), {
          query: { from: "2026-06-01", to: "2026-06-15" },
        })
      )
      expect(data.reportKey).toBe("headcount")
      expect(data.scope).toBe("all")
      expect(data.summary).toMatchObject({
        total: 4,
        hires: 1,
        terminations: 1,
        netMovement: 0,
        answeredFrom: "live",
        snapshotId: null,
        snapshotVersion: null,
      })
      expect(data.rows).toContainEqual(
        expect.objectContaining({
          departmentName: "Operations",
          branchName: "Main",
          status: "ACTIVE",
          count: 2,
        })
      )
      expect(data.pagination.total).toBe(data.rows.length)
    })

    it("department filter narrows rows and total", async () => {
      const t = buildHarness()
      const data = expectOk<HeadcountReportResponse>(
        await t.api.get(headcountPath(t.orgId), {
          query: { departmentId: t.ids.departmentSales },
        })
      )
      expect(data.summary.total).toBe(1)
      expect(data.filters.departmentId).toBe(t.ids.departmentSales)
    })

    it("past month end without a snapshot refuses, never reconstructs (AC1)", async () => {
      const t = buildHarness()
      expectFailure(
        await t.api.get(headcountPath(t.orgId), {
          query: { asOf: "2026-05-31" },
        }),
        404,
        ReportErrorCode.HR_REPORT_SNAPSHOT_NOT_FOUND
      )
    })

    it("future or past non-month-end asOf is an invalid period", async () => {
      const t = buildHarness()
      for (const asOf of ["2026-06-16", "2026-05-15"]) {
        expectFailure(
          await t.api.get(headcountPath(t.orgId), { query: { asOf } }),
          422,
          ReportErrorCode.HR_REPORT_INVALID_PERIOD
        )
      }
    })
  })

  /* ------------------------------------------------------------- Turnover */
  describe("turnover", () => {
    it("terminations over average opening/closing, exact basis points (D-REP-9)", async () => {
      const t = buildHarness()
      const data = expectOk<TurnoverReportResponse>(
        await t.api.get(turnoverPath(t.orgId), {
          query: { from: "2026-06-01", to: "2026-06-15" },
        })
      )
      // Opening (2026-05-31): manager, onLeave, suspended, terminated.
      // Closing (2026-06-15): manager, report, onLeave, suspended.
      expect(data.summary).toEqual({
        terminations: 1,
        openingHeadcount: 4,
        closingHeadcount: 4,
        numerator: 1,
        denominatorHalfUnits: 8,
        basisPoints: 2500,
      })
    })

    it("zero denominator returns a null rate, never a fabricated zero", async () => {
      const t = buildHarness()
      const data = expectOk<TurnoverReportResponse>(
        await t.api.get(turnoverPath(t.orgId), {
          query: { from: "2020-01-01", to: "2020-01-31" },
        })
      )
      expect(data.summary.denominatorHalfUnits).toBe(0)
      expect(data.summary.basisPoints).toBeNull()
    })
  })

  /* -------------------------------------------------------------- Absence */
  describe("absence", () => {
    it("derives expected/attended/approved-leave/absent and lateness (D-REP-10)", async () => {
      const t = buildHarness()
      seedAbsence(t)
      const data = expectOk<AbsenceReportResponse>(
        await t.api.get(absencePath(t.orgId), {
          query: { from: "2026-06-01", to: "2026-06-05" },
        })
      )
      expect(data.summary).toEqual({
        expectedEmployeeDays: 10,
        attendedDays: 7,
        absentDays: 2,
        approvedLeaveDays: 1,
        lateCount: 1,
        lateMinutes: 10,
        absenceNumerator: 2,
        absenceDenominator: 10,
        absenceBasisPoints: 2000,
      })
      expect(data.rows[0]?.departmentName).toBe("Operations")
    })

    it("an active-calendar holiday is never expected", async () => {
      const t = buildHarness()
      seedAbsence(t)
      t.fake.attendance.holidayDates = ["2026-06-05"]
      const data = expectOk<AbsenceReportResponse>(
        await t.api.get(absencePath(t.orgId), {
          query: { from: "2026-06-01", to: "2026-06-05" },
        })
      )
      expect(data.summary.expectedEmployeeDays).toBe(8)
      expect(data.summary.absentDays).toBe(1)
    })
  })

  /* ------------------------------------------------------- Leave liability */
  describe("leave liability", () => {
    it("positive balances only, grouped in exact halfUnits (D-REP-11)", async () => {
      const t = buildHarness()
      seedLeaveBalances(t)
      const data = expectOk<LeaveLiabilityReportResponse>(
        await t.api.get(leaveLiabilityPath(t.orgId))
      )
      expect(data.summary).toEqual({ employeeCount: 4, totalHalfUnits: 39 })
      expect(data.rows).toContainEqual(
        expect.objectContaining({
          leaveTypeNameEn: "Annual",
          departmentName: "Operations",
          employeeCount: 2,
          balanceHalfUnits: 31,
        })
      )
      expect(data.rows).toContainEqual(
        expect.objectContaining({
          leaveTypeNameEn: "Sick",
          departmentName: "Operations",
          employeeCount: 1,
          balanceHalfUnits: 3,
        })
      )
      // No money anywhere in the payload.
      expect(JSON.stringify(data)).not.toContain("amountMinor")
    })
  })

  /* ---------------------------------------------------------- Payroll cost */
  describe("payroll cost (AC2)", () => {
    it("missing either permission leg cannot open it; both legs get 503", async () => {
      const t = buildHarness()
      allowOnly(t, P.READ, P.READ_PAYROLL_COST)
      expectFailure(
        await t.api.get(payrollCostPath(t.orgId)),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      allowOnly(t, P.READ, P.READ_SENSITIVE)
      expectFailure(
        await t.api.get(payrollCostPath(t.orgId)),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      allowOnly(t, P.READ, P.READ_PAYROLL_COST, P.READ_SENSITIVE)
      const refused = expectFailure(
        await t.api.get(payrollCostPath(t.orgId)),
        503,
        ReportErrorCode.HR_REPORT_SOURCE_UNAVAILABLE
      )
      expect(JSON.stringify(refused)).not.toContain("amountMinor")
    })
  })

  /* ----------------------------------------------------------- Certificates */
  describe("certificates", () => {
    it("expiring, expired and mandatory gap in one list (D-REP-12)", async () => {
      const t = buildHarness()
      seedCertificates(t)
      const data = expectOk<CertificatesReportResponse>(
        await t.api.get(certificatesPath(t.orgId), {
          query: { withinDays: 30 },
        })
      )
      // Active denominator is manager + report; only manager is
      // covered, so report is the one mandatory gap. The 2026-07-20
      // certificate is outside the 30-day window.
      expect(data.summary).toEqual({
        withinDays: 30,
        expiringCount: 1,
        expiredCount: 1,
        mandatoryGapCount: 1,
        activeEmployeeCount: 2,
      })
      expect(data.rows.map((r) => r.kind).sort()).toEqual([
        "EXPIRING_CERTIFICATE",
        "EXPIRING_CERTIFICATE",
        "MANDATORY_GAP",
      ])
      expect(JSON.stringify(data)).not.toContain("certificateNumber")
    })

    it("withinDays widens and narrows the expiry window, boundary inclusive", async () => {
      const t = buildHarness()
      seedCertificates(t)
      const wide = expectOk<CertificatesReportResponse>(
        await t.api.get(certificatesPath(t.orgId), {
          query: { withinDays: 35 },
        })
      )
      // 2026-06-15 + 35 days = 2026-07-20, the boundary day itself.
      expect(wide.summary.expiringCount).toBe(2)
      const zero = expectOk<CertificatesReportResponse>(
        await t.api.get(certificatesPath(t.orgId), {
          query: { withinDays: 0 },
        })
      )
      expect(zero.summary.expiringCount).toBe(0)
      expect(zero.summary.expiredCount).toBe(1)
      expectFailure(
        await t.api.get(certificatesPath(t.orgId), {
          query: { withinDays: 366 },
        }),
        422
      )
    })
  })

  /* ------------------------------------------------------------- Snapshots */
  describe("snapshots", () => {
    it("capture writes a new version each time and audits (D-REP-2/15)", async () => {
      const t = buildHarness()
      const first = expectOk<CaptureReportSnapshotResponse>(
        await t.api.post(capturePath(t.orgId), {
          json: { month: "2026-05-01" },
        }),
        201
      )
      expect(first.snapshot).toMatchObject({
        month: "2026-05-01",
        version: 1,
        status: "CAPTURED",
        entryCount: 4,
      })
      const second = expectOk<CaptureReportSnapshotResponse>(
        await t.api.post(capturePath(t.orgId), {
          json: { month: "2026-05-01" },
        }),
        201
      )
      expect(second.snapshot.version).toBe(2)
      expect(
        t.fake.activityLog.entries.filter(
          (e) => e.action === "hr_report.snapshot_captured"
        )
      ).toHaveLength(2)

      const list = expectOk<ReportSnapshotListResponse>(
        await t.api.get(snapshotsPath(t.orgId))
      )
      expect(list.pagination.total).toBe(2)
      expect(list.snapshots.map((s) => s.version)).toEqual([2, 1])
    })

    it("past month end answers from the snapshot, later changes do not rewrite it (AC1)", async () => {
      const t = buildHarness()
      expectOk(
        await t.api.post(capturePath(t.orgId), {
          json: { month: "2026-05-01" },
        }),
        201
      )
      t.fake.employee.addEmployee(
        makeReportEmployee({
          id: randomUUID(),
          name: "New Joiner",
          departmentId: t.ids.departmentOps,
          branchId: t.ids.branch,
          hireDate: "2026-06-14",
        })
      )
      const past = expectOk<HeadcountReportResponse>(
        await t.api.get(headcountPath(t.orgId), {
          query: { asOf: "2026-05-31" },
        })
      )
      expect(past.summary).toMatchObject({
        total: 4,
        answeredFrom: "snapshot",
        snapshotVersion: 1,
      })
      const live = expectOk<HeadcountReportResponse>(
        await t.api.get(headcountPath(t.orgId))
      )
      expect(live.summary.total).toBe(5)
    })

    it("future month and non-month-start captures are refused", async () => {
      const t = buildHarness()
      expectFailure(
        await t.api.post(capturePath(t.orgId), {
          json: { month: "2026-07-01" },
        }),
        422,
        ReportErrorCode.HR_REPORT_SNAPSHOT_INVALID_MONTH
      )
      // Not a month start: the contracts schema refuses it first.
      expectFailure(
        await t.api.post(capturePath(t.orgId), {
          json: { month: "2026-05-15" },
        }),
        422
      )
    })
  })

  /* ---------------------------------------------------------------- Export */
  describe("export", () => {
    it("returns CSV with content type and attachment disposition (D-REP-15)", async () => {
      const t = buildHarness()
      const res = await t.app.request(
        `/api${exportPath(t.orgId, "headcount")}`,
        { headers: { authorization: `Bearer ${t.actorId}` } }
      )
      expect(res.status).toBe(200)
      expect(res.headers.get("content-type")).toContain("text/csv")
      expect(res.headers.get("content-disposition")).toBe(
        'attachment; filename="hr-report-headcount.csv"'
      )
      const csv = await res.text()
      expect(csv).toContain("department,branch,status,count")
      expect(csv).toContain("Operations,Main,ACTIVE,2")
      expect(csv).not.toContain("national")
      expect(
        t.fake.activityLog.entries.filter(
          (e) => e.action === "hr_report.exported"
        )
      ).toHaveLength(1)
    })

    it("needs export plus the matching per-report key; refusals are JSON", async () => {
      const t = buildHarness()
      allowOnly(t, P.READ_HEADCOUNT)
      expectFailure(
        await t.api.get(exportPath(t.orgId, "headcount")),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      allowOnly(t, P.EXPORT)
      expectFailure(
        await t.api.get(exportPath(t.orgId, "headcount")),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      allowOnly(t, P.EXPORT, P.READ_TURNOVER)
      expectFailure(
        await t.api.get(exportPath(t.orgId, "headcount")),
        403,
        "ROLE_PERMISSION_DENIED"
      )
    })

    it("payroll export needs the sensitive leg, then refuses 503 as JSON (AC2)", async () => {
      const t = buildHarness()
      allowOnly(t, P.EXPORT, P.READ_PAYROLL_COST)
      expectFailure(
        await t.api.get(exportPath(t.orgId, "payroll_cost")),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      allowOnly(t, P.EXPORT, P.READ_PAYROLL_COST, P.READ_SENSITIVE)
      const refused = expectFailure(
        await t.api.get(exportPath(t.orgId, "payroll_cost")),
        503,
        ReportErrorCode.HR_REPORT_SOURCE_UNAVAILABLE
      )
      expect(refused.type).toBe("domain")
    })

    it("export of a report whose source is off refuses; unknown key is a validation refusal", async () => {
      const t = buildHarness()
      t.fake.modules.setState("hr_attendance", "disabled")
      expectFailure(
        await t.api.get(exportPath(t.orgId, "absence")),
        403,
        ReportErrorCode.HR_REPORT_SOURCE_MODULE_DISABLED
      )
      expectFailure(await t.api.get(exportPath(t.orgId, "nope")), 422)
    })
  })

  /* ---------------------------------------------------------- Period bounds */
  describe("period bounds (D-REP-16)", () => {
    it("from after to is invalid; over-long periods are refused per report", async () => {
      const t = buildHarness()
      expectFailure(
        await t.api.get(headcountPath(t.orgId), {
          query: { from: "2026-06-10", to: "2026-06-01" },
        }),
        422,
        ReportErrorCode.HR_REPORT_INVALID_PERIOD
      )
      expectFailure(
        await t.api.get(turnoverPath(t.orgId), {
          query: { from: "2025-01-01", to: "2026-06-15" },
        }),
        422,
        ReportErrorCode.HR_REPORT_PERIOD_TOO_LONG
      )
      expectFailure(
        await t.api.get(absencePath(t.orgId), {
          query: { from: "2026-01-01", to: "2026-06-15" },
        }),
        422,
        ReportErrorCode.HR_REPORT_PERIOD_TOO_LONG
      )
      // Exactly 92 days is inside the absence bound.
      expectOk(
        await t.api.get(absencePath(t.orgId), {
          query: { from: "2026-03-16", to: "2026-06-15" },
        })
      )
      // Page size is bounded by the contracts schema.
      expectFailure(
        await t.api.get(headcountPath(t.orgId), {
          query: { pageSize: 101 },
        }),
        422
      )
    })
  })

  /* ----------------------------------------------------------------- Scope */
  describe("scope (D-REP-5)", () => {
    it("own narrows, direct-reports adds one manager level, all is whole-org", async () => {
      const t = buildHarness()
      t.fake.scope.scope = "own"
      t.fake.scope.employeeId = t.ids.report
      const own = expectOk<HeadcountReportResponse>(
        await t.api.get(headcountPath(t.orgId))
      )
      expect(own.scope).toBe("own")
      expect(own.summary.total).toBe(1)

      t.fake.scope.scope = "direct-reports"
      t.fake.scope.employeeId = t.ids.manager
      const direct = expectOk<HeadcountReportResponse>(
        await t.api.get(headcountPath(t.orgId))
      )
      expect(direct.scope).toBe("direct-reports")
      // Manager + report + onLeave; suspended reports to nobody here.
      expect(direct.summary.total).toBe(3)

      t.fake.scope.scope = "all"
      t.fake.scope.employeeId = null
      const all = expectOk<HeadcountReportResponse>(
        await t.api.get(headcountPath(t.orgId))
      )
      expect(all.scope).toBe("all")
      expect(all.summary.total).toBe(4)
    })

    it("unlinked narrowed scope is 404, never a leak (D-SEC-10)", async () => {
      const t = buildHarness()
      seedLeaveBalances(t)
      t.fake.scope.scope = "own"
      t.fake.scope.employeeId = null
      // A narrowed actor with no linked employee row has no visible
      // report: data endpoints answer HR_REPORT_NOT_FOUND, not an
      // empty aggregate (#464).
      expectFailure(
        await t.api.get(headcountPath(t.orgId)),
        404,
        ReportErrorCode.HR_REPORT_NOT_FOUND
      )
      expectFailure(
        await t.api.get(leaveLiabilityPath(t.orgId)),
        404,
        ReportErrorCode.HR_REPORT_NOT_FOUND
      )
      // Export delegates to the same compute and inherits the 404;
      // the refused export writes no exported audit entry.
      expectFailure(
        await t.api.get(exportPath(t.orgId, "headcount")),
        404,
        ReportErrorCode.HR_REPORT_NOT_FOUND
      )
      expect(
        t.fake.activityLog.entries.filter(
          (e) => e.action === "hr_report.exported"
        )
      ).toEqual([])
      // Direct-reports scope is narrowed the same way when unlinked.
      t.fake.scope.scope = "direct-reports"
      expectFailure(
        await t.api.get(headcountPath(t.orgId)),
        404,
        ReportErrorCode.HR_REPORT_NOT_FOUND
      )
      // The catalog and snapshot list carry scope labels only and
      // stay readable for the same actor (D-SEC-10 untouched legs).
      const catalog = expectOk<ReportCatalogResponse>(
        await t.api.get(catalogPath(t.orgId))
      )
      expect(catalog.scope).toBe("direct-reports")
      const snapshots = expectOk<ReportSnapshotListResponse>(
        await t.api.get(snapshotsPath(t.orgId))
      )
      expect(snapshots.scope).toBe("direct-reports")
    })

    it("own scope narrows leave liability and snapshot reads", async () => {
      const t = buildHarness()
      seedLeaveBalances(t)
      expectOk(
        await t.api.post(capturePath(t.orgId), {
          json: { month: "2026-05-01" },
        }),
        201
      )
      t.fake.scope.scope = "own"
      t.fake.scope.employeeId = t.ids.manager
      const liability = expectOk<LeaveLiabilityReportResponse>(
        await t.api.get(leaveLiabilityPath(t.orgId))
      )
      expect(liability.summary).toEqual({
        employeeCount: 1,
        totalHalfUnits: 21,
      })
      const past = expectOk<HeadcountReportResponse>(
        await t.api.get(headcountPath(t.orgId), {
          query: { asOf: "2026-05-31" },
        })
      )
      expect(past.summary.total).toBe(1)
      expect(past.summary.answeredFrom).toBe("snapshot")
    })
  })

  /* ---------------------------------------------------------- Org isolation */
  describe("organization isolation", () => {
    it("snapshots do not cross organizations; permission checks carry the path org", async () => {
      const t = buildHarness()
      const otherOrg = randomUUID()
      expectOk(
        await t.api.post(capturePath(t.orgId), {
          json: { month: "2026-05-01" },
        }),
        201
      )
      const otherList = expectOk<ReportSnapshotListResponse>(
        await t.api.get(snapshotsPath(otherOrg))
      )
      expect(otherList.snapshots).toEqual([])
      expect(otherList.pagination.total).toBe(0)
      expectFailure(
        await t.api.get(headcountPath(otherOrg), {
          query: { asOf: "2026-05-31" },
        }),
        404,
        ReportErrorCode.HR_REPORT_SNAPSHOT_NOT_FOUND
      )
      expect(
        t.fake.permissions.checks.some((check) => check.orgId === otherOrg)
      ).toBe(true)
    })
  })

  /* ------------------------------------------------------- Dashboard widgets */
  describe("dashboard widget handlers (D-REP-13, AC3)", () => {
    const ctx = (t: Harness) => ({
      orgId: t.orgId,
      userId: t.actorId,
      range: {} as never,
      period: { from: "2026-06-01", to: "2026-06-15" },
      previous: null,
      today: "2026-06-15",
      currency: "EGP",
      compare: false,
      granted: [],
      modules: {},
    })

    it("handler data shapes are exact, scope rides beside the data", async () => {
      const t = buildHarness()
      seedAbsence(t)
      seedLeaveBalances(t)
      const handlers = createHrHandlers(t.service)

      const headcount = await handlers.hr_headcount(ctx(t))
      expect(headcount.success).toBe(true)
      if (headcount.success) {
        expect(headcount.data).toEqual({
          total: 4,
          hires: 1,
          terminations: 1,
          netMovement: 0,
          asOf: "2026-06-15",
          scope: "organization",
        })
      }
      const liability = await handlers.hr_leave_liability(ctx(t))
      expect(liability.success && liability.data).toEqual({
        employeeCount: 4,
        totalHalfUnits: 39,
        scope: "organization",
      })
      const absence = await handlers.hr_absence(ctx(t))
      expect(absence.success).toBe(true)
      if (absence.success) {
        expect(Object.keys(absence.data).sort()).toEqual(
          [
            "absentDays",
            "absenceBasisPoints",
            "expectedEmployeeDays",
            "from",
            "lateCount",
            "scope",
            "to",
          ].sort()
        )
      }
    })

    it("scope-narrowed widget data is partial; source off fails, never zero", async () => {
      const t = buildHarness()
      const handlers = createHrHandlers(t.service)
      t.fake.scope.scope = "own"
      t.fake.scope.employeeId = t.ids.manager
      const partial = await handlers.hr_headcount(ctx(t))
      expect(partial.success && partial.data.scope).toBe("partial")
      expect(partial.success && partial.data.total).toBe(1)

      // Unlinked narrowed scope: the widget inherits the report
      // 404 (D-SEC-10), translated to the dashboard namespace.
      t.fake.scope.employeeId = null
      const unlinked = await handlers.hr_headcount(ctx(t))
      expect(unlinked.success).toBe(false)
      if (!unlinked.success) {
        expect(unlinked.error).toBe("DASHBOARD_WIDGET_NOT_FOUND")
      }

      t.fake.scope.scope = "all"
      t.fake.scope.employeeId = null
      t.fake.modules.setState("hr_attendance", "disabled")
      const failed = await handlers.hr_absence(ctx(t))
      expect(failed.success).toBe(false)
      if (!failed.success) {
        // The dashboard handler translates reports refusals to the
        // dashboard namespace its route maps; an untranslated
        // HR_REPORT_* code fell through to a 500 (CI fix round 3).
        expect(failed.error).toBe("DASHBOARD_MODULE_NOT_ENABLED")
      }
    })
  })

  /* -------------------------------------------------------------- canDisable */
  describe("canDisable (D-REP-14)", () => {
    it("always allows: no drafts, snapshot history never blocks", async () => {
      const t = buildHarness()
      expectOk(
        await t.api.post(capturePath(t.orgId), {
          json: { month: "2026-05-01" },
        }),
        201
      )
      await expect(canDisableReports({}, t.orgId)).resolves.toEqual({
        allowed: true,
        blockers: [],
      })
      await expect(
        reportsModuleFacts({} as never, t.orgId)
      ).resolves.toEqual([])
    })
  })
})

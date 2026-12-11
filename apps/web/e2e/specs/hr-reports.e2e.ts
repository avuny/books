import type { APIRequestContext, Page, TestInfo } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import {
  acceptInvitation,
  createOrganization,
  getViewerRoleId,
  inviteMember,
  registerAccount,
  setModule,
  switchModuleOff,
  uniqueId,
  type Account,
} from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"
import { enableHrReports } from "../support/hr-modules.ts"

const t = copy("reports")
const tAr = copyLocale("reports", "ar")
const tDashboard = copy("dashboard")
const tDashboardAr = copyLocale("dashboard", "ar")

// HR 14 HR reports and dashboard widgets (#476): real browser, real
// API, real database. Each test arranges its own org and enables
// hr_core + hr_attendance + hr_leave + hr_training + hr_reports
// through the e2e-only DB helper (no HTTP endpoint, no plan change),
// so the journeys are order-independent; the module is switched off
// again only in the journey that tests the switch.
//
// Acceptance criteria (reports SPEC section 8): AC1 headcount at a
// past month end matches the snapshot; AC2 a caller without the
// sensitive leg cannot open payroll cost; AC3 widgets distinguish
// loading, failure and real zero; AC4 reports never read another
// module's tables directly — a review check, not something a browser
// can prove, so this spec asserts its observable shadow (no
// sensitive field in any report payload or CSV export) and the
// import list is stated in the PR. The remaining journeys cover the
// report set (turnover, absence/lateness, leave liability,
// certificates), the module gate and the Viewer plain-read hub.
//
// Payroll cost (D-REP-1/4): payroll #469 is not merged, so the report
// is a gated shell. Without read_sensitive:hr-report it is locked
// and no figure is reachable; with both legs the endpoint returns
// the source-unavailable refusal and still no salary figure is
// invented. Both legs are asserted below.
//
// Snapshot capture (D-REP-2) freezes the counted set at capture time
// under the requested month, so AC1 captures the previous month,
// then changes the live set (one more hire) and reads the past month
// end back: the answer must still be the snapshot's, named as such.
//
// Scope dependency (#464 scoped grants): the default scope resolver
// returns "all" for every permissioned actor, so the scope-404
// visibility leg cannot be exercised end to end until #464 lands —
// see the test.fixme at the end of this file. Own / direct-reports
// legs, and the widgets' partial-scope label, are fake-covered in
// the server spec tests meanwhile; the AC3 journey therefore proves
// value / real-zero / failure live and names partial as not
// seedable until #464. AC3 failure is a genuine load failure
// (route-interception 500 on the widget endpoint, dashboard-retry
// precedent): a widget whose source module is off is omitted from
// the layout (D-REP-13), not an error card, and the journey asserts
// that absence distinctly from both zero and failure.
//
// Screenshots: one en + ar pair per acceptance criterion and one
// each for the report set, the disabled gate and the Viewer hub
// (snap helper, training precedent — the Playwright config only
// screenshots on failure), named
// reports-<criterion>-<org>-<language>-light-desktop so the set is
// attributable to this org and run; the coordinator records the
// head commit beside the inspected set on the PR (screenshot rule).
// No axe leg: the performance/training template carries none, and
// this spec follows it (attendance owns the axe layout journey).
//
// Seed helpers are kept in this spec until a second spec needs them
// (training precedent). Paths are the servers' final routes: each
// router mounts at its module segment and the route files carry the
// full /organizations/{orgId}/hr/... paths, so live URLs are
// /api/reports/organizations/{orgId}/hr/reports/... (etc.). The
// module switch lives on the organization-module router, mounted at
// /organizationModule.

const REPORTS_BASE = (orgId: string) =>
  `/reports/organizations/${orgId}/hr/reports`
const EMPLOYEE_BASE = (orgId: string) =>
  `/employee/organizations/${orgId}/hr/employees`
const DEPARTMENT_BASE = (orgId: string) =>
  `/orgStructure/organizations/${orgId}/hr/departments`
const BRANCH_BASE = (orgId: string) =>
  `/orgStructure/organizations/${orgId}/hr/branches`
const SHIFTS_BASE = (orgId: string) =>
  `/attendance/organizations/${orgId}/hr/shifts`
const SHIFT_ASSIGNMENTS_BASE = (orgId: string) =>
  `/attendance/organizations/${orgId}/hr/shift-assignments`
const ATTENDANCE_BASE = (orgId: string) =>
  `/attendance/organizations/${orgId}/hr/attendance`
const LEAVE_TYPES_BASE = (orgId: string) =>
  `/leave/organizations/${orgId}/hr/leave-types`
const LEAVE_LEDGER_BASE = (orgId: string) =>
  `/leave/organizations/${orgId}/hr/leave-ledger`
const LEAVE_REQUESTS_BASE = (orgId: string) =>
  `/leave/organizations/${orgId}/hr/leave-requests`
const COURSES_BASE = (orgId: string) =>
  `/training/organizations/${orgId}/hr/training/courses`
const CERTIFICATIONS_BASE = (orgId: string) =>
  `/training/organizations/${orgId}/hr/certifications`
const MODULE_SWITCH_BASE = (orgId: string) =>
  `/organizationModule/organizations/${orgId}/modules`

interface Envelope<T> {
  success: boolean
  data: T
}

interface ErrorBody {
  success: boolean
  code?: string
  error?: { code?: string }
}

async function apiPost<T>(
  request: APIRequestContext,
  path: string,
  data: unknown,
  token: string,
): Promise<T> {
  const res = await request.post(`${API_URL}/api${path}`, {
    data,
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `POST ${path} failed: ${res.status()} ${JSON.stringify(body)}`,
    )
  }
  return body.data
}

async function apiPostNoBody<T>(
  request: APIRequestContext,
  path: string,
  token: string,
): Promise<T> {
  const res = await request.post(`${API_URL}/api${path}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `POST ${path} failed: ${res.status()} ${JSON.stringify(body)}`,
    )
  }
  return body.data
}

async function apiGet<T>(
  request: APIRequestContext,
  path: string,
  token: string,
): Promise<T> {
  const res = await request.get(`${API_URL}/api${path}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `GET ${path} failed: ${res.status()} ${JSON.stringify(body)}`,
    )
  }
  return body.data
}

async function apiGetExpectError(
  request: APIRequestContext,
  path: string,
  token: string,
): Promise<{ status: number; code: string; text: string }> {
  const res = await request.get(`${API_URL}/api${path}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  const text = await res.text()
  const body = JSON.parse(text || "{}") as ErrorBody
  if (res.ok() && body.success) {
    throw new Error(`GET ${path} unexpectedly succeeded`)
  }
  // The API envelope carries the code at the top level
  // (`handleResult` returns `{ success: false, code, message, type }`).
  return {
    status: res.status(),
    code: body.code ?? body.error?.code ?? "",
    text,
  }
}

async function apiPatch<T>(
  request: APIRequestContext,
  path: string,
  data: unknown,
  token: string,
): Promise<T> {
  const res = await request.patch(`${API_URL}/api${path}`, {
    data,
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `PATCH ${path} failed: ${res.status()} ${JSON.stringify(body)}`,
    )
  }
  return body.data
}

/**
 * The organization-local calendar date `offsetDays` from today.
 * `createOrganization` pins the org timezone to UTC, so the zone is
 * named here rather than read from the runner's clock: the server
 * computes business dates in `organizations.timezone` (D-REP-16)
 * and the seed dates must be relative to that same day.
 */
function orgDate(offsetDays: number): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date())
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value)
  const day = new Date(
    Date.UTC(get("year"), get("month") - 1, get("day") + offsetDays),
  )
  return day.toISOString().slice(0, 10)
}

/** Previous calendar month as `YYYY-MM` and its last day. */
function previousMonth(): { month: string; monthEnd: string } {
  const [year, month] = orgDate(0).split("-").map(Number)
  const end = new Date(Date.UTC(year, month - 1, 0))
  const monthEnd = end.toISOString().slice(0, 10)
  return { month: monthEnd.slice(0, 7), monthEnd }
}

/** Monday..today of the current UTC week, working days only. */
function currentWeekWorkingDays(): string[] {
  const today = new Date(`${orgDate(0)}T00:00:00Z`)
  const monday = new Date(today)
  monday.setUTCDate(today.getUTCDate() - ((today.getUTCDay() + 6) % 7))
  const days: string[] = []
  for (
    let cursor = new Date(monday);
    cursor <= today;
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  ) {
    const weekday = cursor.getUTCDay()
    if (weekday !== 0 && weekday !== 6) {
      days.push(cursor.toISOString().slice(0, 10))
    }
  }
  // Run on a weekend: the completed Mon..Fri week is the period.
  if (days.length === 0 || today.getUTCDay() === 0 || today.getUTCDay() === 6) {
    const friday = new Date(monday)
    friday.setUTCDate(monday.getUTCDate() + 4)
    const week: string[] = []
    for (let offset = 0; offset < 5; offset += 1) {
      const day = new Date(monday)
      day.setUTCDate(monday.getUTCDate() + offset)
      if (day <= friday) week.push(day.toISOString().slice(0, 10))
    }
    return week
  }
  return days
}

interface Employee {
  id: string
  status: string
  firstNameEn: string
}

async function createEmployee(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: {
    firstNameEn: string
    hireDate: string
    departmentId?: string
    branchId?: string
    activate?: boolean
  },
): Promise<Employee> {
  const employee = await apiPost<Employee>(
    request,
    EMPLOYEE_BASE(orgId),
    {
      firstNameEn: data.firstNameEn,
      lastNameEn: "Employee",
      firstNameAr: "موظف",
      lastNameAr: "اختبار",
      hireDate: data.hireDate,
      departmentId: data.departmentId ?? null,
      branchId: data.branchId ?? null,
    },
    account.accessToken,
  )
  if (data.activate === false) return employee
  return apiPatch<Employee>(
    request,
    `${EMPLOYEE_BASE(orgId)}/${employee.id}`,
    { status: "ACTIVE" },
    account.accessToken,
  )
}

async function createDepartment(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  nameEn: string,
): Promise<{ id: string; nameEn: string }> {
  return apiPost(
    request,
    DEPARTMENT_BASE(orgId),
    {
      code: `DEPT-${uniqueId().slice(0, 8)}`,
      nameEn,
      nameAr: nameEn,
    },
    account.accessToken,
  )
}

async function createBranch(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  name: string,
): Promise<{ id: string; name: string }> {
  return apiPost(
    request,
    BRANCH_BASE(orgId),
    { code: `BR-${uniqueId().slice(0, 8)}`, name },
    account.accessToken,
  )
}

/**
 * A member with exactly the grants named. Register BEFORE inviting:
 * the invitation service's sign-up auto-link has no caller in the
 * sign-up / OTP-verify paths, so an invitation created for an
 * unregistered identifier never gets `invitee_user_id` set and
 * accept-by-id 404s (training precedent).
 */
async function inviteMemberWithGrants(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  grants: { resource: string; action: string }[],
  roleName: string,
): Promise<Account> {
  const role = await apiPost<{ id: string }>(
    request,
    `/roles/organizations/${orgId}/roles`,
    {
      name: `${roleName} ${uniqueId().slice(0, 8)}`,
      permissions: grants,
    },
    account.accessToken,
  )
  const identifier = `e2e-${roleName.toLowerCase()}-${uniqueId()}@example.com`
  const member = await registerAccount(request, identifier)
  const invitation = await inviteMember(
    request,
    account,
    orgId,
    identifier,
    role.id,
  )
  await acceptInvitation(request, member, invitation.id)
  return member
}

/** A fresh page signed in as `account` (the fixture page is the owner). */
async function pageAs(page: Page, account: Account): Promise<Page> {
  const memberPage = await page.context().newPage()
  await memberPage.addInitScript(
    (token) => localStorage.setItem("accessToken", token),
    account.accessToken,
  )
  return memberPage
}

/** Attach a full-page screenshot to the test report (CI artifacts). */
async function snap(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true }),
    contentType: "image/png",
  })
}

/**
 * The en + ar screenshot pair for one criterion: a fresh page per
 * locale at desktop size, light theme, signed in as the owner;
 * `prepare` drives the variant page to the state being photographed
 * and asserts its localized copy before the shot. Resets the shared
 * page's locale afterwards (the variant loop leaves i18nextLng=ar in
 * the shared localStorage — the #473 fix-round lesson).
 */
async function snapVariants(
  page: Page,
  testInfo: TestInfo,
  account: Account,
  orgId: string,
  slug: string,
  prepare: (
    variantPage: Page,
    tt: (key: string) => string,
    locale: "en" | "ar",
  ) => Promise<void>,
) {
  for (const variant of [
    { name: "en-light-desktop", locale: "en" },
    { name: "ar-light-desktop", locale: "ar" },
  ] as const) {
    const variantPage = await page.context().newPage()
    await variantPage.setViewportSize({ width: 1280, height: 720 })
    await variantPage.addInitScript(
      ([token, locale]) => {
        localStorage.setItem("accessToken", token)
        localStorage.setItem("i18nextLng", locale)
        localStorage.setItem("theme", "light")
      },
      [account.accessToken, variant.locale],
    )
    await prepare(
      variantPage,
      variant.locale === "ar" ? tAr : t,
      variant.locale,
    )
    await snap(
      variantPage,
      testInfo,
      `reports-${slug}-${orgId.slice(0, 8)}-${variant.name}`,
    )
    await variantPage.close()
  }
  // Reset the shared locale. The shared page may never have
  // navigated (the Viewer journey drives a member page and only
  // photographs variants), leaving it on about:blank where
  // localStorage access throws SecurityError; ensure an origin
  // first, on a throwaway page so the shared page is undisturbed.
  if (/^https?:/.test(page.url())) {
    await page.evaluate(() => localStorage.setItem("i18nextLng", "en"))
  } else {
    const resetPage = await page.context().newPage()
    await resetPage.goto(`/organization/${orgId}`)
    await resetPage.evaluate(() => localStorage.setItem("i18nextLng", "en"))
    await resetPage.close()
  }
}

const REPORT_KEYS = [
  "headcount",
  "turnover",
  "absence",
  "leave_liability",
  "payroll_cost",
  "certificates",
] as const

/** Open the hub and wait for the catalog-driven selector. */
async function openHub(
  page: Page,
  orgId: string,
  tt: (key: string) => string = t,
) {
  await page.goto(`/organization/${orgId}/hr/reports`)
  await expect(
    page.getByRole("heading", { level: 1, name: tt("title") }),
  ).toBeVisible()
  await expect(
    page.getByRole("group", { name: tt("title") }),
  ).toBeVisible()
}

/** Select one report card in the catalog selector. */
async function selectReport(
  page: Page,
  tt: (key: string) => string,
  reportKey: (typeof REPORT_KEYS)[number],
) {
  await page
    .getByRole("group", { name: tt("title") })
    .getByRole("button", { name: new RegExp(tt(`reports.${reportKey}`)) })
    .click()
}

/**
 * The summary stat value rendered beside its label (dl dt/dd pair).
 * The dt must match the label EXACTLY (anchored, escaped): substring
 * matching lets one stat's label claim another stat whose label
 * contains it. The scope stat is labelled "Scope" (summary.scope),
 * never the report name, so no two dt terms collide (CI fix round 3:
 * scope dt "Turnover" vs turnover-rate dt "Turnover").
 */
function summaryValue(page: Page, label: string) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const exact = new RegExp(`^${escaped}$`)
  return page
    .locator("dl > div")
    .filter({ has: page.locator("dt", { hasText: exact }) })
    .locator("dd")
}

/** No sensitive field name may appear in a report payload/export. */
function expectNoSensitiveFields(text: string) {
  for (const field of [
    "nationalId",
    "birthDate",
    "bankAccount",
    "salary",
    "compensation",
    "payslip",
    "certificateNumber",
  ]) {
    expect(text, `payload must not carry ${field}`).not.toContain(field)
  }
}

test.describe("hr reports (real browser, real API, real database)", () => {
  test("AC1: catalog, headcount movement, snapshot past month end, filters, chart and CSV export", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrReports(org.id)

    const suffix = uniqueId().slice(0, 6)
    const ops = await createDepartment(
      request,
      account,
      org.id,
      `Operations ${suffix}`,
    )
    const people = await createDepartment(
      request,
      account,
      org.id,
      `People ${suffix}`,
    )
    const north = await createBranch(request, account, org.id, `North ${suffix}`)
    const south = await createBranch(request, account, org.id, `South ${suffix}`)

    // Counted set: three ACTIVE (two hired inside the period, one
    // long-standing). One long-standing employee is terminated today
    // (movement + turnover denominator), one DRAFT never counts.
    await createEmployee(request, account, org.id, {
      firstNameEn: `Alpha${suffix}`,
      hireDate: orgDate(-10),
      departmentId: ops.id,
      branchId: north.id,
    })
    await createEmployee(request, account, org.id, {
      firstNameEn: `Bravo${suffix}`,
      hireDate: orgDate(-10),
      departmentId: ops.id,
      branchId: north.id,
    })
    await createEmployee(request, account, org.id, {
      firstNameEn: `Charlie${suffix}`,
      hireDate: orgDate(-400),
      departmentId: people.id,
      branchId: south.id,
    })
    const leaver = await createEmployee(request, account, org.id, {
      firstNameEn: `Delta${suffix}`,
      hireDate: orgDate(-400),
      departmentId: ops.id,
      branchId: north.id,
    })
    await apiPost(
      request,
      `${EMPLOYEE_BASE(org.id)}/${leaver.id}/terminate`,
      { reason: "E2E seed termination" },
      account.accessToken,
    )
    await createEmployee(request, account, org.id, {
      firstNameEn: `Draft${suffix}`,
      hireDate: orgDate(-10),
      departmentId: ops.id,
      branchId: north.id,
      activate: false,
    })

    // Catalog: exactly the six SPEC reports; payroll cost is the
    // only unavailable one while #469 is unmerged (D-REP-1/7).
    const catalog = await apiGet<{
      reports: {
        reportKey: string
        permitted: boolean
        source: { availability: string }
      }[]
    }>(request, `${REPORTS_BASE(org.id)}/catalog`, account.accessToken)
    expect(catalog.reports.map((entry) => entry.reportKey)).toEqual([
      ...REPORT_KEYS,
    ])
    for (const entry of catalog.reports) {
      expect(entry.permitted, entry.reportKey).toBe(true)
      expect(entry.source.availability, entry.reportKey).toBe(
        entry.reportKey === "payroll_cost" ? "SOURCE_UNAVAILABLE" : "AVAILABLE",
      )
    }

    // Headcount + movement over the last 30 days, exact at the API.
    const period = `from=${orgDate(-30)}&to=${orgDate(0)}`
    const headcount = await apiGet<{
      scope: string
      summary: {
        total: number
        hires: number
        terminations: number
        netMovement: number
        answeredFrom: string
      }
      rows: { departmentName: string | null; count: number }[]
    }>(
      request,
      `${REPORTS_BASE(org.id)}/headcount?${period}`,
      account.accessToken,
    )
    expect(headcount.scope).toBe("all")
    expect(headcount.summary).toMatchObject({
      total: 3,
      hires: 2,
      terminations: 1,
      netMovement: 1,
    })
    expectNoSensitiveFields(JSON.stringify(headcount))

    // Turnover: 1 termination over average opening (2) / closing (3)
    // counted headcount = 40.00% exactly (D-REP-9).
    const turnover = await apiGet<{
      summary: {
        openingHeadcount: number
        closingHeadcount: number
        terminations: number
        basisPoints: number | null
      }
    }>(
      request,
      `${REPORTS_BASE(org.id)}/turnover?${period}`,
      account.accessToken,
    )
    expect(turnover.summary).toMatchObject({
      openingHeadcount: 2,
      closingHeadcount: 3,
      terminations: 1,
      basisPoints: 4000,
    })

    await openHub(page, org.id)
    for (const reportKey of REPORT_KEYS) {
      await expect(
        page
          .getByRole("group", { name: t("title") })
          .getByRole("button", {
            name: new RegExp(t(`reports.${reportKey}`)),
          }),
      ).toBeVisible()
    }
    // Headcount is the default report: totals on screen, and the
    // movement for the same 30-day period once it is filled in
    // (no period means no movement window, D-REP-8). The From/To
    // date inputs are addressed by role: a bare getByLabel("To")
    // also matches the sidebar rail's "Toggle Sidebar" button.
    await expect(summaryValue(page, t("summary.totalHeadcount"))).toHaveText(
      "3",
    )
    await page
      .getByRole("textbox", { name: t("filters.from"), exact: true })
      .fill(orgDate(-30))
    await page
      .getByRole("textbox", { name: t("filters.to"), exact: true })
      .fill(orgDate(0))
    await expect(summaryValue(page, t("summary.hires"))).toHaveText("2")
    await expect(summaryValue(page, t("summary.terminations"))).toHaveText(
      "1",
    )
    await expect(summaryValue(page, t("summary.netMovement"))).toHaveText("1")
    await expect(page.getByRole("cell", { name: ops.nameEn })).toBeVisible()
    await expect(
      page.getByRole("cell", { name: people.nameEn }),
    ).toBeVisible()

    // Department + branch filters narrow to the Ops/North pair;
    // clearing restores the whole organization.
    await page.getByLabel(t("filters.department")).selectOption(ops.id)
    await page.getByLabel(t("filters.branch")).selectOption(north.id)
    await expect(summaryValue(page, t("summary.totalHeadcount"))).toHaveText(
      "2",
    )
    await expect(page.getByRole("cell", { name: people.nameEn })).toHaveCount(
      0,
    )
    await page
      .getByRole("button", { name: t("actions.clearFilters") })
      .click()
    await expect(summaryValue(page, t("summary.totalHeadcount"))).toHaveText(
      "3",
    )

    // Table/chart toggle: the chart is labelled list items carrying
    // the same exact values, never a canvas-only picture.
    await page
      .getByRole("button", { name: tDashboard("ui.viewAsChart") })
      .click()
    await expect(
      page.getByRole("listitem").filter({ hasText: ops.nameEn }),
    ).toBeVisible()
    await page
      .getByRole("button", { name: tDashboard("ui.viewAsTable") })
      .click()
    await expect(page.getByRole("table").first()).toBeVisible()

    // CSV export downloads the bounded rows: header + seeded
    // department present, no sensitive column (AC4 shadow, D-REP-15).
    const downloadPromise = page.waitForEvent("download")
    await page
      .getByRole("button", {
        name: t("export.title").replace("{report}", t("reports.headcount")),
      })
      .click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toMatch(/\.csv$/)
    const stream = await download.createReadStream()
    const chunks: Buffer[] = []
    for await (const chunk of stream) chunks.push(chunk as Buffer)
    const csv = Buffer.concat(chunks).toString("utf8")
    expect(csv).toContain(ops.nameEn)
    expect(csv).toContain(people.nameEn)
    expectNoSensitiveFields(csv)

    // Snapshot capture for the previous month through the UI, then
    // history shows one immutable version with three entries.
    const { month, monthEnd } = previousMonth()
    await page.getByLabel(t("columns.month")).fill(month)
    await page
      .getByRole("button", { name: t("actions.captureSnapshot") })
      .click()
    await expect(page.getByText(t("snapshots.captured"))).toBeVisible()
    const snapshots = await apiGet<{
      items?: { month: string; version: number; entryCount: number }[]
      snapshots?: { month: string; version: number; entryCount: number }[]
      total: number
    }>(request, `${REPORTS_BASE(org.id)}/snapshots`, account.accessToken)
    const snapshotRows = snapshots.items ?? snapshots.snapshots ?? []
    expect(snapshotRows).toHaveLength(1)
    expect(snapshotRows[0]).toMatchObject({
      month: `${month}-01`,
      version: 1,
      entryCount: 3,
    })

    // The live set changes; the past month end must not (AC1).
    await createEmployee(request, account, org.id, {
      firstNameEn: `Echo${suffix}`,
      hireDate: orgDate(0),
      departmentId: people.id,
      branchId: south.id,
    })
    const past = await apiGet<{
      summary: { total: number; answeredFrom: string }
    }>(
      request,
      `${REPORTS_BASE(org.id)}/headcount?asOf=${monthEnd}`,
      account.accessToken,
    )
    expect(past.summary.total).toBe(3)
    // Contracts HEADCOUNT_SOURCES is lowercase ("snapshot" | "live").
    expect(past.summary.answeredFrom).toBe("snapshot")
    const live = await apiGet<{
      summary: { total: number; answeredFrom: string }
    }>(request, `${REPORTS_BASE(org.id)}/headcount`, account.accessToken)
    expect(live.summary.total).toBe(4)
    expect(live.summary.answeredFrom).toBe("live")

    // Same read through the hub's as-of filter, named as snapshot.
    await page.getByLabel(t("filters.asOf")).fill(monthEnd)
    await expect(summaryValue(page, t("summary.totalHeadcount"))).toHaveText(
      "3",
    )
    await expect(
      page.getByText(t("summary.answeredFromSnapshot")),
    ).toBeVisible()
    await page.getByLabel(t("filters.asOf")).fill("")

    await snapVariants(
      page,
      testInfo,
      account,
      org.id,
      "ac1-headcount-snapshot",
      async (variantPage, tt) => {
        await openHub(variantPage, org.id, tt)
        await expect(
          summaryValue(variantPage, tt("summary.totalHeadcount")),
        ).toHaveText("4")
        await expect(
          variantPage.getByRole("heading", {
            name: tt("snapshots.title"),
          }),
        ).toBeVisible()
      },
    )
  })

  test("report set: absence and lateness, leave liability days, certificates expiring and mandatory gap", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrReports(org.id)
    const suffix = uniqueId().slice(0, 6)
    const dept = await createDepartment(
      request,
      account,
      org.id,
      `Field ${suffix}`,
    )
    const first = await createEmployee(request, account, org.id, {
      firstNameEn: `First${suffix}`,
      hireDate: orgDate(-400),
      departmentId: dept.id,
    })
    const second = await createEmployee(request, account, org.id, {
      firstNameEn: `Second${suffix}`,
      hireDate: orgDate(-400),
      departmentId: dept.id,
    })

    // Absence/lateness (D-REP-10): both employees on a Mon-Fri
    // 09:00-17:00 shift for the current week. First attends the last
    // working day 30 minutes late; second has approved leave on the
    // first working day. Everything else expected is absent.
    const workingDays = currentWeekWorkingDays()
    const shift = await apiPost<{ id: string }>(
      request,
      SHIFTS_BASE(org.id),
      {
        code: `SHIFT-${suffix}`,
        nameEn: `Day shift ${suffix}`,
        nameAr: `Day shift ${suffix}`,
        startTime: "09:00",
        endTime: "17:00",
        weeklyOffDays: [0, 6],
      },
      account.accessToken,
    )
    for (const employee of [first, second]) {
      await apiPost(
        request,
        SHIFT_ASSIGNMENTS_BASE(org.id),
        {
          employeeId: employee.id,
          shiftId: shift.id,
          effectiveFrom: orgDate(-30),
        },
        account.accessToken,
      )
    }
    const attendedDay = workingDays[workingDays.length - 1]
    const record = await apiPost<{ id: string }>(
      request,
      `${ATTENDANCE_BASE(org.id)}/clock-in`,
      {
        employeeId: first.id,
        workDate: attendedDay,
        checkInAt: `${attendedDay}T09:30:00.000Z`,
      },
      account.accessToken,
    )
    await apiPost(
      request,
      `${ATTENDANCE_BASE(org.id)}/${record.id}/clock-out`,
      { checkOutAt: `${attendedDay}T17:00:00.000Z` },
      account.accessToken,
    )

    // Leave: one ACTIVE type. Balances 10 + 2.5 days seed the
    // liability; second's approved day comes out of a separate type
    // so the liability figure stays exact.
    const liabilityType = await apiPost<{ id: string }>(
      request,
      LEAVE_TYPES_BASE(org.id),
      {
        code: `ANNUAL_${suffix}`,
        nameEn: `Annual leave ${suffix}`,
        nameAr: "إجازة سنوية",
        paid: true,
        requiresAttachment: false,
        maxConsecutiveDays: null,
      },
      account.accessToken,
    )
    await apiPatch(
      request,
      `${LEAVE_TYPES_BASE(org.id)}/${liabilityType.id}`,
      { status: "ACTIVE" },
      account.accessToken,
    )
    for (const [employee, halfUnits] of [
      [first, 20],
      [second, 5],
    ] as const) {
      await apiPost(
        request,
        `${LEAVE_LEDGER_BASE(org.id)}/adjust`,
        {
          employeeId: employee.id,
          leaveTypeId: liabilityType.id,
          entryType: "ADJUSTMENT",
          quantityHalfUnits: halfUnits,
          reason: "E2E seed",
          effectiveDate: orgDate(-30),
        },
        account.accessToken,
      )
    }
    const absenceType = await apiPost<{ id: string }>(
      request,
      LEAVE_TYPES_BASE(org.id),
      {
        code: `SICK_${suffix}`,
        nameEn: `Sick leave ${suffix}`,
        nameAr: "إجازة مرضية",
        paid: true,
        requiresAttachment: false,
        maxConsecutiveDays: null,
      },
      account.accessToken,
    )
    await apiPatch(
      request,
      `${LEAVE_TYPES_BASE(org.id)}/${absenceType.id}`,
      { status: "ACTIVE" },
      account.accessToken,
    )
    await apiPost(
      request,
      `${LEAVE_LEDGER_BASE(org.id)}/adjust`,
      {
        employeeId: second.id,
        leaveTypeId: absenceType.id,
        entryType: "ADJUSTMENT",
        quantityHalfUnits: 10,
        reason: "E2E seed",
        effectiveDate: orgDate(-30),
      },
      account.accessToken,
    )
    // The requester creates/submits; the owner decides (H12).
    const requester = await inviteMemberWithGrants(
      request,
      account,
      org.id,
      [
        { resource: "hr_leave_request", action: "create" },
        { resource: "hr_leave_request", action: "read" },
        { resource: "hr_leave_request", action: "list" },
        { resource: "hr_leave_request", action: "update" },
        { resource: "hr_leave_type", action: "list" },
        { resource: "hr_leave_type", action: "read" },
        { resource: "employee", action: "list" },
        { resource: "employee", action: "read" },
      ],
      "Reports-requester",
    )
    const leaveDay = workingDays[0]
    const leaveRequest = await apiPost<{ id: string }>(
      request,
      LEAVE_REQUESTS_BASE(org.id),
      {
        employeeId: second.id,
        leaveTypeId: absenceType.id,
        startDate: leaveDay,
        endDate: leaveDay,
        reason: "E2E approved absence",
      },
      requester.accessToken,
    )
    await apiPostNoBody(
      request,
      `${LEAVE_REQUESTS_BASE(org.id)}/${leaveRequest.id}/submit`,
      requester.accessToken,
    )
    await apiPost(
      request,
      `${LEAVE_REQUESTS_BASE(org.id)}/${leaveRequest.id}/decide`,
      { decision: "APPROVED" },
      account.accessToken,
    )

    const expectedDays = workingDays.length * 2
    const absence = await apiGet<{
      summary: {
        expectedEmployeeDays: number
        attendedDays: number
        absentDays: number
        approvedLeaveDays: number
        lateCount: number
        lateMinutes: number
      }
    }>(
      request,
      `${REPORTS_BASE(org.id)}/absence?from=${workingDays[0]}&to=${orgDate(0)}`,
      account.accessToken,
    )
    expect(absence.summary).toMatchObject({
      expectedEmployeeDays: expectedDays,
      attendedDays: 1,
      absentDays: expectedDays - 2,
      approvedLeaveDays: 1,
      lateCount: 1,
      lateMinutes: 30,
    })

    // Leave liability: exact days from half-units, no money (D-REP-11).
    const liability = await apiGet<{
      summary: { employeeCount: number; totalHalfUnits: number }
    }>(
      request,
      `${REPORTS_BASE(org.id)}/leave-liability`,
      account.accessToken,
    )
    expect(liability.summary.employeeCount).toBe(2)
    // 20 + 5 annual half-units plus the sick type remainder
    // (10 seeded, 2 consumed by the approved day) = 33 exactly.
    expect(liability.summary.totalHalfUnits).toBe(33)
    expectNoSensitiveFields(JSON.stringify(liability))

    // Certificates (D-REP-12): first holds one expiring in 10 days;
    // a mandatory course neither employee has completed is the gap.
    const courseName = `Safety basics ${suffix}`
    await apiPost(
      request,
      COURSES_BASE(org.id),
      {
        code: `E2E-${suffix}`,
        nameEn: courseName,
        nameAr: courseName,
        durationMinutes: 60,
        mandatory: true,
      },
      account.accessToken,
    )
    await apiPost(
      request,
      CERTIFICATIONS_BASE(org.id),
      {
        employeeId: first.id,
        nameEn: `Forklift licence ${suffix}`,
        nameAr: `Forklift licence ${suffix}`,
        issuedOn: orgDate(-365),
        expiresOn: orgDate(10),
      },
      account.accessToken,
    )
    const certificates = await apiGet<{
      summary: {
        expiringCount: number
        mandatoryGapCount: number
        activeEmployeeCount: number
      }
      rows: { kind: string; employeeName: string }[]
    }>(
      request,
      `${REPORTS_BASE(org.id)}/certificates?withinDays=30`,
      account.accessToken,
    )
    expect(certificates.summary.expiringCount).toBe(1)
    expect(certificates.summary.activeEmployeeCount).toBe(2)
    expect(certificates.summary.mandatoryGapCount).toBeGreaterThanOrEqual(1)
    expect(
      certificates.rows.some((row) => row.kind === "EXPIRING_CERTIFICATE"),
    ).toBe(true)
    expect(
      certificates.rows.some((row) => row.kind === "MANDATORY_GAP"),
    ).toBe(true)
    expectNoSensitiveFields(JSON.stringify(certificates))

    await openHub(page, org.id)
    await selectReport(page, t, "absence")
    await page
      .getByRole("textbox", { name: t("filters.from"), exact: true })
      .fill(workingDays[0])
    await page
      .getByRole("textbox", { name: t("filters.to"), exact: true })
      .fill(orgDate(0))
    await expect(summaryValue(page, t("columns.expectedDays"))).toHaveText(
      String(expectedDays),
    )
    await expect(summaryValue(page, t("columns.absentDays"))).toHaveText(
      String(expectedDays - 2),
    )
    await expect(summaryValue(page, t("columns.lateCount"))).toHaveText("1")
    await expect(summaryValue(page, t("columns.lateMinutes"))).toHaveText(
      "30",
    )

    await selectReport(page, t, "leave_liability")
    await expect(
      summaryValue(page, t("summary.totalLiabilityDays")),
    ).toHaveText("16.5")
    await expect(page.getByText(`Annual leave ${suffix}`)).toBeVisible()

    await selectReport(page, t, "certificates")
    await expect(summaryValue(page, t("summary.expiring"))).toHaveText("1")
    await expect(
      page.getByText(t("kinds.EXPIRING_CERTIFICATE")).first(),
    ).toBeVisible()
    await expect(
      page.getByText(t("kinds.MANDATORY_GAP")).first(),
    ).toBeVisible()
    await expect(page.getByText(courseName).first()).toBeVisible()

    await selectReport(page, t, "turnover")
    await expect(
      summaryValue(page, t("columns.closingHeadcount")),
    ).toHaveText("2")
    await expect(summaryValue(page, t("columns.turnoverRate"))).toHaveText(
      "0.00%",
    )

    await snapVariants(
      page,
      testInfo,
      account,
      org.id,
      "report-set-certificates",
      async (variantPage, tt) => {
        await openHub(variantPage, org.id, tt)
        await selectReport(variantPage, tt, "certificates")
        await expect(
          summaryValue(variantPage, tt("summary.expiring")),
        ).toHaveText("1")
        await expect(
          variantPage.getByText(tt("kinds.MANDATORY_GAP")).first(),
        ).toBeVisible()
      },
    )
  })

  test("AC2: payroll cost stays locked without the sensitive leg and unavailable with it, no figures either way", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrReports(org.id)
    await createEmployee(request, account, org.id, {
      firstNameEn: `Payroll${uniqueId().slice(0, 6)}`,
      hireDate: orgDate(-400),
    })

    // A caller with the report key but without read_sensitive cannot
    // open payroll cost at all (AC2, D-REP-4): locked in the hub,
    // refused at the API, and no figure in the refusal body.
    const noSensitive = await inviteMemberWithGrants(
      request,
      account,
      org.id,
      [
        { resource: "hr_report", action: "read" },
        { resource: "hr_report", action: "read_payroll_cost" },
        { resource: "hr_report", action: "export" },
      ],
      "Reports-payroll",
    )
    const refused = await apiGetExpectError(
      request,
      `${REPORTS_BASE(org.id)}/payroll-cost`,
      noSensitive.accessToken,
    )
    expect(refused.status).toBe(403)
    // A missing permission leg is the permission layer's own code;
    // HR_REPORT_FORBIDDEN is the scope denial (contracts errors).
    expect(refused.code).toBe("ROLE_PERMISSION_DENIED")
    expectNoSensitiveFields(refused.text)
    expect(refused.text).not.toContain("amountMinor")
    const exportRefused = await apiGetExpectError(
      request,
      `${REPORTS_BASE(org.id)}/export/payroll_cost`,
      noSensitive.accessToken,
    )
    expect(exportRefused.status).toBe(403)
    expect(exportRefused.code).toBe("ROLE_PERMISSION_DENIED")
    expect(exportRefused.text).not.toContain("amountMinor")

    const memberPage = await pageAs(page, noSensitive)
    await openHub(memberPage, org.id)
    await selectReport(memberPage, t, "payroll_cost")
    await expect(
      memberPage.getByText(t("states.noPermissionTitle")).first(),
    ).toBeVisible()
    await expect(
      memberPage.getByText(t("columns.amount"), { exact: true }),
    ).toHaveCount(0)
    await memberPage.close()

    // The owner holds both legs: the report opens only as far as the
    // stable source-unavailable refusal while payroll #469 is
    // unmerged — labelled in the catalog, shown in the hub, and no
    // salary figure invented anywhere.
    const unavailable = await apiGetExpectError(
      request,
      `${REPORTS_BASE(org.id)}/payroll-cost`,
      account.accessToken,
    )
    expect(unavailable.status).toBe(503)
    expect(unavailable.code).toBe("HR_REPORT_SOURCE_UNAVAILABLE")
    expect(unavailable.text).not.toContain("amountMinor")
    expectNoSensitiveFields(unavailable.text)

    await openHub(page, org.id)
    await selectReport(page, t, "payroll_cost")
    await expect(
      page.getByText(t("availability.SOURCE_UNAVAILABLE")).first(),
    ).toBeVisible()
    await expect(
      page.getByText(t("states.sourceUnavailableTitle")).first(),
    ).toBeVisible()
    await expect(
      page.getByText(t("errors.HR_REPORT_SOURCE_UNAVAILABLE")),
    ).toBeVisible()
    await expect(
      page.getByText(t("columns.amount"), { exact: true }),
    ).toHaveCount(0)

    await snapVariants(
      page,
      testInfo,
      account,
      org.id,
      "ac2-payroll-cost-unavailable",
      async (variantPage, tt) => {
        await openHub(variantPage, org.id, tt)
        await selectReport(variantPage, tt, "payroll_cost")
        await expect(
          variantPage
            .getByText(tt("states.sourceUnavailableTitle"))
            .first(),
        ).toBeVisible()
      },
    )
  })

  // AC3 is two journeys, not one (CI fix round 4, e2e shard 2 job
  // 150124575445): values in a seeded org, then zero / failure /
  // recovery / source-off in a fresh org. As one test it arranged
  // two organizations (each enableHrReports spawns the DB helper),
  // loaded the dashboard three times on the shared page and four
  // more times in snapVariants, and waited out the widget retry
  // cycle three times — over the config's 90s test timeout on both
  // attempts, dying inside the failure screenshot's alert wait
  // after the same alert had already passed on the shared page.
  // The interception pattern and the card's role="alert" error
  // state were never the failure; the journey's clock was. Each
  // half now fits the 90s budget the other journeys fit, with no
  // assertion dropped between them.
  test("AC3: dashboard HR widgets show values", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    // Values org: two counted employees, one with a 10-day balance.
    const org = await createOrganization(request, account)
    await enableHrReports(org.id)
    const suffix = uniqueId().slice(0, 6)
    const first = await createEmployee(request, account, org.id, {
      firstNameEn: `Widget${suffix}`,
      hireDate: orgDate(-10),
    })
    await createEmployee(request, account, org.id, {
      firstNameEn: `WidgetB${suffix}`,
      hireDate: orgDate(-400),
    })
    const leaveType = await apiPost<{ id: string }>(
      request,
      LEAVE_TYPES_BASE(org.id),
      {
        code: `ANNUAL_${suffix}`,
        nameEn: `Annual leave ${suffix}`,
        nameAr: "إجازة سنوية",
        paid: true,
        requiresAttachment: false,
        maxConsecutiveDays: null,
      },
      account.accessToken,
    )
    await apiPatch(
      request,
      `${LEAVE_TYPES_BASE(org.id)}/${leaveType.id}`,
      { status: "ACTIVE" },
      account.accessToken,
    )
    await apiPost(
      request,
      `${LEAVE_LEDGER_BASE(org.id)}/adjust`,
      {
        employeeId: first.id,
        leaveTypeId: leaveType.id,
        entryType: "ADJUSTMENT",
        quantityHalfUnits: 20,
        reason: "E2E seed",
        effectiveDate: orgDate(-5),
      },
      account.accessToken,
    )

    await page.goto(`/organization/${org.id}`)
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: tDashboard("ui.title"),
      }),
    ).toBeVisible()
    const headcountCard = page.getByTestId("kpi-hr_headcount")
    const absenceCard = page.getByTestId("kpi-hr_absence")
    const liabilityCard = page.getByTestId("kpi-hr_leave_liability")
    await expect(headcountCard).toBeVisible()
    await expect(absenceCard).toBeVisible()
    await expect(liabilityCard).toBeVisible()
    await expect(headcountCard).toContainText(
      tDashboard("widgets.hr_headcount"),
    )
    await expect(headcountCard).toContainText("2")
    // No shift assignments in this org: absence is a ready real zero,
    // never an error card (CI fix round 3: assert it, do not just
    // assert the card exists).
    await expect(absenceCard).toHaveAttribute("data-state", "ready")
    await expect(absenceCard).toContainText("0")
    await expect(liabilityCard).toContainText("10")
    // Partial scope is labelled when narrowed; the live resolver
    // returns "all" until #464, so no partial label may appear here.
    await expect(page.getByText(t("scope.partial"))).toHaveCount(0)

    await snapVariants(
      page,
      testInfo,
      account,
      org.id,
      "ac3-dashboard-widgets",
      async (variantPage, _tt, locale) => {
        const td = locale === "ar" ? tDashboardAr : tDashboard
        await variantPage.goto(`/organization/${org.id}`)
        await expect(
          variantPage.getByRole("heading", {
            level: 1,
            name: td("ui.title"),
          }),
        ).toBeVisible()
        await expect(
          variantPage.getByTestId("kpi-hr_headcount"),
        ).toBeVisible()
        await expect(
          variantPage.getByTestId("kpi-hr_leave_liability"),
        ).toContainText("10")
      },
    )
  })

  test("AC3: dashboard HR widgets show a real zero, a failure with retry recovery, and source-off omission as different states", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    // Real zero: a fresh org with the modules on and nobody counted
    // renders 0 as a value, not as an error and not as loading.
    const zeroOrg = await createOrganization(request, account)
    await enableHrReports(zeroOrg.id)
    await page.goto(`/organization/${zeroOrg.id}`)
    const zeroHeadcount = page.getByTestId("kpi-hr_headcount")
    await expect(zeroHeadcount).toBeVisible()
    await expect(zeroHeadcount).toContainText("0")
    await expect(zeroHeadcount.getByRole("alert")).toHaveCount(0)
    await expect(page.getByTestId("kpi-hr_leave_liability")).toContainText(
      "0",
    )
    await expect(page.getByTestId("kpi-hr_absence")).toHaveAttribute(
      "data-state",
      "ready",
    )
    await expect(page.getByTestId("kpi-hr_absence")).toContainText("0")

    // Failure: a genuine load failure of a listed widget (500 on
    // the widget endpoint, dashboard-retry precedent) renders the
    // error state with retry, while headcount still answers its
    // real zero — failure never reads as zero. A source module
    // being off is NOT this state any more (see below).
    const absencePattern = `**/api/dashboard/organizations/${zeroOrg.id}/widgets/hr_absence*`
    await page.context().route(absencePattern, (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ success: false }),
      }),
    )
    await page.reload()
    const failedAbsence = page.getByTestId("kpi-hr_absence")
    await expect(failedAbsence).toBeVisible()
    // The error state is only reached after the widget query's two
    // retries (dashboard-api retry count < 2, default 1s + 2s
    // backoff) on top of sign-in bootstrap and the layout call
    // (2-3s in parallel CI, dashboard-retry precedent), so the
    // error assertions carry a 20s wait instead of the config's
    // 15s expect default. The assertion itself is unchanged.
    await expect(failedAbsence).toHaveAttribute("data-state", "error", {
      timeout: 20_000,
    })
    await expect(failedAbsence.getByRole("alert")).toBeVisible({
      timeout: 20_000,
    })
    await expect(failedAbsence).toContainText(tDashboard("ui.error"))
    await expect(page.getByTestId("kpi-hr_headcount")).toContainText("0")
    await expect(
      page.getByTestId("kpi-hr_headcount").getByRole("alert"),
    ).toHaveCount(0)

    await snapVariants(
      page,
      testInfo,
      account,
      zeroOrg.id,
      "ac3-widget-zero-and-failure",
      async (variantPage, _tt, locale) => {
        const td = locale === "ar" ? tDashboardAr : tDashboard
        await variantPage.goto(`/organization/${zeroOrg.id}`)
        // Same 20s error-state budget as the shared page: a fresh
        // variant page pays bootstrap + layout + the full retry
        // cycle before the alert exists. The context-level route
        // above intercepts variant pages too (same browser
        // context), so the 500 applies here exactly as there.
        await expect(
          variantPage.getByTestId("kpi-hr_absence").getByRole("alert"),
        ).toBeVisible({ timeout: 20_000 })
        await expect(
          variantPage.getByTestId("kpi-hr_absence"),
        ).toContainText(td("ui.error"))
        await expect(
          variantPage.getByTestId("kpi-hr_headcount"),
        ).toContainText("0")
      },
    )

    // Recovery: the same card retries into its real zero.
    await page.context().unroute(absencePattern)
    await failedAbsence
      .getByRole("button", { name: tDashboard("ui.retry") })
      .click()
    await expect(failedAbsence).toHaveAttribute("data-state", "ready")
    await expect(failedAbsence).toContainText("0")
    await expect(failedAbsence.getByRole("alert")).toHaveCount(0)

    // Source off is a fourth, distinct outcome: switching hr_leave
    // off (dependents first, via the support helper) omits BOTH
    // widgets that read leave — leave liability and absence (absence
    // derives from attendance AND approved leave; without leave it
    // must not misclassify approved-leave days as absent, CI fix
    // round 3) — from the layout entirely: no error card, no
    // fabricated zero, and no 500 from an unmapped refusal. The
    // headcount widget keeps answering. The hub catalog still names
    // the source off.
    await switchModuleOff(request, account, zeroOrg.id, "hr_leave")
    await page.reload()
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: tDashboard("ui.title"),
      }),
    ).toBeVisible()
    // No networkidle wait (CI fix round 4): it is a clock, not a
    // signal, and any slow unrelated widget request holds it open.
    // The headcount card answering its real zero is the positive
    // proof the new layout rendered; only then do the count-0
    // assertions below mean "omitted", not "not loaded yet".
    await expect(page.getByTestId("kpi-hr_headcount")).toBeVisible()
    await expect(page.getByTestId("kpi-hr_headcount")).toContainText("0")
    await expect(page.getByTestId("kpi-hr_leave_liability")).toHaveCount(0)
    await expect(page.getByTestId("kpi-hr_absence")).toHaveCount(0)
    await expect(
      page.locator('[data-state="error"], [data-state="loading"]'),
    ).toHaveCount(0)
    // Restore the source module; dependents the helper switched off
    // stay off in this disposable org.
    await setModule(request, account, zeroOrg.id, "hr_leave", true)
  })

  test("module gate: hr_reports off hides sidebar and widgets and the route refuses, re-enable restores", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrReports(org.id)
    await createEmployee(request, account, org.id, {
      firstNameEn: `Gate${uniqueId().slice(0, 6)}`,
      hireDate: orgDate(-400),
    })

    await openHub(page, org.id)
    await expect(summaryValue(page, t("summary.totalHeadcount"))).toHaveText(
      "1",
    )
    await expect(
      page.getByRole("link", { name: t("title"), exact: true }),
    ).toHaveCount(1)

    // canDisableReports always allows (D-REP-14): snapshots are
    // history, there are no drafts or pending approvals to block.
    await setModule(request, account, org.id, "hr_reports", false)
    const modules = await apiGet<{
      modules: { key: string; state: string }[]
    }>(request, MODULE_SWITCH_BASE(org.id), account.accessToken)
    expect(
      modules.modules.find((entry) => entry.key === "hr_reports")?.state,
    ).not.toBe("enabled")

    // Report routes refuse while off; data and grants stay.
    const refused = await apiGetExpectError(
      request,
      `${REPORTS_BASE(org.id)}/catalog`,
      account.accessToken,
    )
    expect(refused.status).toBe(403)
    expect(refused.code).toBe("HR_REPORT_MODULE_DISABLED")

    await page.goto(`/organization/${org.id}/hr/reports`)
    await expect(
      page.getByRole("heading", { level: 1, name: t("title") }),
    ).toBeVisible()
    await expect(page.getByText(t("states.errorTitle"))).toBeVisible()
    await expect(
      page.getByText(t("errors.HR_REPORT_MODULE_DISABLED")),
    ).toBeVisible()
    await page.waitForLoadState("networkidle")
    await expect(
      page.getByRole("link", { name: t("title"), exact: true }),
    ).toHaveCount(0)

    // Widgets disappear with the module (D-REP-13/14).
    await page.goto(`/organization/${org.id}`)
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: tDashboard("ui.title"),
      }),
    ).toBeVisible()
    await page.waitForLoadState("networkidle")
    await expect(page.getByTestId("kpi-hr_headcount")).toHaveCount(0)
    await expect(page.getByTestId("kpi-hr_absence")).toHaveCount(0)
    await expect(page.getByTestId("kpi-hr_leave_liability")).toHaveCount(0)

    await snapVariants(
      page,
      testInfo,
      account,
      org.id,
      "gate-disabled",
      async (variantPage, tt) => {
        await variantPage.goto(`/organization/${org.id}/hr/reports`)
        await expect(
          variantPage.getByRole("heading", {
            level: 1,
            name: tt("title"),
          }),
        ).toBeVisible()
        await expect(
          variantPage.getByText(tt("states.errorTitle")),
        ).toBeVisible()
        await expect(
          variantPage.getByText(tt("errors.HR_REPORT_MODULE_DISABLED")),
        ).toBeVisible()
      },
    )

    // Re-enabling restores the exact prior state (AC-H1).
    await setModule(request, account, org.id, "hr_reports", true)
    await openHub(page, org.id)
    await expect(summaryValue(page, t("summary.totalHeadcount"))).toHaveText(
      "1",
    )
    await expect(
      page.getByRole("link", { name: t("title"), exact: true }),
    ).toHaveCount(1)
  })

  test("viewer: plain read opens the hub with every report locked and no data", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrReports(org.id)
    await createEmployee(request, account, org.id, {
      firstNameEn: `Viewer${uniqueId().slice(0, 6)}`,
      hireDate: orgDate(-400),
    })

    // Viewer keeps plain read:hr-report only (D-REP-3) — the hub
    // and sidebar open, every report is locked, nothing is fetched
    // into a figure.
    const viewerRoleId = await getViewerRoleId(request, account, org.id)
    const identifier = `e2e-viewer-${uniqueId()}@example.com`
    const viewer = await registerAccount(request, identifier)
    const invitation = await inviteMember(
      request,
      account,
      org.id,
      identifier,
      viewerRoleId,
    )
    await acceptInvitation(request, viewer, invitation.id)

    const catalog = await apiGet<{
      reports: { reportKey: string; permitted: boolean }[]
    }>(request, `${REPORTS_BASE(org.id)}/catalog`, viewer.accessToken)
    expect(catalog.reports).toHaveLength(6)
    expect(catalog.reports.every((entry) => !entry.permitted)).toBe(true)
    for (const path of ["headcount", "payroll-cost", "export/headcount"]) {
      const refused = await apiGetExpectError(
        request,
        `${REPORTS_BASE(org.id)}/${path}`,
        viewer.accessToken,
      )
      expect(refused.status, path).toBe(403)
      expectNoSensitiveFields(refused.text)
    }

    const viewerPage = await pageAs(page, viewer)
    await openHub(viewerPage, org.id)
    for (const reportKey of REPORT_KEYS) {
      await selectReport(viewerPage, t, reportKey)
      await expect(
        viewerPage.getByText(t("states.noPermissionTitle")).first(),
      ).toBeVisible()
    }
    await expect(
      summaryValue(viewerPage, t("summary.totalHeadcount")),
    ).toHaveCount(0)
    await expect(
      viewerPage.getByRole("button", { name: t("actions.export") }),
    ).toHaveCount(0)
    await expect(
      viewerPage.getByRole("button", {
        name: t("actions.captureSnapshot"),
      }),
    ).toHaveCount(0)

    await snapVariants(
      page,
      testInfo,
      viewer,
      org.id,
      "viewer-locked-hub",
      async (variantPage, tt) => {
        await openHub(variantPage, org.id, tt)
        await expect(
          variantPage.getByText(tt("states.noPermissionTitle")).first(),
        ).toBeVisible()
      },
    )
    await viewerPage.close()
  })

  // Scope visibility, 404 leg — blocked on #464 scoped grants. The
  // default scope resolver returns "all" for every permissioned
  // actor (reports/deps.ts), so a grant-holding outsider reads the
  // whole-organization aggregates today instead of a scope-narrowed
  // answer (D-REP-5). Lift this fixme when #464 lands the scoped
  // grants and the resolver reads them; the assertions below are
  // the journey that proves it. The own / direct-reports legs are
  // fake-covered in the server spec tests meanwhile.
  test.fixme(
    "scope: a non-visible actor gets 404 (blocked on #464 scoped grants)",
    async ({ request, account }) => {
      const org = await createOrganization(request, account)
      await enableHrReports(org.id)
      const outsider = await inviteMemberWithGrants(
        request,
        account,
        org.id,
        [
          { resource: "hr_report", action: "read" },
          { resource: "hr_report", action: "read_headcount" },
          { resource: "hr_report", action: "read_certificates" },
        ],
        "Reports-outsider",
      )
      await createEmployee(request, account, org.id, {
        firstNameEn: `Scope${uniqueId().slice(0, 6)}`,
        hireDate: orgDate(-400),
      })
      const hidden = await apiGetExpectError(
        request,
        `${REPORTS_BASE(org.id)}/headcount`,
        outsider.accessToken,
      )
      expect(hidden.status).toBe(404)
      expect(hidden.code).toBe("HR_REPORT_NOT_FOUND")
    },
  )
})

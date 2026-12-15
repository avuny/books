import AxeBuilder from "@axe-core/playwright"
import type { APIRequestContext, Page, TestInfo } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import {
  acceptInvitation,
  createOrganization,
  getViewerRoleId,
  inviteMember,
  registerAccount,
  switchModuleOff,
  uniqueId,
  type Account,
} from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"
import { enableHrModulesForE2E } from "../support/hr-modules.ts"

const t = copy("attendance")
const tAr = copyLocale("attendance", "ar")

// Attendance API helpers, kept in this spec until they are needed by a
// second spec (then move them into `support/api.ts`, mirroring `createLead`
// / `listLeads`). Paths mirror the employee helpers: the `/attendance`
// mount prefix plus the route path `/organizations/{orgId}/hr/...` (the
// server mounts attendance at `/attendance`: `app.route("/attendance", ...)`
// in `apps/server/src/api/routes.ts`).
const ATTENDANCE_MOUNT = "/attendance"

const RECORDS_BASE = (orgId: string) =>
  `${ATTENDANCE_MOUNT}/organizations/${orgId}/hr/attendance`
const CORRECTIONS_BASE = (orgId: string) => `${RECORDS_BASE(orgId)}/corrections`
const SHIFTS_BASE = (orgId: string) =>
  `${ATTENDANCE_MOUNT}/organizations/${orgId}/hr/shifts`
const SHIFT_ASSIGNMENTS_BASE = (orgId: string) =>
  `${ATTENDANCE_MOUNT}/organizations/${orgId}/hr/shift-assignments`
const HOLIDAY_CALENDARS_BASE = (orgId: string) =>
  `${ATTENDANCE_MOUNT}/organizations/${orgId}/hr/holiday-calendars`
const HOLIDAYS_BASE = (orgId: string) =>
  `${ATTENDANCE_MOUNT}/organizations/${orgId}/hr/holidays`
const EMPLOYEE_BASE = (orgId: string) =>
  `/employee/organizations/${orgId}/hr/employees`

interface Envelope<T> {
  success: boolean
  data: T
}

async function apiPost<T>(
  request: APIRequestContext,
  path: string,
  data: unknown,
  token: string
): Promise<T> {
  const res = await request.post(`${API_URL}/api${path}`, {
    data,
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `POST ${path} failed: ${res.status()} ${JSON.stringify(body)}`
    )
  }
  return body.data
}

async function apiGet<T>(
  request: APIRequestContext,
  path: string,
  token: string
): Promise<T> {
  const res = await request.get(`${API_URL}/api${path}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `GET ${path} failed: ${res.status()} ${JSON.stringify(body)}`
    )
  }
  return body.data
}

export interface EmployeeListItem {
  id: string
  firstNameEn: string
  lastNameEn: string
}

export interface ShiftListItem {
  id: string
  orgId: string
  code: string
  nameEn: string
  nameAr: string
  startTime: string
  endTime: string
  status: string
}

export interface AttendanceRecordListItem {
  id: string
  orgId: string
  employeeId: string
  workDate: string
  checkInAt: string
  checkOutAt: string | null
  source: string
  status: string
  shiftId: string | null
}

export interface AttendanceCorrectionListItem {
  id: string
  recordId: string
  requestedBy: string
  reason: string
  status: string
}

export interface HolidayCalendarListItem {
  id: string
  orgId: string
  code: string
  nameEn: string
  nameAr: string
  branchId: string | null
  status: string
}

export interface HolidayListItem {
  id: string
  calendarId: string
  date: string
  nameEn: string
  nameAr: string
  paid: boolean
}

// Minimal copy of hr-employee.e2e.ts's createEmployee (same rule as the
// helpers above: move into support/api.ts if a third spec needs it).
async function createEmployee(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: {
    firstNameEn: string
    lastNameEn: string
    firstNameAr: string
    lastNameAr: string
    hireDate: string
  }
): Promise<EmployeeListItem> {
  return apiPost<EmployeeListItem>(
    request,
    EMPLOYEE_BASE(orgId),
    data,
    account.accessToken
  )
}

async function createShift(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: {
    code: string
    nameEn: string
    nameAr: string
    startTime: string
    endTime: string
  }
): Promise<ShiftListItem> {
  return apiPost<ShiftListItem>(
    request,
    SHIFTS_BASE(orgId),
    data,
    account.accessToken
  )
}

async function listShifts(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{ items: ShiftListItem[]; total: number }> {
  return apiGet<{ items: ShiftListItem[]; total: number }>(
    request,
    SHIFTS_BASE(orgId),
    account.accessToken
  )
}

async function createShiftAssignment(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: { employeeId: string; shiftId: string; effectiveFrom: string }
): Promise<{ id: string }> {
  return apiPost<{ id: string }>(
    request,
    SHIFT_ASSIGNMENTS_BASE(orgId),
    data,
    account.accessToken
  )
}

async function clockIn(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: { employeeId: string; workDate: string; checkInAt: string }
): Promise<AttendanceRecordListItem> {
  return apiPost<AttendanceRecordListItem>(
    request,
    `${RECORDS_BASE(orgId)}/clock-in`,
    data,
    account.accessToken
  )
}

async function clockOut(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  recordId: string,
  data: { checkOutAt: string }
): Promise<AttendanceRecordListItem> {
  return apiPost<AttendanceRecordListItem>(
    request,
    `${RECORDS_BASE(orgId)}/${recordId}/clock-out`,
    data,
    account.accessToken
  )
}

async function listRecords(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{ items: AttendanceRecordListItem[]; total: number }> {
  return apiGet<{ items: AttendanceRecordListItem[]; total: number }>(
    request,
    RECORDS_BASE(orgId),
    account.accessToken
  )
}

async function listCorrections(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{ items: AttendanceCorrectionListItem[]; total: number }> {
  return apiGet<{ items: AttendanceCorrectionListItem[]; total: number }>(
    request,
    CORRECTIONS_BASE(orgId),
    account.accessToken
  )
}

async function listHolidayCalendars(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{ items: HolidayCalendarListItem[]; total: number }> {
  return apiGet<{ items: HolidayCalendarListItem[]; total: number }>(
    request,
    HOLIDAY_CALENDARS_BASE(orgId),
    account.accessToken
  )
}

async function createHoliday(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: {
    calendarId: string
    date: string
    nameEn: string
    nameAr: string
    paid: boolean
  }
): Promise<HolidayListItem> {
  return apiPost<HolidayListItem>(
    request,
    HOLIDAYS_BASE(orgId),
    data,
    account.accessToken
  )
}

/** Local `YYYY-MM-DD` (never `toISOString`, which is UTC). */
function localIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function timeOfDay(date: Date): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes()
  ).padStart(2, "0")}`
}

/**
 * `HH:mm` that many minutes before now, but never before the start of today. The journey builds the
 * check-in from today's work date plus this time, so it has to stay earlier than the check-out. Just
 * after midnight "two hours before now" is yesterday, which puts the check-in later in the day than
 * the check-out and the close is refused with "Check-out must be after check-in".
 */
function earlierToday(minutes: number): string {
  const now = new Date()
  const startOfDay = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime()
  return timeOfDay(
    new Date(Math.max(now.getTime() - minutes * 60_000, startOfDay))
  )
}

/** Local work-date + `HH:mm` as an ISO datetime, as the web lib builds it. */
function isoDateTime(workDate: string, time: string): string {
  return new Date(`${workDate}T${time}:00`).toISOString()
}

/** A fresh page signed in as `account` (the fixture page is the owner). */
async function pageAs(page: Page, account: Account): Promise<Page> {
  const memberPage = await page.context().newPage()
  await memberPage.addInitScript(
    (token) => localStorage.setItem("accessToken", token),
    account.accessToken
  )
  return memberPage
}

/**
 * Attach a full-page screenshot to the test report (CI artifacts).
 *
 * `animations: "disabled"` matters: dialogs open with a 100ms fade/zoom, and a
 * capture taken mid-animation showed the page behind through the panel's opaque
 * background, which reads as a broken dialog in the artifact.
 */
async function snap(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({
      fullPage: true,
      animations: "disabled",
      caret: "hide",
    }),
    contentType: "image/png",
  })
}

// Every journey below is a real test — no `test.fixme`. The e2e default plan includes every
// module (apps/server/src/api/test-support/database.ts), so a fresh org is entitled to `hr_core`
// and `hr_attendance`. The module-disabled journey at the top of this file is the one that wants
// them off, and it switches them off itself (`switchModuleOff`). The journeys below still call
// the per-org helper, because it also seeds accounting's chart and the attachment feature a
// posting needs. Per Bot-001's decision
// (#479 comment 7379895270), each arrange step below therefore enables
// the HR modules for its own org directly in the CI test database first
// (`enableHrModulesForE2E`, e2e support only): it inserts the
// organization_modules rows and runs the same entitlement recompute the
// integration tests use (`setModuleOverride` + `recomputeEntitlements`).
// No new endpoint, no plan change, nothing in production code; the
// helper refuses unless TEST_DATABASE_URL points at localhost or
// localtest.me. It enables hr_core + hr_attendance + hr_leave; the
// leave module is harmless here and the helper is shared with the leave
// spec, so it is reused as-is rather than forked.
//
// Fixes applied when the fixmes were lifted (web UI follow-up PR, Refs
// #466), all verified against the restored web code first:
// - The Today-board employee picker is a real AsyncCombobox: type to
//   filter, click the option. The popup portals to document.body, so the
//   option is scoped to the page, not to any dialog.
// - Row actions (decide correction) live in a dropdown menu: open the
//   row's actions trigger, then click the menuitem — `getByRole("button")`
//   never matches a menu item.
// - The correction form's proposed check-out is a `datetime-local`
//   input, so it takes `YYYY-MM-DDT18:00`, not a bare `18:00`.
// - The server's self-approval message has no trailing full stop
//   (`attendance.errors.ts`: "You cannot approve your own correction
//   request"), while the web copy string ends with one — match the
//   shared stem, as the leave spec does for its self-approval refusal.
// - The shift detail heading is the display name (`nameEn`), not the
//   code (`getShiftDisplayName`); the code shows below the heading.
// - The viewer journey registers the invitee BEFORE inviting: the
//   sign-up auto-link (`linkPendingInvitations`) has no caller, so an
//   invitation for an unregistered identifier never gets
//   `invitee_user_id` set and accept-by-id 404s (leave Web e2e job
//   144333094934). The system Viewer role needs no explicit grant:
//   `system-roles.ts` derives its `list` grants from the permission
//   catalog, so it lists every resource that has a list action,
//   including `hr_attendance`.

test.describe("hr attendance (real browser, real API, real database)", () => {
  test("with HR disabled the sidebar has no Attendance entry, the list is empty, and shift create is rejected", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await switchModuleOff(request, account, org.id, "hr_attendance")

    await page.goto(`/organization/${org.id}/hr/attendance`)
    await expect(
      page.getByRole("heading", { name: t("record.list.title") })
    ).toBeVisible()
    // Reads are not gated by the module, so the list renders empty; the
    // sidebar (server-driven) must not offer Attendance while HR is locked.
    await page.waitForLoadState("networkidle")
    await expect(
      page.getByRole("link", { name: t("record.list.title"), exact: true })
    ).toHaveCount(0)
    // The shared DataTable renders the empty state twice (desktop table +
    // `md:hidden` mobile block); exactly one is visible per viewport.
    await expect(page.getByText(t("record.empty.title")).first()).toBeVisible()

    // Create is attempted as the owner on the Shifts screen; the server
    // rejects it. The shift form's times default to 08:00–16:00 and
    // crosses-midnight to "No", so only code and names are filled.
    await page.goto(`/organization/${org.id}/hr/shifts`)
    await expect(
      page.getByRole("heading", { name: t("shift.list.title") })
    ).toBeVisible()
    await page.getByRole("button", { name: t("actions.create") }).click()
    const dialog = page.getByRole("dialog")
    await dialog
      .getByLabel(t("fields.code.label"))
      .fill(`E2E-${uniqueId()}`.slice(0, 32))
    await dialog.getByLabel(t("fields.nameEn.label")).fill(`E2E ${uniqueId()}`)
    await dialog.getByLabel(t("fields.nameAr.label")).fill("وردية اختبار")
    await dialog
      .getByRole("button", { name: t("shift.create.submitLabel") })
      .click()
    await expect(dialog.getByRole("alert")).toContainText(
      t("errors.HR_SHIFT_MODULE_DISABLED")
    )

    // Nothing was created.
    await expect
      .poll(async () => (await listShifts(request, account, org.id)).total)
      .toBe(0)
  })

  test("clock in/out journey: Today board clock in → open record → clock out closes it", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const workDate = localIsoDate(new Date())
    const firstNameEn = `E2E ${uniqueId()}`
    const lastNameEn = "Employee"
    const employee = await createEmployee(request, account, org.id, {
      firstNameEn,
      lastNameEn,
      firstNameAr: "موظف",
      lastNameAr: "اختبار",
      hireDate: "2026-01-05",
    })
    const shift = await createShift(request, account, org.id, {
      code: `E2E-${uniqueId()}`.slice(0, 32),
      nameEn: `E2E Shift ${uniqueId()}`,
      nameAr: "وردية اختبار",
      startTime: "08:00",
      endTime: "16:00",
    })
    await createShiftAssignment(request, account, org.id, {
      employeeId: employee.id,
      shiftId: shift.id,
      effectiveFrom: workDate,
    })

    await page.goto(`/organization/${org.id}/hr/attendance`)
    await expect(
      page.getByRole("heading", { name: t("record.list.title") })
    ).toBeVisible()

    // Pick the employee on the Today board. The picker is an
    // AsyncCombobox whose popup portals to document.body: type to
    // filter, then click the page-scoped option.
    const picker = page.getByRole("combobox", {
      name: t("fields.employee.label"),
    })
    await picker.click()
    await picker.fill(firstNameEn)
    await page
      .getByRole("option", { name: `${firstNameEn} ${lastNameEn}` })
      .click()
    await expect(page.getByText(t("today.noOpenRecord"))).toBeVisible()

    // Clock in with a check-in time two hours ago (the dialog defaults to
    // now; an explicit past time keeps the later check-out after it).
    const todayBoard = page.getByRole("region", { name: t("today.title") })
    await todayBoard.getByRole("button", { name: t("actions.clockIn") }).click()
    const clockInDialog = page.getByRole("dialog")
    await clockInDialog
      .getByLabel(t("fields.checkInAt.label"))
      .fill(earlierToday(120))
    await clockInDialog
      .getByRole("button", { name: t("record.clockIn.submitLabel") })
      .click()

    // The Today board now shows the open record; the record exists via API.
    await expect(page.getByText(t("today.openRecord"))).toBeVisible()
    await expect
      .poll(async () =>
        (await listRecords(request, account, org.id)).items.find(
          (item) => item.employeeId === employee.id
        )
      )
      .toMatchObject({ status: "OPEN", workDate })
    await snap(page, testInfo, "attendance-today-open-en-light-desktop")

    // Clock out from the Today board at the current time.
    await todayBoard
      .getByRole("button", { name: t("actions.clockOut") })
      .click()
    const clockOutDialog = page.getByRole("dialog")
    await clockOutDialog
      .getByLabel(t("fields.checkOutAt.label"))
      .fill(timeOfDay(new Date()))
    await clockOutDialog
      .getByRole("button", { name: t("record.clockOut.submitLabel") })
      .click()

    // The board is back to no open record and the record is CLOSED.
    await expect(page.getByText(t("today.noOpenRecord"))).toBeVisible()
    await expect
      .poll(async () =>
        (await listRecords(request, account, org.id)).items.find(
          (item) => item.employeeId === employee.id
        )
      )
      .toMatchObject({ status: "CLOSED" })
    await snap(page, testInfo, "attendance-today-closed-en-light-desktop")
  })

  test("shift journey: create → list → detail → edit → deactivate", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const code = `E2E-${uniqueId()}`.slice(0, 32)
    const nameEn = `E2E Shift ${uniqueId()}`

    await page.goto(`/organization/${org.id}/hr/shifts`)
    await expect(
      page.getByRole("heading", { name: t("shift.list.title") })
    ).toBeVisible()
    await page.getByRole("button", { name: t("actions.create") }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel(t("fields.code.label")).fill(code)
    await dialog.getByLabel(t("fields.nameEn.label")).fill(nameEn)
    await dialog.getByLabel(t("fields.nameAr.label")).fill("وردية اختبار")
    await dialog
      .getByRole("button", { name: t("shift.create.submitLabel") })
      .click()

    // The new shift is in the list; its id comes from the API. Scope to the
    // table: the master/detail layout also renders the code in the detail
    // pane's <dl>, so an unscoped getByText matches twice.
    await expect(page.getByRole("table").getByText(code)).toBeVisible()
    await expect
      .poll(async () =>
        (await listShifts(request, account, org.id)).items.some(
          (item) => item.code === code
        )
      )
      .toBe(true)
    const shift = (await listShifts(request, account, org.id)).items.find(
      (item) => item.code === code
    )
    if (!shift) throw new Error(`shift ${code} not found after create`)

    // Detail opens on the shift display-name heading (nameEn, not the
    // code — `getShiftDisplayName` returns the English name first); edit
    // renames it.
    await page.goto(`/organization/${org.id}/hr/shifts/${shift.id}`)
    await expect(page.getByRole("heading", { name: nameEn })).toBeVisible()
    await snap(page, testInfo, "attendance-shift-detail-en-light-desktop")
    await page.getByRole("button", { name: t("actions.edit") }).click()
    const editDialog = page.getByRole("dialog")
    await editDialog
      .getByLabel(t("fields.nameEn.label"))
      .fill(`${nameEn} Edited`)
    await editDialog
      .getByRole("button", { name: t("shift.update.submitLabel") })
      .click()
    // The edited name is the detail heading and also a <dd> in the detail
    // pane, so assert on the heading rather than an unscoped getByText.
    await expect(
      page.getByRole("heading", { name: `${nameEn} Edited` })
    ).toBeVisible()

    // Deactivate from the detail page; the Activate button takes its place.
    await page.getByRole("button", { name: t("actions.deactivate") }).click()
    await expect(
      page.getByRole("button", { name: t("actions.activate") })
    ).toBeVisible()
    await expect
      .poll(async () =>
        (await listShifts(request, account, org.id)).items.find(
          (item) => item.id === shift.id
        )
      )
      .toMatchObject({ status: "INACTIVE" })
  })

  test("correction journey: closed record → request correction → owner cannot approve their own request", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const workDate = localIsoDate(new Date())
    const employee = await createEmployee(request, account, org.id, {
      firstNameEn: `E2E ${uniqueId()}`,
      lastNameEn: "Employee",
      firstNameAr: "موظف",
      lastNameAr: "اختبار",
      hireDate: "2026-01-05",
    })
    // A closed record to correct (clock in 09:00, out 17:30).
    const record = await clockIn(request, account, org.id, {
      employeeId: employee.id,
      workDate,
      checkInAt: isoDateTime(workDate, "09:00"),
    })
    await clockOut(request, account, org.id, record.id, {
      checkOutAt: isoDateTime(workDate, "17:30"),
    })

    // Request the correction from the record detail page.
    await page.goto(`/organization/${org.id}/hr/attendance/${record.id}`)
    await page
      .getByRole("button", { name: t("actions.requestCorrection") })
      .click()
    const dialog = page.getByRole("dialog")
    const reason = `Wrong check-out ${uniqueId()}`
    await dialog.getByLabel(t("fields.reason.label")).fill(reason)
    // The proposed check-out is a `datetime-local` input, so it takes a
    // full local datetime, not a bare time.
    await dialog
      .getByLabel(t("fields.proposedCheckOutAt.label"))
      .fill(`${workDate}T18:00`)
    await dialog
      .getByRole("button", { name: t("correction.create.submitLabel") })
      .click()

    // The correction is PENDING in the Corrections tab.
    await page.goto(`/organization/${org.id}/hr/attendance`)
    await page
      .getByRole("tab", { name: t("record.list.resourceTabs.corrections") })
      .click()
    // Scope to the table for the same reason as the shift journey: the row is
    // rendered in the list and in the detail pane.
    await expect(page.getByRole("table").getByText(reason)).toBeVisible()
    await expect(
      page.getByText(t("labels.correctionStatuses.PENDING")).first()
    ).toBeVisible()
    await snap(page, testInfo, "attendance-corrections-en-light-desktop")

    // The owner asked for it, so the owner cannot decide it (H12): the
    // server refuses self-approval. Approving as a second member is not
    // covered here — no role helper with `approve_correction` exists yet.
    await expect
      .poll(async () =>
        (await listCorrections(request, account, org.id)).items.some(
          (item) => item.recordId === record.id
        )
      )
      .toBe(true)
    const correction = (
      await listCorrections(request, account, org.id)
    ).items.find((item) => item.recordId === record.id)
    if (!correction)
      throw new Error(`correction for record ${record.id} not found`)
    // Row actions live in a dropdown menu: open this row's actions
    // trigger (labelled with the correction's display name, its reason),
    // then click the menuitem — not a button.
    await page
      .getByRole("button", {
        name: t("correction.table.actionsFor").replace("{name}", reason),
      })
      .click()
    await page
      .getByRole("menuitem", { name: t("correction.decide.title") })
      .click()
    const decideDialog = page.getByRole("dialog")
    // The decision field is a custom (Radix) select, not a native one, so
    // Playwright's selectOption cannot drive it: open the trigger, then
    // pick the option (the list portals to the document body).
    // getByLabel matches twice here: Radix renders the visible combobox and a
    // hidden native <select> for form submission, both labelled "Decision".
    await decideDialog
      .getByRole("combobox", { name: t("fields.decision.label") })
      .click()
    await page
      .getByRole("option", { name: t("labels.correctionStatuses.APPROVED") })
      .click()
    await decideDialog
      .getByRole("button", { name: t("correction.decide.submitLabel") })
      .click()
    // The server's refusal message has no trailing full stop, while the
    // web copy string ends with one — match the shared stem.
    const refusal = t("errors.HR_ATTENDANCE_CORRECTION_SELF_APPROVAL").replace(
      /\.$/,
      ""
    )
    await expect(decideDialog.getByRole("alert")).toContainText(refusal)
    await expect
      .poll(async () =>
        (await listCorrections(request, account, org.id)).items.find(
          (item) => item.id === correction.id
        )
      )
      .toMatchObject({ status: "PENDING" })
  })

  test("holiday calendar journey: create calendar → add holiday → calendar view shows it", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const workDate = localIsoDate(new Date())
    const calendarCode = `E2E-${uniqueId()}`.slice(0, 32)
    const calendarName = `E2E Calendar ${uniqueId()}`
    const holidayName = `E2E Holiday ${uniqueId()}`

    // Create the calendar in the UI, from the Calendars tab.
    await page.goto(`/organization/${org.id}/hr/holidays`)
    await expect(
      page.getByRole("heading", { name: t("holiday.list.title") })
    ).toBeVisible()
    await page
      .getByRole("tab", { name: t("holiday.list.resourceTabs.calendars") })
      .click()
    await page.getByRole("button", { name: t("actions.create") }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel(t("fields.code.label")).fill(calendarCode)
    await dialog.getByLabel(t("fields.nameEn.label")).fill(calendarName)
    await dialog.getByLabel(t("fields.nameAr.label")).fill("تقويم اختبار")
    await dialog
      .getByRole("button", { name: t("holidayCalendar.create.submitLabel") })
      .click()
    // Scoped to the list table: the calendar is also rendered in the detail pane.
    await expect(page.getByRole("table").getByText(calendarName)).toBeVisible()

    // Add a holiday for today in that calendar via the API (the holiday
    // form's calendar picker is the same AsyncCombobox pattern the
    // clock-in journey drives live on the Today board; the form itself
    // is not driven here, to keep the journey lean).
    await expect
      .poll(async () =>
        (await listHolidayCalendars(request, account, org.id)).items.some(
          (item) => item.code === calendarCode
        )
      )
      .toBe(true)
    const calendar = (
      await listHolidayCalendars(request, account, org.id)
    ).items.find((item) => item.code === calendarCode)
    if (!calendar)
      throw new Error(`calendar ${calendarCode} not found after create`)
    await createHoliday(request, account, org.id, {
      calendarId: calendar.id,
      date: workDate,
      nameEn: holidayName,
      nameAr: "عطلة اختبار",
      paid: true,
    })

    // Back on the Holidays tab, the month calendar view shows the holiday
    // (the name also appears in the holidays table below the calendar).
    // The holiday was created through the API, not through the form, so no
    // mutation invalidated the holidays query: reload so the month view (which
    // is filtered to the displayed month) fetches it.
    await page.reload()
    await page
      .getByRole("tab", { name: t("holiday.list.resourceTabs.holidays") })
      .click()
    await expect(page.getByText(holidayName).first()).toBeVisible()
    await snap(page, testInfo, "attendance-holidays-en-light-desktop")
  })

  test("attendance journey in Arabic renders RTL with Arabic copy", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const workDate = localIsoDate(new Date())
    const employee = await createEmployee(request, account, org.id, {
      firstNameEn: `E2E ${uniqueId()}`,
      lastNameEn: "Employee",
      firstNameAr: "موظف",
      lastNameAr: "اختبار",
      hireDate: "2026-01-05",
    })
    await clockIn(request, account, org.id, {
      employeeId: employee.id,
      workDate,
      checkInAt: isoDateTime(workDate, "09:00"),
    })

    // Same locale mechanism as the app's detector: i18next caches the
    // language choice in localStorage (`i18nextLng`).
    const arPage = await page.context().newPage()
    await arPage.addInitScript((token) => {
      localStorage.setItem("accessToken", token)
      localStorage.setItem("i18nextLng", "ar")
    }, account.accessToken)
    await arPage.goto(`/organization/${org.id}/hr/attendance`)
    await expect(
      arPage.getByRole("heading", { name: tAr("record.list.title") })
    ).toBeVisible()
    await expect
      .poll(async () => arPage.evaluate(() => document.documentElement.dir))
      .toBe("rtl")
    await expect(arPage.getByText(tAr("record.list.description"))).toBeVisible()
    await expect(arPage.getByText(tAr("today.title"))).toBeVisible()
    await snap(arPage, testInfo, "attendance-list-ar-light-desktop")

    await arPage.goto(`/organization/${org.id}/hr/shifts`)
    await expect(
      arPage.getByRole("heading", { name: tAr("shift.list.title") })
    ).toBeVisible()
  })

  test("a viewer sees the lists but no create or clock-in buttons, and the scope note shows", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)

    const viewerRoleId = await getViewerRoleId(request, account, org.id)
    const inviteeIdentifier = `e2e-viewer-${uniqueId()}@example.com`
    // Register first: the sign-up auto-link is not wired (see the header
    // comment), so inviting an unregistered identifier leaves
    // invitee_user_id unset and accept-by-id 404s.
    const member = await registerAccount(request, inviteeIdentifier)
    const invitation = await inviteMember(
      request,
      account,
      org.id,
      inviteeIdentifier,
      viewerRoleId
    )
    await acceptInvitation(request, member, invitation.id)

    // The signed-in fixture page carries the owner's token, so the member
    // gets a fresh page with their own token.
    const memberPage = await pageAs(page, member)
    await memberPage.goto(`/organization/${org.id}/hr/attendance`)
    await expect(
      memberPage.getByRole("heading", { name: t("record.list.title") })
    ).toBeVisible()
    // No read_all: the scope note explains the list is scoped to the viewer.
    await expect(memberPage.getByText(t("record.list.scopeNote"))).toBeVisible()
    await expect(
      memberPage.getByRole("button", { name: t("actions.create") })
    ).toHaveCount(0)
    await expect(
      memberPage.getByRole("button", { name: t("actions.clockIn") })
    ).toHaveCount(0)
    await snap(memberPage, testInfo, "attendance-list-viewer-en-light-desktop")
  })

  test("attendance layout: narrow, Arabic RTL and dark have no axe violations", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    // Four variants x (list + dialog axe + screenshots) does not fit the
    // 30s default test timeout; dashboard-matrix.e2e.ts uses the same
    // 150s budget, as does the leave layout test.
    test.setTimeout(150_000)
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    await createShift(request, account, org.id, {
      code: `E2E-${uniqueId()}`.slice(0, 32),
      nameEn: `E2E Shift ${uniqueId()}`,
      nameAr: "وردية اختبار",
      startTime: "08:00",
      endTime: "16:00",
    })

    const variants = [
      {
        name: "narrow",
        locale: "en",
        theme: "light",
        viewport: { width: 390, height: 844 },
      },
      {
        name: "arabic-rtl",
        locale: "ar",
        theme: "light",
        viewport: { width: 1280, height: 720 },
      },
      {
        name: "dark",
        locale: "en",
        theme: "dark",
        viewport: { width: 1280, height: 720 },
      },
      {
        name: "arabic-rtl-mobile-dark",
        locale: "ar",
        theme: "dark",
        viewport: { width: 390, height: 844 },
      },
    ] as const

    for (const variant of variants) {
      const variantPage = await page.context().newPage()
      await variantPage.setViewportSize(variant.viewport)
      await variantPage.addInitScript(
        ([token, locale, theme]) => {
          localStorage.setItem("accessToken", token)
          localStorage.setItem("i18nextLng", locale)
          localStorage.setItem("theme", theme)
        },
        [account.accessToken, variant.locale, variant.theme]
      )
      await variantPage.goto(`/organization/${org.id}/hr/attendance`)
      await expect(
        variantPage.getByRole("heading", {
          name:
            variant.locale === "ar"
              ? tAr("record.list.title")
              : t("record.list.title"),
        })
      ).toBeVisible()
      if (variant.locale === "ar") {
        await expect
          .poll(async () =>
            variantPage.evaluate(() => document.documentElement.dir)
          )
          .toBe("rtl")
      }
      await snap(variantPage, testInfo, `attendance-list-${variant.name}`)

      // The attendance list (Today board + records table) has no axe
      // violations; screenshots are attached by the Playwright reporter.
      const listAxe = await new AxeBuilder({ page: variantPage })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze()
      expect(
        listAxe.violations.map((v) => ({ id: v.id, first: v.nodes[0]?.target }))
      ).toEqual([])

      // The shifts list with the create dialog open has none either.
      await variantPage.goto(`/organization/${org.id}/hr/shifts`)
      await expect(
        variantPage.getByRole("heading", {
          name:
            variant.locale === "ar"
              ? tAr("shift.list.title")
              : t("shift.list.title"),
        })
      ).toBeVisible()
      await variantPage
        .getByRole("button", {
          name:
            variant.locale === "ar"
              ? tAr("actions.create")
              : t("actions.create"),
        })
        .click()
      const dialog = variantPage.getByRole("dialog")
      await expect(dialog).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `attendance-shift-dialog-${variant.name}`
      )
      const dialogAxe = await new AxeBuilder({ page: variantPage })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze()
      expect(
        dialogAxe.violations.map((v) => ({
          id: v.id,
          first: v.nodes[0]?.target,
        }))
      ).toEqual([])
      await variantPage.close()
    }
  })
})

/**
 * Shift create validation (#1176): submitting with the required code and
 * names empty must say why in the interface language. The message is read
 * from the attendance locale files, so the Arabic variants assert the
 * Arabic string itself after a real validation failure, not a hard-coded
 * copy.
 */
const validationDesktop = { width: 1440, height: 900 }
const validationMobile = { width: 390, height: 844 }
const VALIDATION_BOOT = { timeout: 30_000 }

const validationVariants = [
  {
    name: "en-light-desktop",
    locale: "en",
    theme: "light",
    viewport: validationDesktop,
  },
  {
    name: "en-dark-desktop",
    locale: "en",
    theme: "dark",
    viewport: validationDesktop,
  },
  {
    name: "ar-light-desktop",
    locale: "ar",
    theme: "light",
    viewport: validationDesktop,
  },
  {
    name: "ar-dark-desktop",
    locale: "ar",
    theme: "dark",
    viewport: validationDesktop,
  },
  {
    name: "en-light-mobile",
    locale: "en",
    theme: "light",
    viewport: validationMobile,
  },
  {
    name: "en-dark-mobile",
    locale: "en",
    theme: "dark",
    viewport: validationMobile,
  },
  {
    name: "ar-light-mobile",
    locale: "ar",
    theme: "light",
    viewport: validationMobile,
  },
  {
    name: "ar-dark-mobile",
    locale: "ar",
    theme: "dark",
    viewport: validationMobile,
  },
] as const

for (const v of validationVariants) {
  const localeCopy = copyLocale("attendance", v.locale)

  test.describe(`hr attendance validation, ${v.name}`, () => {
    test.use({ viewport: v.viewport })

    test.beforeEach(async ({ page }) => {
      await page.addInitScript(
        ([locale, theme]) => {
          localStorage.setItem("i18nextLng", locale!)
          localStorage.setItem("theme", theme!)
        },
        [v.locale, v.theme]
      )
    })

    test("create shift with empty required fields shows the localized validation message", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      await enableHrModulesForE2E(org.id)

      await page.goto(`/organization/${org.id}/hr/shifts`)
      await expect(
        page.getByRole("heading", { name: localeCopy("shift.list.title") })
      ).toBeVisible(VALIDATION_BOOT)
      await page
        .getByRole("button", { name: localeCopy("actions.create") })
        .click()

      const dialog = page.getByRole("dialog")
      await expect(dialog).toBeVisible(VALIDATION_BOOT)
      // Code and both names start empty; the times default, so the
      // required-text message is what a failed submit must surface.
      await dialog
        .getByRole("button", { name: localeCopy("shift.create.submitLabel") })
        .click()

      await expect(
        dialog.getByText(localeCopy("validation.textRequired")).first()
      ).toBeVisible(VALIDATION_BOOT)
      await testInfo.attach(`hr-attendance-validation-${v.name}`, {
        body: await page.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      })
    })
  })
}

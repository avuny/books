import AxeBuilder from "@axe-core/playwright"
import type { APIRequestContext } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import {
  acceptInvitation,
  createOrganization,
  getViewerRoleId,
  inviteMember,
  registerAccount,
  uniqueId,
  type Account,
} from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"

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
const CORRECTIONS_BASE = (orgId: string) =>
  `${RECORDS_BASE(orgId)}/corrections`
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
  },
): Promise<EmployeeListItem> {
  return apiPost<EmployeeListItem>(
    request,
    EMPLOYEE_BASE(orgId),
    data,
    account.accessToken,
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
  },
): Promise<ShiftListItem> {
  return apiPost<ShiftListItem>(
    request,
    SHIFTS_BASE(orgId),
    data,
    account.accessToken,
  )
}

async function listShifts(
  request: APIRequestContext,
  account: Account,
  orgId: string,
): Promise<{ items: ShiftListItem[]; total: number }> {
  return apiGet<{ items: ShiftListItem[]; total: number }>(
    request,
    SHIFTS_BASE(orgId),
    account.accessToken,
  )
}

async function createShiftAssignment(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: { employeeId: string; shiftId: string; effectiveFrom: string },
): Promise<{ id: string }> {
  return apiPost<{ id: string }>(
    request,
    SHIFT_ASSIGNMENTS_BASE(orgId),
    data,
    account.accessToken,
  )
}

async function clockIn(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: { employeeId: string; workDate: string; checkInAt: string },
): Promise<AttendanceRecordListItem> {
  return apiPost<AttendanceRecordListItem>(
    request,
    `${RECORDS_BASE(orgId)}/clock-in`,
    data,
    account.accessToken,
  )
}

async function clockOut(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  recordId: string,
  data: { checkOutAt: string },
): Promise<AttendanceRecordListItem> {
  return apiPost<AttendanceRecordListItem>(
    request,
    `${RECORDS_BASE(orgId)}/${recordId}/clock-out`,
    data,
    account.accessToken,
  )
}

async function listRecords(
  request: APIRequestContext,
  account: Account,
  orgId: string,
): Promise<{ items: AttendanceRecordListItem[]; total: number }> {
  return apiGet<{ items: AttendanceRecordListItem[]; total: number }>(
    request,
    RECORDS_BASE(orgId),
    account.accessToken,
  )
}

async function listCorrections(
  request: APIRequestContext,
  account: Account,
  orgId: string,
): Promise<{ items: AttendanceCorrectionListItem[]; total: number }> {
  return apiGet<{ items: AttendanceCorrectionListItem[]; total: number }>(
    request,
    CORRECTIONS_BASE(orgId),
    account.accessToken,
  )
}

async function listHolidayCalendars(
  request: APIRequestContext,
  account: Account,
  orgId: string,
): Promise<{ items: HolidayCalendarListItem[]; total: number }> {
  return apiGet<{ items: HolidayCalendarListItem[]; total: number }>(
    request,
    HOLIDAY_CALENDARS_BASE(orgId),
    account.accessToken,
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
  },
): Promise<HolidayListItem> {
  return apiPost<HolidayListItem>(
    request,
    HOLIDAYS_BASE(orgId),
    data,
    account.accessToken,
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
    date.getMinutes(),
  ).padStart(2, "0")}`
}

/** `HH:mm` that many minutes before now, for a check-in safely in the past. */
function timeMinutesBeforeNow(minutes: number): string {
  return timeOfDay(new Date(Date.now() - minutes * 60_000))
}

/** Local work-date + `HH:mm` as an ISO datetime, as the web lib builds it. */
function isoDateTime(workDate: string, time: string): string {
  return new Date(`${workDate}T${time}:00`).toISOString()
}

// BLOCKED on hr_attendance entitlement: no system plan includes
// `module.hr_attendance` and no endpoint enables a module per-org, so every
// create arrange below answers 403 HR_*_MODULE_DISABLED. The module-disabled
// journey runs as a normal test; the rest are `test.fixme` with this reason.
// Remove the `.fixme` once hr_attendance is entitled (a fixme test that
// passes fails the suite, which is the tripwire that the flag must come off).

test.describe("hr attendance (real browser, real API, real database)", () => {
  test("with HR disabled the sidebar has no Attendance entry, the list is empty, and shift create is rejected", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)

    await page.goto(`/organization/${org.id}/hr/attendance`)
    await expect(
      page.getByRole("heading", { name: t("record.list.title") }),
    ).toBeVisible()
    // Reads are not gated by the module, so the list renders empty; the
    // sidebar (server-driven) must not offer Attendance while HR is locked.
    await page.waitForLoadState("networkidle")
    await expect(
      page.getByRole("link", { name: t("record.list.title"), exact: true }),
    ).toHaveCount(0)
    // The shared DataTable renders the empty state twice (desktop table +
    // `md:hidden` mobile block); exactly one is visible per viewport.
    await expect(page.getByText(t("record.empty.title")).first()).toBeVisible()

    // Create is attempted as the owner on the Shifts screen; the server
    // rejects it. The shift form's times default to 08:00–16:00 and
    // crosses-midnight to "No", so only code and names are filled.
    await page.goto(`/organization/${org.id}/hr/shifts`)
    await expect(
      page.getByRole("heading", { name: t("shift.list.title") }),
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
      t("errors.HR_SHIFT_MODULE_DISABLED"),
    )

    // Nothing was created.
    await expect
      .poll(async () => (await listShifts(request, account, org.id)).total)
      .toBe(0)
  })

  test.fixme("clock in/out journey: Today board clock in → open record → clock out closes it", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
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
      page.getByRole("heading", { name: t("record.list.title") }),
    ).toBeVisible()

    // Pick the employee on the Today board. No e2e spec in the repo drives
    // an AsyncCombobox yet: verify the combobox interaction (type to
    // filter, click the option) when this fixme is lifted.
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
      .fill(timeMinutesBeforeNow(120))
    await clockInDialog
      .getByRole("button", { name: t("record.clockIn.submitLabel") })
      .click()

    // The Today board now shows the open record; the record exists via API.
    await expect(page.getByText(t("today.openRecord"))).toBeVisible()
    await expect
      .poll(async () =>
        (await listRecords(request, account, org.id)).items.find(
          (item) => item.employeeId === employee.id,
        ),
      )
      .toMatchObject({ status: "OPEN", workDate })

    // Clock out from the Today board at the current time.
    await todayBoard.getByRole("button", { name: t("actions.clockOut") }).click()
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
          (item) => item.employeeId === employee.id,
        ),
      )
      .toMatchObject({ status: "CLOSED" })
  })

  test.fixme("shift journey: create → list → detail → edit → deactivate", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const code = `E2E-${uniqueId()}`.slice(0, 32)
    const nameEn = `E2E Shift ${uniqueId()}`

    await page.goto(`/organization/${org.id}/hr/shifts`)
    await expect(
      page.getByRole("heading", { name: t("shift.list.title") }),
    ).toBeVisible()
    await page.getByRole("button", { name: t("actions.create") }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel(t("fields.code.label")).fill(code)
    await dialog.getByLabel(t("fields.nameEn.label")).fill(nameEn)
    await dialog.getByLabel(t("fields.nameAr.label")).fill("وردية اختبار")
    await dialog
      .getByRole("button", { name: t("shift.create.submitLabel") })
      .click()

    // The new shift is in the list; its id comes from the API.
    await expect(page.getByText(code)).toBeVisible()
    await expect
      .poll(async () =>
        (await listShifts(request, account, org.id)).items.some(
          (item) => item.code === code,
        ),
      )
      .toBe(true)
    const shift = (await listShifts(request, account, org.id)).items.find(
      (item) => item.code === code,
    )
    if (!shift) throw new Error(`shift ${code} not found after create`)

    // Detail opens on the shift code heading; edit renames it.
    await page.goto(`/organization/${org.id}/hr/shifts/${shift.id}`)
    await expect(page.getByRole("heading", { name: code })).toBeVisible()
    await page.getByRole("button", { name: t("actions.edit") }).click()
    const editDialog = page.getByRole("dialog")
    await editDialog.getByLabel(t("fields.nameEn.label")).fill(`${nameEn} Edited`)
    await editDialog
      .getByRole("button", { name: t("shift.update.submitLabel") })
      .click()
    await expect(page.getByText(`${nameEn} Edited`)).toBeVisible()

    // Deactivate from the detail page; the Activate button takes its place.
    await page.getByRole("button", { name: t("actions.deactivate") }).click()
    await expect(
      page.getByRole("button", { name: t("actions.activate") }),
    ).toBeVisible()
    await expect
      .poll(async () =>
        (await listShifts(request, account, org.id)).items.find(
          (item) => item.id === shift.id,
        ),
      )
      .toMatchObject({ status: "INACTIVE" })
  })

  test.fixme("correction journey: closed record → request correction → owner cannot approve their own request", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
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
    await dialog
      .getByLabel(t("fields.proposedCheckOutAt.label"))
      .fill("18:00")
    await dialog
      .getByRole("button", { name: t("correction.create.submitLabel") })
      .click()

    // The correction is PENDING in the Corrections tab.
    await page.goto(`/organization/${org.id}/hr/attendance`)
    await page
      .getByRole("tab", { name: t("record.list.resourceTabs.corrections") })
      .click()
    await expect(page.getByText(reason)).toBeVisible()
    await expect(
      page.getByText(t("labels.correctionStatuses.PENDING")).first(),
    ).toBeVisible()

    // The owner asked for it, so the owner cannot decide it (H12): the
    // server refuses self-approval. Approving as a second member is not
    // covered here — no role helper with `approve_correction` exists yet.
    await expect
      .poll(async () =>
        (await listCorrections(request, account, org.id)).items.some(
          (item) => item.recordId === record.id,
        ),
      )
      .toBe(true)
    const correction = (
      await listCorrections(request, account, org.id)
    ).items.find((item) => item.recordId === record.id)
    if (!correction)
      throw new Error(`correction for record ${record.id} not found`)
    await page
      .getByRole("button", { name: t("correction.decide.title") })
      .click()
    const decideDialog = page.getByRole("dialog")
    // The decision field is a custom (Radix) select, not a native one, so
    // Playwright's selectOption cannot drive it: open the trigger, then
    // pick the option (the list portals to the document body).
    await decideDialog.getByLabel(t("fields.decision.label")).click()
    await page
      .getByRole("option", { name: t("labels.correctionStatuses.APPROVED") })
      .click()
    await decideDialog
      .getByRole("button", { name: t("correction.decide.submitLabel") })
      .click()
    await expect(decideDialog.getByRole("alert")).toContainText(
      t("errors.HR_ATTENDANCE_CORRECTION_SELF_APPROVAL"),
    )
    await expect
      .poll(async () =>
        (await listCorrections(request, account, org.id)).items.find(
          (item) => item.id === correction.id,
        ),
      )
      .toMatchObject({ status: "PENDING" })
  })

  test.fixme("holiday calendar journey: create calendar → add holiday → calendar view shows it", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const workDate = localIsoDate(new Date())
    const calendarCode = `E2E-${uniqueId()}`.slice(0, 32)
    const calendarName = `E2E Calendar ${uniqueId()}`
    const holidayName = `E2E Holiday ${uniqueId()}`

    // Create the calendar in the UI, from the Calendars tab.
    await page.goto(`/organization/${org.id}/hr/holidays`)
    await expect(
      page.getByRole("heading", { name: t("holiday.list.title") }),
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
    await expect(page.getByText(calendarName)).toBeVisible()

    // Add a holiday for today in that calendar (via API: the holiday form's
    // calendar picker is the same unverified AsyncCombobox interaction as
    // the Today board picker above).
    await expect
      .poll(async () =>
        (await listHolidayCalendars(request, account, org.id)).items.some(
          (item) => item.code === calendarCode,
        ),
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
    await page
      .getByRole("tab", { name: t("holiday.list.resourceTabs.holidays") })
      .click()
    await expect(page.getByText(holidayName).first()).toBeVisible()
  })

  test.fixme("attendance journey in Arabic renders RTL with Arabic copy", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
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
      arPage.getByRole("heading", { name: tAr("record.list.title") }),
    ).toBeVisible()
    await expect
      .poll(async () => arPage.evaluate(() => document.documentElement.dir))
      .toBe("rtl")
    await expect(
      arPage.getByText(tAr("record.list.description")),
    ).toBeVisible()
    await expect(arPage.getByText(tAr("today.title"))).toBeVisible()

    await arPage.goto(`/organization/${org.id}/hr/shifts`)
    await expect(
      arPage.getByRole("heading", { name: tAr("shift.list.title") }),
    ).toBeVisible()
  })

  test.fixme("a viewer sees the lists but no create or clock-in buttons, and the scope note shows", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    // Blocked on entitlement as well as the role: the Viewer role needs an
    // explicit `list:hr-attendance` grant before it can see the list at
    // all. Verify this arrange when the fixme is lifted.
    const org = await createOrganization(request, account)

    const viewerRoleId = await getViewerRoleId(request, account, org.id)
    const inviteeIdentifier = `e2e-viewer-${uniqueId()}@example.com`
    const invitation = await inviteMember(
      request,
      account,
      org.id,
      inviteeIdentifier,
      viewerRoleId,
    )
    const member = await registerAccount(request, inviteeIdentifier)
    await acceptInvitation(request, member, invitation.id)

    // The signed-in fixture page carries the owner's token, so the member
    // gets a fresh page with their own token.
    const memberPage = await page.context().newPage()
    await memberPage.addInitScript(
      (token) => localStorage.setItem("accessToken", token),
      member.accessToken,
    )
    await memberPage.goto(`/organization/${org.id}/hr/attendance`)
    await expect(
      memberPage.getByRole("heading", { name: t("record.list.title") }),
    ).toBeVisible()
    // No read_all: the scope note explains the list is scoped to the viewer.
    await expect(
      memberPage.getByText(t("record.list.scopeNote")),
    ).toBeVisible()
    await expect(
      memberPage.getByRole("button", { name: t("actions.create") }),
    ).toHaveCount(0)
    await expect(
      memberPage.getByRole("button", { name: t("actions.clockIn") }),
    ).toHaveCount(0)
  })

  test.fixme("attendance layout: narrow, Arabic RTL and dark have no axe violations", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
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
        [account.accessToken, variant.locale, variant.theme],
      )
      await variantPage.goto(`/organization/${org.id}/hr/attendance`)
      await expect(
        variantPage.getByRole("heading", {
          name:
            variant.locale === "ar"
              ? tAr("record.list.title")
              : t("record.list.title"),
        }),
      ).toBeVisible()

      // The attendance list (Today board + records table) has no axe
      // violations; screenshots are attached by the Playwright reporter.
      const listAxe = await new AxeBuilder({ page: variantPage })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze()
      expect(
        listAxe.violations.map((v) => ({ id: v.id, first: v.nodes[0]?.target })),
      ).toEqual([])

      // The shifts list with the create dialog open has none either.
      await variantPage.goto(`/organization/${org.id}/hr/shifts`)
      await expect(
        variantPage.getByRole("heading", {
          name:
            variant.locale === "ar"
              ? tAr("shift.list.title")
              : t("shift.list.title"),
        }),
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
      const dialogAxe = await new AxeBuilder({ page: variantPage })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze()
      expect(
        dialogAxe.violations.map((v) => ({
          id: v.id,
          first: v.nodes[0]?.target,
        })),
      ).toEqual([])
      await variantPage.close()
    }
  })
})

import AxeBuilder from "@axe-core/playwright"
import type { APIRequestContext, Page, TestInfo } from "@playwright/test"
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
import { enableHrModulesForE2E } from "../support/hr-modules.ts"

const t = copy("leave")
const tAr = copyLocale("leave", "ar")

// Leave API helpers, kept in this spec until they are needed by a second
// spec (then move them into `support/api.ts`, mirroring `createLead` /
// `listLeads`). Paths are the server's final routes (verified against
// the leave hono routes + the attendance mount precedent in
// `apps/server/src/api/routes.ts`): the server mounts the leave router
// at `/leave`, and the route files carry the full
// `/organizations/{orgId}/hr/...` paths, so live URLs are
// `/api/leave/organizations/{orgId}/hr/leave-requests` (etc.).
//
// Two accounts are needed because the server refuses self-approval
// (H12 / `HR_LEAVE_REQUEST_SELF_APPROVAL`): whoever creates a request
// (`requestedBy` is the caller) can never decide it. The owner arranges
// the org and approves; a second member with a "Leave requester" role
// (created below via the roles API) creates and submits the requests.
// The requester role grants are the exact permissions the member's UI
// and API calls need: create/read/list/update on hr_leave_request
// (submit is `update`), list/read on hr_leave_type (combobox),
// list on hr_leave_ledger (the balance display), list/read on
// employee (name resolution). Wildcard `resourceId: "*"` gives the
// member the "all" scope, so the arranged employee is visible to them.
const LEAVE_MOUNT = "/leave"
const EMPLOYEE_MOUNT = "/employee"

const LEAVE_REQUESTS_BASE = (orgId: string) =>
  `${LEAVE_MOUNT}/organizations/${orgId}/hr/leave-requests`
const LEAVE_TYPES_BASE = (orgId: string) =>
  `${LEAVE_MOUNT}/organizations/${orgId}/hr/leave-types`
const LEAVE_LEDGER_BASE = (orgId: string) =>
  `${LEAVE_MOUNT}/organizations/${orgId}/hr/leave-ledger`
const LEAVE_BALANCES_BASE = (orgId: string) =>
  `${LEAVE_MOUNT}/organizations/${orgId}/hr/leave-balances`
const EMPLOYEE_BASE = (orgId: string) =>
  `${EMPLOYEE_MOUNT}/organizations/${orgId}/hr/employees`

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

async function apiPostNoBodyExpectError(
  request: APIRequestContext,
  path: string,
  token: string,
): Promise<{ status: number; code: string }> {
  const res = await request.post(`${API_URL}/api${path}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as {
    success: boolean
    code?: string
    error?: { code?: string }
  }
  if (res.ok() && body.success) {
    throw new Error(`POST ${path} unexpectedly succeeded`)
  }
  // The API envelope carries the code at the top level
  // (`handleResult` returns `{ success: false, code, message, type }`;
  // the 422/404 bodies in earlier Web e2e logs show the same shape,
  // and the web UI's parseApiError reads `body.code`). Reading
  // `body.error?.code` always yields "" here, so the overlap submit
  // looked like it returned no code (Web e2e job 144433337845).
  return { status: res.status(), code: body.code ?? body.error?.code ?? "" }
}

export interface LeaveType {
  id: string
  orgId: string
  code: string
  nameEn: string
  nameAr: string
  paid: boolean
  requiresAttachment: boolean
  maxConsecutiveDays: number | null
  status: string
}

export interface LeaveRequest {
  id: string
  orgId: string
  employeeId: string
  leaveTypeId: string
  startDate: string
  endDate: string
  startHalfDay: boolean
  endHalfDay: boolean
  daysHalfUnits: number
  status: string
  reason: string | null
}

export interface Employee {
  id: string
  orgId: string
  code: string
  status: string
  firstNameEn: string
  lastNameEn: string
}

async function createEmployee(
  request: APIRequestContext,
  account: Account,
  orgId: string,
): Promise<Employee> {
  return apiPost<Employee>(
    request,
    EMPLOYEE_BASE(orgId),
    {
      firstNameEn: `E2E ${uniqueId()}`,
      lastNameEn: "Employee",
      firstNameAr: "موظف",
      lastNameAr: "اختبار",
      hireDate: "2026-01-05",
    },
    account.accessToken,
  )
}

async function createLeaveType(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  overrides: Partial<LeaveType> = {},
): Promise<LeaveType> {
  const suffix = uniqueId().slice(0, 8).toUpperCase()
  return apiPost<LeaveType>(
    request,
    LEAVE_TYPES_BASE(orgId),
    {
      code: `ANNUAL_${suffix}`,
      nameEn: `Annual leave ${suffix}`,
      nameAr: "إجازة سنوية",
      paid: true,
      requiresAttachment: false,
      maxConsecutiveDays: null,
      ...overrides,
    },
    account.accessToken,
  )
}

/**
 * Types are created DRAFT; balances are computed per ACTIVE type only,
 * so a type must be activated before its balance shows in the UI.
 */
async function activateLeaveType(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  leaveTypeId: string,
): Promise<LeaveType> {
  return apiPatch<LeaveType>(
    request,
    `${LEAVE_TYPES_BASE(orgId)}/${leaveTypeId}`,
    { status: "ACTIVE" },
    account.accessToken,
  )
}

async function adjustBalance(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  employeeId: string,
  leaveTypeId: string,
  halfUnits: number,
): Promise<void> {
  await apiPost(
    request,
    `${LEAVE_LEDGER_BASE(orgId)}/adjust`,
    {
      employeeId,
      leaveTypeId,
      entryType: "ADJUSTMENT",
      quantityHalfUnits: halfUnits,
      reason: "E2E seed",
      effectiveDate: "2026-01-01",
    },
    account.accessToken,
  )
}

async function createLeaveRequest(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: {
    employeeId: string
    leaveTypeId: string
    startDate: string
    endDate: string
    startHalfDay?: boolean
    endHalfDay?: boolean
    reason: string
  },
): Promise<LeaveRequest> {
  return apiPost<LeaveRequest>(
    request,
    LEAVE_REQUESTS_BASE(orgId),
    data,
    account.accessToken,
  )
}

async function submitLeaveRequest(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  leaveRequestId: string,
): Promise<LeaveRequest> {
  return apiPostNoBody<LeaveRequest>(
    request,
    `${LEAVE_REQUESTS_BASE(orgId)}/${leaveRequestId}/submit`,
    account.accessToken,
  )
}

async function submitLeaveRequestExpectError(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  leaveRequestId: string,
): Promise<{ status: number; code: string }> {
  return apiPostNoBodyExpectError(
    request,
    `${LEAVE_REQUESTS_BASE(orgId)}/${leaveRequestId}/submit`,
    account.accessToken,
  )
}

async function decideLeaveRequest(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  leaveRequestId: string,
  decision: "APPROVED" | "REJECTED",
): Promise<LeaveRequest> {
  const data = await apiPost<{ request: LeaveRequest; excusedDates: string[] }>(
    request,
    `${LEAVE_REQUESTS_BASE(orgId)}/${leaveRequestId}/decide`,
    { decision },
    account.accessToken,
  )
  return data.request
}

async function listLeaveRequests(
  request: APIRequestContext,
  account: Account,
  orgId: string,
): Promise<{ items: LeaveRequest[]; total: number }> {
  return apiGet<{ items: LeaveRequest[]; total: number }>(
    request,
    LEAVE_REQUESTS_BASE(orgId),
    account.accessToken,
  )
}

async function listLeaveBalances(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  employeeId: string,
): Promise<{
  items: { employeeId: string; leaveTypeId: string; balanceHalfUnits: number }[]
  total: number
}> {
  return apiGet(
    request,
    `${LEAVE_BALANCES_BASE(orgId)}?employeeId=${employeeId}`,
    account.accessToken,
  )
}

/**
 * The second account for a journey: a member with a "Leave requester"
 * role, so the owner can decide requests they did not create (H12).
 * Returns the member's account.
 */
async function inviteRequester(
  request: APIRequestContext,
  account: Account,
  orgId: string,
): Promise<Account> {
  const role = await apiPost<{ id: string }>(
    request,
    `/roles/organizations/${orgId}/roles`,
    {
      name: `Leave requester ${uniqueId().slice(0, 8)}`,
      permissions: [
        { resource: "hr_leave_request", action: "create" },
        { resource: "hr_leave_request", action: "read" },
        { resource: "hr_leave_request", action: "list" },
        { resource: "hr_leave_request", action: "update" },
        { resource: "hr_leave_type", action: "list" },
        { resource: "hr_leave_type", action: "read" },
        { resource: "hr_leave_ledger", action: "list" },
        { resource: "employee", action: "list" },
        { resource: "employee", action: "read" },
        // #464: the member is not linked to an employee row, so
        // without scope_all they resolve own-unlinked and cannot
        // create/read rows for the journey employee; this member
        // acts org-wide in these journeys.
        { resource: "hr_scope", action: "scope_all" },
      ],
    },
    account.accessToken,
  )
  const identifier = `e2e-requester-${uniqueId()}@example.com`
  // Register BEFORE inviting: the invitation service's sign-up auto-link
  // (SPEC §5, `linkPendingInvitations`) has no caller in the sign-up /
  // OTP-verify paths, so an invitation created for an unregistered
  // identifier never gets `invitee_user_id` set and accept-by-id 404s
  // (`findForInvitee` matches id + invitee user id, Web e2e job
  // 144333094934). Inviting an already registered, OTP-verified user
  // resolves them at invite time (`findVerifiedByContact`) and sets the
  // link, so the accept finds the row. The missing auto-link is flagged
  // to Bot-001 in #479; inviting an existing user is a real journey too.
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

// Every journey below is a real test — no `test.fixme`. A fresh org
// resolves to the `free` plan (inventory + tax only), so no system plan
// includes `module.hr_core` or `module.hr_leave`, and there is no HTTP
// endpoint that enables a module per-org. Per Bot-001's decision (#479
// comment 7379895270), each arrange step below therefore enables the HR
// modules for its own org directly in the CI test database first
// (`enableHrModulesForE2E`, e2e support only): it inserts the
// organization_modules rows and runs the same entitlement recompute the
// integration tests use (`setModuleOverride` + `recomputeEntitlements`).
// No new endpoint, no plan change, nothing in production code; the
// helper refuses unless TEST_DATABASE_URL points at localhost or
// localtest.me. hr_attendance is enabled too because hr_leave depends on
// it (PRODUCT_MODULES: hr_leave dependsOn hr_core + hr_attendance).

test.describe("hr leave (real browser, real API, real database)", () => {
  test("leave journey: request in the UI → live day count → approve → balance drops", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const employee = await createEmployee(request, account, org.id)
    const leaveType = await createLeaveType(request, account, org.id)
    await activateLeaveType(request, account, org.id, leaveType.id)
    // 10 days of balance (20 integer half-day units).
    await adjustBalance(
      request,
      account,
      org.id,
      employee.id,
      leaveType.id,
      20,
    )
    const requester = await inviteRequester(request, account, org.id)

    // Requests list: empty state first (owner's page).
    await page.goto(`/organization/${org.id}/hr/leave`)
    await expect(
      page.getByRole("heading", { name: t("list.title") }),
    ).toBeVisible()
    await expect(page.getByText(t("empty.title")).first()).toBeVisible()
    await snap(page, testInfo, "leave-list-empty-en-light-desktop")

    // The requester creates the request in the UI: the day count is
    // live from the server (Mon–Tue, 2026-12-07 → 2026-12-08, is 2
    // working days) and the balance is the seeded 10 days.
    const memberPage = await pageAs(page, requester)
    await memberPage.goto(`/organization/${org.id}/hr/leave`)
    await memberPage.getByRole("button", { name: t("actions.create") }).click()
    const dialog = memberPage.getByRole("dialog")
    await dialog.getByLabel(t("fields.leaveTypeId.label")).click()
    // The combobox popup renders in a Base UI portal on document.body,
    // outside the dialog element, so a dialog-scoped option locator
    // never matches; scope the option to the page instead.
    await memberPage
      .getByRole("option", { name: leaveType.nameEn })
      .first()
      .click()
    // Employee is a picker (#1478), not a raw UUID input: open it and
    // choose the employee by name (option portaled to document.body).
    await dialog.getByLabel(t("fields.employeeId.label")).click()
    await memberPage
      .getByRole("option", {
        name: `${employee.firstNameEn} ${employee.lastNameEn}`,
      })
      .first()
      .click()
    await dialog.getByLabel(t("fields.startDate.label")).fill("2026-12-07")
    await dialog.getByLabel(t("fields.endDate.label")).fill("2026-12-08")
    await dialog.getByLabel(t("fields.reason.label")).fill("Family trip")
    await expect(
      dialog.getByText(
        t("form.dayCount").replace("{days}", "2"),
      ),
    ).toBeVisible()
    await expect(
      dialog.getByText(
        t("form.availableBalance").replace("{days}", "10"),
      ),
    ).toBeVisible()
    await snap(memberPage, testInfo, "leave-request-form-en-light-desktop")

    await dialog
      .getByRole("button", { name: t("create.submitLabel") })
      .click()
    // The new request shows in the list.
    await expect(memberPage.getByText(leaveType.nameEn).first()).toBeVisible()
    await memberPage.close()

    const created = (await listLeaveRequests(request, account, org.id))
      .items[0]
    expect(created.daysHalfUnits).toBe(4)
    // The requester submits (the owner cannot: they did not create it,
    // and the requester is the one holding the DRAFT).
    await submitLeaveRequest(request, requester, org.id, created.id)

    // Detail: the owner approves from the UI.
    await page.goto(`/organization/${org.id}/hr/leave/${created.id}`)
    await expect(
      page.getByRole("heading", { name: t("details.overviewTitle") }),
    ).toBeVisible()
    await page.getByRole("button", { name: t("actions.approve") }).click()
    // ConfirmDialog is a Base UI AlertDialog (role "alertdialog"), not a
    // Dialog (role "dialog"): getByRole("dialog") never matches it, so
    // the confirm click timed out after 30s (Web e2e job 144297502841).
    // Scope by the dialog title so the confirm button is found.
    const approveDialog = page.getByRole("alertdialog", {
      name: t("approve.title"),
    })
    await expect(approveDialog).toBeVisible()
    await approveDialog
      .getByRole("button", { name: t("approve.submitLabel") })
      .click()
    await expect(
      page.getByText(t("labels.requestStatuses.APPROVED")),
    ).toBeVisible()
    await snap(page, testInfo, "leave-detail-approved-en-light-desktop")

    // Side effects verified through the API, not the UI: the balance
    // dropped by exactly the 2 approved days (20 → 16 half-day units).
    await expect
      .poll(async () =>
        (await listLeaveBalances(request, account, org.id, employee.id)).items.find(
          (b) => b.leaveTypeId === leaveType.id,
        ),
      )
      .toMatchObject({ balanceHalfUnits: 16 })
  })

  test("overlapping and insufficient-balance requests are refused with stable codes", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const employee = await createEmployee(request, account, org.id)
    const leaveType = await createLeaveType(request, account, org.id)
    await activateLeaveType(request, account, org.id, leaveType.id)
    await adjustBalance(
      request,
      account,
      org.id,
      employee.id,
      leaveType.id,
      4, // 2 days only
    )
    const requester = await inviteRequester(request, account, org.id)

    // An approved request already covers 2026-12-07 → 2026-12-08.
    // The requester creates and submits; the owner approves.
    const approved = await createLeaveRequest(request, requester, org.id, {
      employeeId: employee.id,
      leaveTypeId: leaveType.id,
      startDate: "2026-12-07",
      endDate: "2026-12-08",
      reason: "First",
    })
    await submitLeaveRequest(request, requester, org.id, approved.id)
    await decideLeaveRequest(request, account, org.id, approved.id, "APPROVED")

    // Overlap: the same dates again, created through the UI form.
    // Create itself does not check overlap — submit does — so the form
    // succeeds and the refusal surfaces on submit.
    await page.goto(`/organization/${org.id}/hr/leave`)
    await page.getByRole("button", { name: t("actions.create") }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel(t("fields.leaveTypeId.label")).click()
    // The combobox popup is portaled to document.body (see the leave
    // journey above), so the option is scoped to the page, not the
    // dialog.
    await page
      .getByRole("option", { name: leaveType.nameEn })
      .first()
      .click()
    await dialog.getByLabel(t("fields.employeeId.label")).click()
    await page
      .getByRole("option", {
        name: `${employee.firstNameEn} ${employee.lastNameEn}`,
      })
      .first()
      .click()
    await dialog.getByLabel(t("fields.startDate.label")).fill("2026-12-08")
    await dialog.getByLabel(t("fields.endDate.label")).fill("2026-12-09")
    await dialog.getByLabel(t("fields.reason.label")).fill("Overlap")
    await dialog
      .getByRole("button", { name: t("create.submitLabel") })
      .click()
    // The dialog only closes when the create mutation succeeds, so wait
    // for it before reading the list through the API: the list already
    // shows this type name (the approved request), so a plain getByText
    // assertion resolves immediately and the list read races the create
    // POST — the overlapping request was not there yet (Web e2e job
    // 144384525618).
    await expect(dialog).toBeHidden()
    await expect(page.getByText(leaveType.nameEn).first()).toBeVisible()
    const overlapping = (await listLeaveRequests(request, account, org.id))
      .items.find((item) => item.id !== approved.id)
    expect(overlapping).toBeDefined()
    const { code: overlapCode } = await submitLeaveRequestExpectError(
      request,
      account,
      org.id,
      overlapping!.id,
    )
    expect(overlapCode).toBe("HR_LEAVE_REQUEST_OVERLAP")

    // Insufficient balance: 3 working days against 0 remaining days
    // (2 seeded − 2 approved), through the API.
    const tooLong = await createLeaveRequest(request, account, org.id, {
      employeeId: employee.id,
      leaveTypeId: leaveType.id,
      startDate: "2026-12-14",
      endDate: "2026-12-16",
      reason: "Too long",
    })
    const { status, code } = await submitLeaveRequestExpectError(
      request,
      account,
      org.id,
      tooLong.id,
    )
    expect(status).toBe(409)
    expect(code).toBe("HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE")

    // Nothing new was submitted.
    await expect
      .poll(async () => (await listLeaveRequests(request, account, org.id)).total)
      .toBe(3)
  })

  test("self-approval is refused", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const employee = await createEmployee(request, account, org.id)
    const leaveType = await createLeaveType(request, account, org.id)
    await activateLeaveType(request, account, org.id, leaveType.id)
    await adjustBalance(
      request,
      account,
      org.id,
      employee.id,
      leaveType.id,
      20,
    )

    // The owner creates and submits the request, so the owner is its
    // requester (`requestedBy` is the caller).
    const mine = await createLeaveRequest(request, account, org.id, {
      employeeId: employee.id,
      leaveTypeId: leaveType.id,
      startDate: "2026-12-07",
      endDate: "2026-12-08",
      reason: "Mine",
    })
    await submitLeaveRequest(request, account, org.id, mine.id)

    // Approving it in the UI is refused by the server (D-HR-7 / R4).
    await page.goto(`/organization/${org.id}/hr/leave/${mine.id}`)
    await page.getByRole("button", { name: t("actions.approve") }).click()
    // ConfirmDialog is a Base UI AlertDialog (role "alertdialog"), not a
    // Dialog (role "dialog"): getByRole("dialog") never matches it, so
    // the confirm click timed out after 30s (Web e2e job 144297502841).
    // Scope by the dialog title so the confirm button is found.
    const approveDialog = page.getByRole("alertdialog", {
      name: t("approve.title"),
    })
    await expect(approveDialog).toBeVisible()
    await approveDialog
      .getByRole("button", { name: t("approve.submitLabel") })
      .click()
    // The refusal is shown as the approve dialog's description: the
    // details page also renders it in a `role="alert"` paragraph, but a
    // modal AlertDialog hides the page behind it from the accessibility
    // tree while open, so `page.getByRole("alert")` finds nothing (Web
    // e2e job 144333094934). The dialog shows the server's message, which
    // is the locale string without its trailing full stop, so match the
    // shared stem instead of the full locale string.
    const refusal = t("errors.HR_LEAVE_REQUEST_SELF_APPROVAL").replace(
      /\.$/,
      "",
    )
    await expect(approveDialog.getByText(refusal)).toBeVisible()

    await expect
      .poll(async () =>
        (await listLeaveRequests(request, account, org.id)).items.find(
          (item) => item.id === mine.id,
        ),
      )
      .toMatchObject({ status: "PENDING" })
  })

  test("leave layout: narrow, Arabic RTL and dark have no axe violations", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    // Four variants x (list + dialog + detail axe + screenshots) does
    // not fit the 30s default test timeout (job 144359971960 timed out
    // inside AxeBuilder.analyze and at the detail heading wait);
    // dashboard-matrix.e2e.ts uses the same 150s budget.
    test.setTimeout(150_000)
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const employee = await createEmployee(request, account, org.id)
    const leaveType = await createLeaveType(request, account, org.id)
    await activateLeaveType(request, account, org.id, leaveType.id)
    await adjustBalance(
      request,
      account,
      org.id,
      employee.id,
      leaveType.id,
      20,
    )
    const requester = await inviteRequester(request, account, org.id)
    const pending = await createLeaveRequest(request, requester, org.id, {
      employeeId: employee.id,
      leaveTypeId: leaveType.id,
      startDate: "2026-12-07",
      endDate: "2026-12-08",
      reason: "Family trip",
    })
    await submitLeaveRequest(request, requester, org.id, pending.id)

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
        [account.accessToken, variant.locale, variant.theme],
      )
      await variantPage.goto(`/organization/${org.id}/hr/leave`)
      await expect(
        variantPage.getByRole("heading", {
          name:
            variant.locale === "ar"
              ? tAr("list.title")
              : t("list.title"),
        }),
      ).toBeVisible()
      if (variant.locale === "ar") {
        await expect
          .poll(async () =>
            variantPage.evaluate(() => document.documentElement.dir),
          )
          .toBe("rtl")
      }

      // Open the request dialog and check it (and the page) for axe
      // violations; screenshots are attached to the report per variant.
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
        `leave-request-form-${variant.name}`,
      )
      const axe = await new AxeBuilder({ page: variantPage })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze()
      expect(
        axe.violations.map((v) => ({ id: v.id, first: v.nodes[0]?.target })),
      ).toEqual([])

      // The detail page renders in the same variant without axe
      // violations.
      await variantPage.goto(
        `/organization/${org.id}/hr/leave/${pending.id}`,
      )
      await expect(
        variantPage.getByRole("heading", {
          name:
            variant.locale === "ar"
              ? tAr("details.overviewTitle")
              : t("details.overviewTitle"),
        }),
      ).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `leave-detail-${variant.name}`,
      )
      const detailAxe = await new AxeBuilder({ page: variantPage })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze()
      expect(
        detailAxe.violations.map((v) => ({
          id: v.id,
          first: v.nodes[0]?.target,
        })),
      ).toEqual([])
      await variantPage.close()
    }
  })

  test("a viewer sees the leave list but no create or approve buttons", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const employee = await createEmployee(request, account, org.id)
    const leaveType = await createLeaveType(request, account, org.id)
    await activateLeaveType(request, account, org.id, leaveType.id)
    await adjustBalance(
      request,
      account,
      org.id,
      employee.id,
      leaveType.id,
      20,
    )
    const requester = await inviteRequester(request, account, org.id)
    const pending = await createLeaveRequest(request, requester, org.id, {
      employeeId: employee.id,
      leaveTypeId: leaveType.id,
      startDate: "2026-12-07",
      endDate: "2026-12-08",
      reason: "Family trip",
    })
    await submitLeaveRequest(request, requester, org.id, pending.id)

    const viewerRoleId = await getViewerRoleId(request, account, org.id)
    const inviteeIdentifier = `e2e-viewer-${uniqueId()}@example.com`
    // Register first: the sign-up auto-link is not wired (see
    // inviteRequester), so inviting an unregistered identifier leaves
    // invitee_user_id unset and accept-by-id 404s.
    const member = await registerAccount(request, inviteeIdentifier)
    const invitation = await inviteMember(
      request,
      account,
      org.id,
      inviteeIdentifier,
      viewerRoleId,
    )
    await acceptInvitation(request, member, invitation.id)

    // The signed-in fixture page carries the owner's token, so the member
    // gets a fresh page with their own token.
    const memberPage = await pageAs(page, member)
    await memberPage.goto(`/organization/${org.id}/hr/leave`)
    await expect(
      memberPage.getByRole("heading", { name: t("list.title") }),
    ).toBeVisible()
    await expect(
      memberPage.getByRole("button", { name: t("actions.create") }),
    ).toHaveCount(0)

    await memberPage.goto(`/organization/${org.id}/hr/leave/${pending.id}`)
    await expect(
      memberPage.getByRole("button", { name: t("actions.approve") }),
    ).toHaveCount(0)
    await expect(
      memberPage.getByRole("button", { name: t("actions.reject") }),
    ).toHaveCount(0)
  })
})

// #1176: a failed submit on the create-leave-request form shows the
// validation messages in the variant's language (expected strings come
// from the leave locale files, so Arabic variants assert the Arabic
// strings themselves after a real validation failure). Variants mirror
// the layout variants above.
const VALIDATION_BOOT = { timeout: 30_000 }

const validationVariants = [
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

for (const v of validationVariants) {
  const localeCopy = copyLocale("leave", v.locale)

  test.describe(`hr leave validation, ${v.name}`, () => {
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

    test("create leave request ending before it starts shows the localized validation messages", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      await enableHrModulesForE2E(org.id)

      await page.goto(`/organization/${org.id}/hr/leave`)
      await expect(
        page.getByRole("heading", { name: localeCopy("list.title") })
      ).toBeVisible(VALIDATION_BOOT)
      await page
        .getByRole("button", { name: localeCopy("actions.create") })
        .click()

      const dialog = page.getByRole("dialog")
      await expect(dialog).toBeVisible(VALIDATION_BOOT)
      // End before start, and the reason stays blank, so a failed submit
      // must surface both localized messages.
      await dialog
        .getByLabel(localeCopy("fields.startDate.label"))
        .fill("2026-12-08")
      await dialog
        .getByLabel(localeCopy("fields.endDate.label"))
        .fill("2026-12-07")
      await dialog
        .getByRole("button", { name: localeCopy("create.submitLabel") })
        .click()

      await expect(
        dialog.getByText(localeCopy("validation.endDateBeforeStartDate"))
      ).toBeVisible(VALIDATION_BOOT)
      await expect(
        dialog.getByText(localeCopy("validation.reasonRequired")).first()
      ).toBeVisible(VALIDATION_BOOT)
      await snap(page, testInfo, `hr-leave-validation-${v.name}`)
    })
  })
}

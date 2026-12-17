import { execFile } from "node:child_process"
import { promisify } from "node:util"
import AxeBuilder from "@axe-core/playwright"
import type { APIRequestContext, Page, TestInfo } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import {
  acceptInvitation,
  createOrganization,
  inviteMember,
  registerAccount,
  uniqueId,
  type Account,
} from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"
import { API_URL, REPO_ROOT } from "../support/env.ts"
import { enableHrModulesForE2E } from "../support/hr-modules.ts"

const execFileAsync = promisify(execFile)

const t = copy("self-service")
const tAr = copyLocale("self-service", "ar")

// Self-service API helpers, kept in this spec until they are needed by a
// second spec (then move them into `support/api.ts`, mirroring
// `createLead` / `listLeads`). Paths are the server's final routes
// (BUILD-BRIEF): the server mounts the self-service router at
// `/self-service`, and the route files carry the full
// `/organizations/{orgId}/hr/me/...` paths, so live URLs are
// `/api/self-service/organizations/{orgId}/hr/me` (etc.).
//
// Two member accounts are needed because the server refuses
// self-decision (H12 / `HR_SELF_SELF_DECISION`):
// whoever creates a change request (`requestedBy` is the caller) can
// never decide it. The owner arranges the org and decides as HR; a
// member with a "Self-service member" role (created below via the roles
// API) creates the requests and uses /me. The member role grants are
// the exact permissions the member's UI and API calls need:
// read + request_change + decide on hr_self (decide is granted so the
// self-decision refusal is exercised at the service, not at the
// missing-grant, level), create/read/list on hr_leave_request,
// list/read on hr_leave_type, list on hr_leave_ledger, create/read/
// list/update on hr_attendance (clock in/out), list/read on
// hr_expense_claim, list/read on employee. The member's employee row
// is linked by creating it with `userId` set to the member's user id
// (employee create accepts `userId`; one member links to at most one
// employee per org, R4).
const SELF_SERVICE_MOUNT = "/self-service"
const EMPLOYEE_MOUNT = "/employee"
const LEAVE_MOUNT = "/leave"
const EXPENSES_MOUNT = "/expenses"

const ME_BASE = (orgId: string) =>
  `${SELF_SERVICE_MOUNT}/organizations/${orgId}/hr/me`
const EMPLOYEE_BASE = (orgId: string) =>
  `${EMPLOYEE_MOUNT}/organizations/${orgId}/hr/employees`
const LEAVE_TYPES_BASE = (orgId: string) =>
  `${LEAVE_MOUNT}/organizations/${orgId}/hr/leave-types`
const LEAVE_LEDGER_BASE = (orgId: string) =>
  `${LEAVE_MOUNT}/organizations/${orgId}/hr/leave-ledger`
const EXPENSE_CATEGORIES_BASE = (orgId: string) =>
  `${EXPENSES_MOUNT}/organizations/${orgId}/hr/expense-categories`
const EXPENSE_CLAIMS_BASE = (orgId: string) =>
  `${EXPENSES_MOUNT}/organizations/${orgId}/hr/expenses`

// Headings and text that render only after a server query resolves
// (the /me home, a change-request detail page, a section's own list)
// can take well over Playwright's 5s default expect timeout on a cold
// CI runner (two workers hammering one API): round-6 e2e 3/4 failed 8
// tests, then 5 on re-run, every one on the /me title wait, with the
// page stuck on "Loading your HR details..."; round 7 moved the same
// flake to the detail heading (AC4, both attempts) and the expenses
// amount (flaky). These waits are the load gates for their data, so
// they get 30s (inside the 90s test timeout). Waits below a gate that
// already fired need no extra wait — the data has loaded by then.
const SERVER_DATA_TIMEOUT_MS = 30_000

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

async function apiGetExpectError(
  request: APIRequestContext,
  path: string,
  token: string,
): Promise<{ status: number; code: string }> {
  const res = await request.get(`${API_URL}/api${path}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as {
    success: boolean
    code?: string
    error?: { code?: string }
  }
  if (res.ok() && body.success) {
    throw new Error(`GET ${path} unexpectedly succeeded`)
  }
  return { status: res.status(), code: body.code ?? body.error?.code ?? "" }
}

async function apiPostExpectError(
  request: APIRequestContext,
  path: string,
  data: unknown,
  token: string,
): Promise<{ status: number; code: string }> {
  const res = await request.post(`${API_URL}/api${path}`, {
    data,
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
  return { status: res.status(), code: body.code ?? body.error?.code ?? "" }
}

export interface Employee {
  id: string
  orgId: string
  code: string
  status: string
  firstNameEn: string
  lastNameEn: string
}

export interface LeaveType {
  id: string
  orgId: string
  code: string
  nameEn: string
  nameAr: string
  status: string
}

export interface ExpenseCategory {
  id: string
  orgId: string
  code: string
  nameEn: string
  nameAr: string
  status: string
}

export interface ExpenseClaim {
  id: string
  orgId: string
  employeeId: string
  currency: string
  totalAmountMinor: string
  status: string
}

export interface SelfServiceHome {
  linked: boolean
  employee: { id: string; code: string } | null
  // Contracts `MeHomeDto.sections` is a list of section KEYS only.
  sections: ("leave" | "attendance" | "expenses" | "profile")[]
}

export interface ProfileChangeRequest {
  id: string
  orgId: string
  employeeId: string
  field: string
  proposedValue: string
  status: string
  requestedBy: string
  requestedByName: string | null
  decidedBy: string | null
  decidedByName: string | null
}

export interface LeaveRequest {
  id: string
  orgId: string
  employeeId: string
  leaveTypeId: string
  startDate: string
  endDate: string
  status: string
}

export interface AttendanceRecord {
  id: string
  orgId: string
  employeeId: string
  workDate: string
  checkInAt: string
  checkOutAt: string | null
  status: string
}

async function createEmployee(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  userId?: string,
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
      ...(userId ? { userId } : {}),
    },
    account.accessToken,
  )
}

async function createLeaveType(
  request: APIRequestContext,
  account: Account,
  orgId: string,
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

async function createExpenseCategory(
  request: APIRequestContext,
  account: Account,
  orgId: string,
): Promise<ExpenseCategory> {
  const suffix = uniqueId().slice(0, 8).toUpperCase()
  return apiPost<ExpenseCategory>(
    request,
    EXPENSE_CATEGORIES_BASE(orgId),
    {
      code: `TRAVEL_${suffix}`,
      nameEn: `Travel ${suffix}`,
      nameAr: "سفر",
      descriptionEn: null,
      descriptionAr: null,
      expenseMappingKey: null,
      requiresReceipt: true,
      approvalThresholdMinor: null,
    },
    account.accessToken,
  )
}

async function activateExpenseCategory(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  expenseCategoryId: string,
): Promise<ExpenseCategory> {
  return apiPatch<ExpenseCategory>(
    request,
    `${EXPENSE_CATEGORIES_BASE(orgId)}/${expenseCategoryId}`,
    { status: "ACTIVE" },
    account.accessToken,
  )
}

async function createExpenseClaim(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  employeeId: string,
  categoryId: string,
): Promise<ExpenseClaim> {
  return apiPost<ExpenseClaim>(
    request,
    EXPENSE_CLAIMS_BASE(orgId),
    {
      employeeId,
      currency: "EGP",
      lines: [
        {
          categoryId,
          expenseDate: "2026-12-01",
          description: "Taxi",
          amountMinor: "12500",
        },
      ],
      note: null,
    },
    account.accessToken,
  )
}

async function getMeHome(
  request: APIRequestContext,
  account: Account,
  orgId: string,
): Promise<SelfServiceHome> {
  return apiGet<SelfServiceHome>(request, ME_BASE(orgId), account.accessToken)
}

async function listProfileChangeRequests(
  request: APIRequestContext,
  account: Account,
  orgId: string,
): Promise<{ items: ProfileChangeRequest[]; total: number }> {
  return apiGet<{ items: ProfileChangeRequest[]; total: number }>(
    request,
    `${ME_BASE(orgId)}/profile-change-requests`,
    account.accessToken,
  )
}

async function createProfileChangeRequest(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: { field: string; proposedValue: string },
): Promise<ProfileChangeRequest> {
  return apiPost<ProfileChangeRequest>(
    request,
    `${ME_BASE(orgId)}/profile-change-requests`,
    data,
    account.accessToken,
  )
}

async function listMyAttendance(
  request: APIRequestContext,
  account: Account,
  orgId: string,
): Promise<{
  employeeId: string
  records: { items: AttendanceRecord[]; total: number }
  openRecord: AttendanceRecord | null
}> {
  return apiGet<{
    employeeId: string
    records: { items: AttendanceRecord[]; total: number }
    openRecord: AttendanceRecord | null
  }>(request, `${ME_BASE(orgId)}/attendance`, account.accessToken)
}

/**
 * Invite a member with a role carrying exactly `permissions` (registry
 * resource keys + action names, the roles-API shape the leave/expenses
 * journeys use). Register BEFORE inviting: the invitation service's
 * sign-up auto-link has no caller in the sign-up / OTP-verify paths,
 * so an invitation created for an unregistered identifier never gets
 * `invitee_user_id` set and accept-by-id 404s. Inviting an already
 * registered, OTP-verified user resolves them at invite time and sets
 * the link. Returns the member's account.
 */
async function inviteMemberWithRole(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  roleName: string,
  permissions: { resource: string; action: string }[],
): Promise<Account> {
  const role = await apiPost<{ id: string }>(
    request,
    `/roles/organizations/${orgId}/roles`,
    { name: `${roleName} ${uniqueId().slice(0, 8)}`, permissions },
    account.accessToken,
  )
  const identifier = `e2e-${roleName.toLowerCase().replace(/[^a-z]+/g, "-")}-${uniqueId()}@example.com`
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

const MEMBER_PERMISSIONS: { resource: string; action: string }[] = [
  { resource: "hr_self", action: "read" },
  { resource: "hr_self", action: "request_change" },
  { resource: "hr_self", action: "decide" },
  { resource: "hr_leave_request", action: "create" },
  { resource: "hr_leave_request", action: "read" },
  { resource: "hr_leave_request", action: "list" },
  { resource: "hr_leave_type", action: "list" },
  { resource: "hr_leave_type", action: "read" },
  { resource: "hr_leave_ledger", action: "list" },
  { resource: "hr_attendance", action: "create" },
  { resource: "hr_attendance", action: "read" },
  { resource: "hr_attendance", action: "list" },
  { resource: "hr_attendance", action: "update" },
  { resource: "hr_expense_claim", action: "list" },
  { resource: "hr_expense_claim", action: "read" },
  { resource: "employee", action: "list" },
  { resource: "employee", action: "read" },
]

const VIEWER_PERMISSIONS: { resource: string; action: string }[] = [
  { resource: "hr_self", action: "read" },
  { resource: "hr_leave_request", action: "read" },
  { resource: "hr_leave_request", action: "list" },
  { resource: "hr_leave_type", action: "list" },
  { resource: "hr_leave_type", action: "read" },
  { resource: "hr_leave_ledger", action: "list" },
  { resource: "hr_attendance", action: "read" },
  { resource: "hr_attendance", action: "list" },
  { resource: "hr_expense_claim", action: "list" },
  { resource: "hr_expense_claim", action: "read" },
  { resource: "employee", action: "list" },
  { resource: "employee", action: "read" },
]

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
 * Disables one owning module for one e2e org through the same
 * test-support toggle the integration tests use (`setModuleOverride`
 * via `factories.ts`, then the same `recomputeEntitlements`), spawned
 * the same way `enableHrModulesForE2E` spawns the server's test-only
 * script (`apps/server/src/api/test-support/disable-hr-module.ts`) —
 * no new HTTP endpoint, no new e2e helper file, nothing in production
 * code. Kept in this spec until a second spec needs it (then it moves
 * into `support/hr-modules.ts`, mirroring `createLead` / `listLeads`).
 * Safety lives server-side: `loadTestEnv()` refuses unless
 * TEST_DATABASE_URL points at a local test database. Only modules with
 * a verified `disableHr*` factory are accepted.
 *
 * Round 6: the previous form spawned the toggle as inline `tsx -e`
 * code; that failed deterministically in CI (round-5 e2e 3/4, AC2) with
 * exit 1 and no usable stderr, while the file form is the exact shape
 * of the proven `enable-hr-modules.ts`. The catch below also joins
 * stdout + stderr + message (and logs them) instead of the old
 * `stdout || stderr || message`, which reported only "undefined"
 * when the spawn failed and hid the real cause.
 */
async function disableHrModuleForE2E(
  orgId: string,
  moduleKey: "hr_leave" | "hr_expenses",
): Promise<void> {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      orgId,
    )
  ) {
    throw new Error(`Refusing to disable HR modules for non-uuid org ${orgId}`)
  }
  try {
    const { stdout, stderr } = await execFileAsync(
      "pnpm",
      [
        "--filter",
        "@avuny/books-server",
        "exec",
        "tsx",
        "src/api/test-support/disable-hr-module.ts",
        moduleKey,
        orgId,
      ],
      { cwd: REPO_ROOT, timeout: 120_000 },
    )
    if (stdout.trim()) console.log(stdout.trim())
    if (stderr.trim()) console.log(stderr.trim())
  } catch (error) {
    const err = error as Error & { stdout?: string; stderr?: string }
    const detail = [err?.stdout, err?.stderr, err?.message]
      .map((part) => (part ?? "").trim())
      .filter(Boolean)
      .join("\n")
    if (detail) console.log(detail)
    throw new Error(
      `Failed to disable ${moduleKey} for org ${orgId}: ${detail || String(error)}`,
    )
  }
}

/**
 * Shared arrange: org + HR modules on, one ACTIVE leave type with 10
 * days of balance for `employee`, one ACTIVE expense category + one
 * claim for `employee`, and a linked self-service member. Returns the
 * member account, their employee row, the leave type and the claim.
 */
async function arrangeLinkedMember(
  request: APIRequestContext,
  account: Account,
  page: Page,
): Promise<{
  org: { id: string }
  member: Account
  memberPage: Page
  employee: Employee
  leaveType: LeaveType
  claim: ExpenseClaim
}> {
  const org = await createOrganization(request, account)
  await enableHrModulesForE2E(org.id)
  const member = await inviteMemberWithRole(
    request,
    account,
    org.id,
    "Self-service member",
    MEMBER_PERMISSIONS,
  )
  const employee = await createEmployee(request, account, org.id, member.id)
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
  const category = await createExpenseCategory(request, account, org.id)
  await activateExpenseCategory(request, account, org.id, category.id)
  const claim = await createExpenseClaim(
    request,
    account,
    org.id,
    employee.id,
    category.id,
  )
  const memberPage = await pageAs(page, member)
  return { org, member, memberPage, employee, leaveType, claim }
}

// Every journey below is a real test — no `test.fixme`. A fresh org
// resolves to the `free` plan (inventory + tax only), so no system plan
// includes `module.hr_core` or `module.hr_self_service`, and there is
// no HTTP endpoint that enables a module per-org. Per Bot-001's
// decision (#479 comment 7379895270), each arrange step below
// therefore enables the HR modules for its own org directly in the CI
// test database first (`enableHrModulesForE2E`, e2e support only): it
// inserts the organization_modules rows and runs the same entitlement
// recompute the integration tests use (`setModuleOverride` +
// `recomputeEntitlements`). No new endpoint, no plan change, nothing in
// production code; the helper refuses unless TEST_DATABASE_URL points
// at localhost or localtest.me. hr_attendance is enabled too because
// hr_leave depends on it; hr_expenses + accounting so expense postings
// have somewhere to go.

test.describe("hr self-service (real browser, real API, real database)", () => {
  test("AC1: id-guessing probes leak nothing", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const { org, member, memberPage, employee, leaveType } =
      await arrangeLinkedMember(request, account, page)
    // A second member with their own linked employee and their own
    // change request — the "other employee" whose ids get probed.
    const other = await inviteMemberWithRole(
      request,
      account,
      org.id,
      "Self-service member",
      MEMBER_PERMISSIONS,
    )
    const otherEmployee = await createEmployee(
      request,
      account,
      org.id,
      other.id,
    )
    const otherRequest = await createProfileChangeRequest(
      request,
      other,
      org.id,
      { field: "firstNameEn", proposedValue: "Ada" },
    )
    expect(otherRequest.employeeId).toBe(otherEmployee.id)

    // The probe actor must NOT hold `decide:hr-self`: the service lets a
    // decide holder read any in-org request (reconciled item 5 — the AC4
    // owner-approve journey), so probing as the decide-holding member
    // legitimately gets 200. A member without decide reads only their
    // own requests and gets 404 for another employee's id (R4; the
    // viewer test uses the same no-decide pattern).
    const prober = await inviteMemberWithRole(
      request,
      account,
      org.id,
      "Self-service member",
      MEMBER_PERMISSIONS.filter(
        (permission) => permission.action !== "decide",
      ),
    )
    await createEmployee(request, account, org.id, prober.id)

    // Another employee's change request by id: 404, never their data.
    const { status: getStatus, code: getCode } = await apiGetExpectError(
      request,
      `${ME_BASE(org.id)}/profile-change-requests/${otherRequest.id}`,
      prober.accessToken,
    )
    expect(getStatus).toBe(404)
    expect(getCode).toBe("HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND")

    // The other employee's request never appears in the caller's list.
    const mine = await listProfileChangeRequests(request, member, org.id)
    expect(
      mine.items.some((item) => item.id === otherRequest.id),
    ).toBe(false)

    // A foreign employeeId smuggled into a /me query is ignored or
    // refused — either way the response holds only the caller's own
    // rows, never the other employee's.
    const foreignQuery = await request.get(
      `${API_URL}/api${ME_BASE(org.id)}/leave?employeeId=${otherEmployee.id}`,
      { headers: { authorization: `Bearer ${member.accessToken}` } },
    )
    if (foreignQuery.ok()) {
      const foreignBody = (await foreignQuery.json()) as Envelope<{
        requests: { items: LeaveRequest[]; total: number }
      }>
      expect(foreignBody.success).toBe(true)
      expect(
        foreignBody.data.requests.items.every(
          (item) => item.employeeId === employee.id,
        ),
      ).toBe(true)
    } else {
      expect(foreignQuery.status()).toBeGreaterThanOrEqual(400)
      const foreignBody = (await foreignQuery.json()) as {
        success: boolean
      }
      expect(foreignBody.success).toBe(false)
    }

    // A foreign employeeId smuggled into a /me leave-request body is
    // ignored (the created request belongs to the caller) or refused
    // as invalid — either way nothing is created for the other
    // employee.
    const foreignLeaveRes = await request.post(
      `${API_URL}/api${ME_BASE(org.id)}/leave/requests`,
      {
        data: {
          employeeId: otherEmployee.id,
          leaveTypeId: leaveType.id,
          startDate: "2026-12-07",
          endDate: "2026-12-08",
          startHalfDay: false,
          endHalfDay: false,
          reason: "Probe",
        },
        headers: { authorization: `Bearer ${member.accessToken}` },
      },
    )
    if (foreignLeaveRes.ok()) {
      const foreignLeaveBody = (await foreignLeaveRes.json()) as Envelope<LeaveRequest>
      expect(foreignLeaveBody.data.employeeId).toBe(employee.id)
    } else {
      expect(foreignLeaveRes.status()).toBeGreaterThanOrEqual(400)
      const mineAfter = await apiGet<{
        requests: { items: LeaveRequest[]; total: number }
      }>(request, `${ME_BASE(org.id)}/leave`, member.accessToken)
      expect(
        mineAfter.requests.items.every(
          (item) => item.employeeId === employee.id,
        ),
      ).toBe(true)
    }

    // A foreign employeeId smuggled into a change-request body is
    // ignored the same way.
    const foreignChangeRes = await request.post(
      `${API_URL}/api${ME_BASE(org.id)}/profile-change-requests`,
      {
        data: {
          employeeId: otherEmployee.id,
          field: "firstNameEn",
          proposedValue: "Probe",
        },
        headers: { authorization: `Bearer ${member.accessToken}` },
      },
    )
    if (foreignChangeRes.ok()) {
      const foreignChangeBody =
        (await foreignChangeRes.json()) as Envelope<ProfileChangeRequest>
      expect(foreignChangeBody.data.employeeId).toBe(employee.id)
    } else {
      expect(foreignChangeRes.status()).toBeGreaterThanOrEqual(400)
      const mineAfter = await listProfileChangeRequests(
        request,
        member,
        org.id,
      )
      expect(
        mineAfter.items.every((item) => item.employeeId === employee.id),
      ).toBe(true)
    }

    // The UI shows only the caller's own name — never the other
    // employee's.
    await memberPage.goto(`/organization/${org.id}/hr/me`)
    await expect(
      memberPage.getByRole("heading", { name: t("page.title") }),
    ).toBeVisible({ timeout: SERVER_DATA_TIMEOUT_MS })
    await expect(
      memberPage.getByText(otherEmployee.firstNameEn),
    ).toHaveCount(0)
  })

  test("AC2: leave section vanishes when hr_leave is off", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const { org, memberPage } = await arrangeLinkedMember(
      request,
      account,
      page,
    )

    await memberPage.goto(`/organization/${org.id}/hr/me`)
    await expect(
      memberPage.getByRole("heading", { name: t("page.title") }),
    ).toBeVisible({ timeout: SERVER_DATA_TIMEOUT_MS })
    await expect(
      memberPage.getByRole("heading", { name: t("sections.leave.title") }),
    ).toBeVisible()
    await expect(
      memberPage.getByRole("heading", { name: t("sections.attendance.title") }),
    ).toBeVisible()

    await disableHrModuleForE2E(org.id, "hr_leave")

    await memberPage.reload()
    await expect(
      memberPage.getByRole("heading", { name: t("page.title") }),
    ).toBeVisible({ timeout: SERVER_DATA_TIMEOUT_MS })
    // The section is gone — and there is no error, no locked card, no
    // upgrade prompt inside /me (R2).
    await expect(
      memberPage.getByRole("heading", { name: t("sections.leave.title") }),
    ).toHaveCount(0)
    await expect(memberPage.getByRole("alert")).toHaveCount(0)
    // The other sections are untouched.
    await expect(
      memberPage.getByRole("heading", { name: t("sections.attendance.title") }),
    ).toBeVisible()
    await expect(
      memberPage.getByRole("heading", { name: t("sections.expenses.title") }),
    ).toBeVisible()
  })

  test("AC3: unlinked member gets an empty state, never another employee's data", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    // A member with the self-service role but NO linked employee row.
    const unlinked = await inviteMemberWithRole(
      request,
      account,
      org.id,
      "Self-service member",
      MEMBER_PERMISSIONS,
    )

    const home = await getMeHome(request, unlinked, org.id)
    expect(home.linked).toBe(false)
    expect(home.employee).toBeNull()
    expect(home.sections).toEqual([])

    const unlinkedPage = await pageAs(page, unlinked)
    await unlinkedPage.goto(`/organization/${org.id}/hr/me`)
    await expect(
      unlinkedPage.getByRole("heading", { name: t("page.title") }),
    ).toBeVisible({ timeout: SERVER_DATA_TIMEOUT_MS })
    await expect(
      unlinkedPage.getByText(t("page.unlinkedTitle")),
    ).toBeVisible()
    await expect(
      unlinkedPage.getByRole("heading", { name: t("sections.leave.title") }),
    ).toHaveCount(0)

    // Writes without a link are refused, not silently scoped to someone
    // else's employee (D-SS-4).
    const { status: changeStatus, code: changeCode } =
      await apiPostExpectError(
        request,
        `${ME_BASE(org.id)}/profile-change-requests`,
        { field: "firstNameEn", proposedValue: "Ada" },
        unlinked.accessToken,
      )
    expect(changeStatus).toBe(404)
    expect(changeCode).toBe("HR_SELF_EMPLOYEE_NOT_LINKED")
    const { status: clockStatus, code: clockCode } =
      await apiPostExpectError(
        request,
        `${ME_BASE(org.id)}/attendance/clock-in`,
        {
          workDate: "2026-01-01",
          checkInAt: "2026-01-01T08:00:00.000Z",
        },
        unlinked.accessToken,
      )
    expect(clockStatus).toBe(404)
    expect(clockCode).toBe("HR_SELF_EMPLOYEE_NOT_LINKED")
    await unlinkedPage.close()
  })

  test("AC4: profile-change request create in the UI → HR approve; self-decision refused", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const { org, member, memberPage, employee } =
      await arrangeLinkedMember(request, account, page)

    // The owner (HR approver) is linked to an employee too, so the
    // decided-by name resolves (#835, defect 1) instead of reading
    // as an unlinked member.
    const ownerEmployee = await createEmployee(
      request,
      account,
      org.id,
      account.id,
    )

    // The member creates the request in the UI.
    await memberPage.goto(`/organization/${org.id}/hr/me`)
    await expect(
      memberPage.getByRole("heading", { name: t("page.title") }),
    ).toBeVisible({ timeout: SERVER_DATA_TIMEOUT_MS })
    await memberPage
      .getByRole("button", { name: t("changeRequests.actions.create") })
      .click()
    const dialog = memberPage.getByRole("dialog")
    await expect(dialog).toBeVisible()
    await snap(memberPage, testInfo, "self-service-change-request-form-en-light-desktop")
    await dialog
      .getByLabel(t("changeRequests.form.proposedValue.label"))
      .fill("Ada")
    await dialog
      .getByRole("button", { name: t("changeRequests.form.submitLabel") })
      .click()
    await expect(dialog).toBeHidden()

    const created = (await listProfileChangeRequests(request, member, org.id))
      .items[0]
    expect(created).toBeDefined()
    expect(created.employeeId).toBe(employee.id)
    expect(created.status).toBe("PENDING")
    await expect(
      memberPage.getByText(t("changeRequests.statuses.PENDING")).first(),
    ).toBeVisible()

    // The owner decides it from the detail page in the UI.
    await page.goto(
      `/organization/${org.id}/hr/me/profile-change-requests/${created.id}`,
    )
    await expect(
      page.getByRole("heading", {
        name: t("changeRequests.detail.title"),
      }),
    ).toBeVisible({ timeout: SERVER_DATA_TIMEOUT_MS })
    await page
      .getByRole("button", { name: t("changeRequests.decide.approveLabel") })
      .click()
    await expect(
      page.getByText(t("changeRequests.statuses.APPROVED")),
    ).toBeVisible()
    await snap(page, testInfo, "self-service-change-request-approved-en-light-desktop")
    await expect
      .poll(async () =>
        (await listProfileChangeRequests(request, member, org.id)).items.find(
          (item) => item.id === created.id,
        ),
      )
      .toMatchObject({
        status: "APPROVED",
        // Display names resolve from the member link (#835, defect 1).
        requestedByName: `${employee.firstNameEn} ${employee.lastNameEn}`,
        decidedByName: `${ownerEmployee.firstNameEn} ${ownerEmployee.lastNameEn}`,
      })

    // Self-decision: the member (who holds `decide:hr-self` so the
    // refusal is the H12 service rule, not a missing grant) creates a
    // second request and tries to approve it themselves.
    const mine = await createProfileChangeRequest(request, member, org.id, {
      field: "firstNameEn",
      proposedValue: "Ada",
    })
    await memberPage.goto(
      `/organization/${org.id}/hr/me/profile-change-requests/${mine.id}`,
    )
    await expect(
      memberPage.getByRole("heading", {
        name: t("changeRequests.detail.title"),
      }),
    ).toBeVisible({ timeout: SERVER_DATA_TIMEOUT_MS })
    await memberPage
      .getByRole("button", { name: t("changeRequests.decide.approveLabel") })
      .click()
    // The refusal is shown in the detail view's `role="alert"`.
    await expect(memberPage.getByRole("alert")).toBeVisible()
    await expect
      .poll(async () =>
        (await listProfileChangeRequests(request, member, org.id)).items.find(
          (item) => item.id === mine.id,
        ),
      )
      .toMatchObject({ status: "PENDING" })
    await memberPage.close()
  })

  test("leave-request create in /me lands on the linked employee", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const { org, member, memberPage, employee, leaveType } =
      await arrangeLinkedMember(request, account, page)

    await memberPage.goto(`/organization/${org.id}/hr/me`)
    await expect(
      memberPage.getByRole("heading", { name: t("page.title") }),
    ).toBeVisible({ timeout: SERVER_DATA_TIMEOUT_MS })
    await memberPage
      .getByRole("button", { name: t("leaveForm.title") })
      .click()
    const dialog = memberPage.getByRole("dialog")
    await dialog.getByLabel(t("leaveForm.fields.leaveType.label")).click()
    // The combobox popup renders in a Base UI portal on document.body,
    // outside the dialog element, so a dialog-scoped option locator
    // never matches; scope the option to the page instead (leave
    // journey precedent).
    await memberPage
      .getByRole("option", { name: leaveType.nameEn })
      .first()
      .click()
    await dialog.getByLabel(t("leaveForm.fields.startDate.label")).fill("2026-12-07")
    await dialog.getByLabel(t("leaveForm.fields.endDate.label")).fill("2026-12-08")
    await dialog.getByLabel(t("leaveForm.fields.reason.label")).fill("Family trip")
    // Filling the last field focuses it and can scroll the dialog;
    // frame the capture from the top so the title and both buttons
    // are in frame (#835, defect 4).
    await dialog.evaluate((el) => {
      el.scrollTop = 0
    })
    await snap(memberPage, testInfo, "self-service-leave-request-form-en-light-desktop")
    await dialog
      .getByRole("button", { name: t("leaveForm.submitLabel") })
      .click()
    await expect(dialog).toBeHidden()
    // The new request shows in the member's leave list.
    await expect(memberPage.getByText(leaveType.nameEn).first()).toBeVisible()

    // And through the API it belongs to the linked employee — never to
    // an id from the form (the form sends no employeeId at all, R1).
    const mine = await apiGet<{
      requests: { items: LeaveRequest[]; total: number }
    }>(request, `${ME_BASE(org.id)}/leave`, member.accessToken)
    expect(mine.requests.total).toBe(1)
    expect(mine.requests.items[0].employeeId).toBe(employee.id)
    expect(mine.requests.items[0].leaveTypeId).toBe(leaveType.id)
    await memberPage.close()
  })

  test("clock in/out in /me opens then closes today's record", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const { org, member, memberPage, employee } =
      await arrangeLinkedMember(request, account, page)

    await memberPage.goto(`/organization/${org.id}/hr/me`)
    await expect(
      memberPage.getByRole("heading", { name: t("page.title") }),
    ).toBeVisible({ timeout: SERVER_DATA_TIMEOUT_MS })
    await expect(
      memberPage.getByText(t("attendance.noOpenRecord")),
    ).toBeVisible()
    await memberPage
      .getByRole("button", { name: t("attendance.actions.clockIn") })
      .click()
    await expect(
      memberPage.getByText(t("attendance.openRecord")),
    ).toBeVisible()
    await snap(memberPage, testInfo, "self-service-clocked-in-en-light-desktop")

    const open = await listMyAttendance(request, member, org.id)
    expect(open.records.total).toBe(1)
    expect(open.records.items[0].employeeId).toBe(employee.id)
    expect(open.records.items[0].status).toBe("OPEN")
    expect(open.openRecord?.id).toBe(open.records.items[0].id)

    await memberPage
      .getByRole("button", { name: t("attendance.actions.clockOut") })
      .click()
    await expect(
      memberPage.getByText(t("attendance.noOpenRecord")),
    ).toBeVisible()
    await expect
      .poll(async () =>
        (await listMyAttendance(request, member, org.id)).records
          .items[0],
      )
      .toMatchObject({ status: "CLOSED" })
    await memberPage.close()
  })

  test("expenses section shows the linked employee's claim and balance", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const { org, memberPage, claim } = await arrangeLinkedMember(
      request,
      account,
      page,
    )

    await memberPage.goto(`/organization/${org.id}/hr/me`)
    await expect(
      memberPage.getByRole("heading", { name: t("page.title") }),
    ).toBeVisible({ timeout: SERVER_DATA_TIMEOUT_MS })
    await expect(
      memberPage.getByRole("heading", { name: t("sections.expenses.title") }),
    ).toBeVisible()
    // The seeded claim total (125.00 EGP) renders in the section; the
    // balance rows render beside it. No create button exists in /me
    // (claim creation stays in the expenses UI, D-SS-5).
    await expect(memberPage.getByText("125.00 EGP")).toBeVisible({ timeout: SERVER_DATA_TIMEOUT_MS })
    await expect(
      memberPage.getByText(t("expenses.balance.openClaims")),
    ).toBeVisible()
    expect(claim.status).toBe("DRAFT")
    await memberPage.close()
  })

  test("a viewer sees the lists but no create, clock-in or decide buttons", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const viewer = await inviteMemberWithRole(
      request,
      account,
      org.id,
      "Self-service viewer",
      VIEWER_PERMISSIONS,
    )
    await createEmployee(request, account, org.id, viewer.id)

    const viewerPage = await pageAs(page, viewer)
    await viewerPage.goto(`/organization/${org.id}/hr/me`)
    await expect(
      viewerPage.getByRole("heading", { name: t("page.title") }),
    ).toBeVisible({ timeout: SERVER_DATA_TIMEOUT_MS })
    await expect(
      viewerPage.getByRole("heading", { name: t("sections.leave.title") }),
    ).toBeVisible()
    await expect(
      viewerPage.getByRole("button", {
        name: t("changeRequests.actions.create"),
      }),
    ).toHaveCount(0)
    await expect(
      viewerPage.getByRole("button", { name: t("leaveForm.title") }),
    ).toHaveCount(0)
    await expect(
      viewerPage.getByRole("button", {
        name: t("attendance.actions.clockIn"),
      }),
    ).toHaveCount(0)
    await expect(
      viewerPage.getByRole("button", {
        name: t("attendance.actions.clockOut"),
      }),
    ).toHaveCount(0)
    await snap(viewerPage, testInfo, "self-service-home-viewer-en-light-desktop")
    await viewerPage.close()

    // Decide buttons are gated on the decide grant, not on being HR in
    // general: a member who can request changes but holds no decide
    // grant sees their own request's detail page with no decide
    // buttons at all.
    const noDecideMember = await inviteMemberWithRole(
      request,
      account,
      org.id,
      "Self-service member",
      MEMBER_PERMISSIONS.filter(
        (permission) => permission.action !== "decide",
      ),
    )
    await createEmployee(request, account, org.id, noDecideMember.id)
    const ownRequest = await createProfileChangeRequest(
      request,
      noDecideMember,
      org.id,
      { field: "firstNameEn", proposedValue: "Ada" },
    )
    const noDecidePage = await pageAs(page, noDecideMember)
    await noDecidePage.goto(
      `/organization/${org.id}/hr/me/profile-change-requests/${ownRequest.id}`,
    )
    await expect(
      noDecidePage.getByRole("heading", {
        name: t("changeRequests.detail.title"),
      }),
    ).toBeVisible({ timeout: SERVER_DATA_TIMEOUT_MS })
    await expect(
      noDecidePage.getByRole("button", {
        name: t("changeRequests.decide.approveLabel"),
      }),
    ).toHaveCount(0)
    await expect(
      noDecidePage.getByRole("button", {
        name: t("changeRequests.decide.rejectLabel"),
      }),
    ).toHaveCount(0)
    await noDecidePage.close()
  })

  test("layout: narrow, Arabic RTL and dark have no axe violations", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    // Four variants x (home + dialog axe + screenshots) does not fit
    // the 30s default test timeout; dashboard-matrix.e2e.ts uses the
    // same 150s budget, as does the leave layout test.
    test.setTimeout(150_000)
    const { org, member } = await arrangeLinkedMember(request, account, page)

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
        [member.accessToken, variant.locale, variant.theme],
      )
      await variantPage.goto(`/organization/${org.id}/hr/me`)
      await expect(
        variantPage.getByRole("heading", {
          name:
            variant.locale === "ar" ? tAr("page.title") : t("page.title"),
        }),
      ).toBeVisible({ timeout: SERVER_DATA_TIMEOUT_MS })
      if (variant.locale === "ar") {
        await expect
          .poll(async () =>
            variantPage.evaluate(() => document.documentElement.dir),
          )
          .toBe("rtl")
      }
      // Sections load after the home query: wait for every section to
      // settle so the capture shows loaded cards, not the loading
      // label (#835, defect 3). (The attendance section keeps its own
      // aria-live status line after loading, so this keys on the
      // loading text itself.)
      await expect(
        variantPage.getByText(
          variant.locale === "ar"
            ? tAr("common.loading")
            : t("common.loading"),
        ),
      ).toHaveCount(0, { timeout: SERVER_DATA_TIMEOUT_MS })
      await snap(
        variantPage,
        testInfo,
        `self-service-home-${variant.name}`,
      )

      // The /me home has no axe violations; screenshots are attached
      // by the Playwright reporter (NOTES.md screenshot plan).
      const homeAxe = await new AxeBuilder({ page: variantPage })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze()
      expect(
        homeAxe.violations.map((v) => ({ id: v.id, first: v.nodes[0]?.target })),
      ).toEqual([])

      // The change-request dialog open has none either.
      await variantPage
        .getByRole("button", {
          name:
            variant.locale === "ar"
              ? tAr("changeRequests.actions.create")
              : t("changeRequests.actions.create"),
        })
        .click()
      const dialog = variantPage.getByRole("dialog")
      await expect(dialog).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `self-service-change-request-dialog-${variant.name}`,
      )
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

// #1176: a failed submit on the /me leave-request form shows the
// validation messages in the variant's language (expected strings come
// from the self-service locale files, so Arabic variants assert the
// Arabic strings themselves after a real validation failure). Variants
// mirror the layout variants above.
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
  const localeCopy = copyLocale("self-service", v.locale)

  test.describe(`hr self-service validation, ${v.name}`, () => {
    test("leave request ending before it starts shows the localized validation messages", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const { org, member } = await arrangeLinkedMember(request, account, page)

      const variantPage = await page.context().newPage()
      await variantPage.setViewportSize(v.viewport)
      await variantPage.addInitScript(
        ([token, locale, theme]) => {
          localStorage.setItem("accessToken", token)
          localStorage.setItem("i18nextLng", locale)
          localStorage.setItem("theme", theme)
        },
        [member.accessToken, v.locale, v.theme]
      )
      await variantPage.goto(`/organization/${org.id}/hr/me`)
      await expect(
        variantPage.getByRole("heading", { name: localeCopy("page.title") })
      ).toBeVisible(VALIDATION_BOOT)
      await variantPage
        .getByRole("button", { name: localeCopy("leaveForm.title") })
        .click()

      const dialog = variantPage.getByRole("dialog")
      await expect(dialog).toBeVisible(VALIDATION_BOOT)
      // End before start, and the reason stays blank, so a failed submit
      // must surface both localized messages.
      await dialog
        .getByLabel(localeCopy("leaveForm.fields.startDate.label"))
        .fill("2026-12-08")
      await dialog
        .getByLabel(localeCopy("leaveForm.fields.endDate.label"))
        .fill("2026-12-07")
      await dialog
        .getByRole("button", { name: localeCopy("leaveForm.submitLabel") })
        .click()

      await expect(
        dialog.getByText(localeCopy("validation.endDateBeforeStartDate"))
      ).toBeVisible(VALIDATION_BOOT)
      await expect(
        dialog.getByText(localeCopy("validation.reasonRequired")).first()
      ).toBeVisible(VALIDATION_BOOT)
      await snap(variantPage, testInfo, `hr-self-service-validation-${v.name}`)
      await variantPage.close()
    })
  })
}

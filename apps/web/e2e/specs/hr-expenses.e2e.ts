import { writeFileSync } from "node:fs"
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

const t = copy("expenses")
const tAr = copyLocale("expenses", "ar")

// Expenses API helpers, kept in this spec until they are needed by a
// second spec (then move them into `support/api.ts`, mirroring
// `createLead` / `listLeads`). Paths are the server's final routes
// (verified against the expenses hono routes + the leave mount
// precedent in `apps/server/src/api/routes.ts`): the server mounts the
// expenses router at `/expenses`, and the route files carry the full
// `/organizations/{orgId}/hr/...` paths, so live URLs are
// `/api/expenses/organizations/{orgId}/hr/expenses` (etc.).
//
// Two accounts are needed because the server refuses self-approval
// (D-EXP-2 / `HR_EXPENSE_CLAIM_SELF_APPROVAL`): whoever creates a
// document (`requestedBy` is the caller) can never decide it. The owner
// arranges the org and approves; a second member with an "Expense
// requester" role (created below via the roles API) creates and submits
// the documents. The requester role grants are the exact permissions
// the member's UI and API calls need: create/read/list/update on
// hr-expense-claim, hr-advance and hr-loan (submit is `update`),
// list/read on hr-expense-category (the claim-line and settle
// comboboxes), list/read on employee (name resolution). Wildcard
// `resourceId: "*"` gives the member the "all" scope, so the arranged
// employee is visible to them.
const EXPENSES_MOUNT = "/expenses"
const EMPLOYEE_MOUNT = "/employee"

const EXPENSE_CLAIMS_BASE = (orgId: string) =>
  `${EXPENSES_MOUNT}/organizations/${orgId}/hr/expenses`
const EXPENSE_ADVANCES_BASE = (orgId: string) =>
  `${EXPENSES_MOUNT}/organizations/${orgId}/hr/advances`
const EXPENSE_LOANS_BASE = (orgId: string) =>
  `${EXPENSES_MOUNT}/organizations/${orgId}/hr/loans`
const EXPENSE_CATEGORIES_BASE = (orgId: string) =>
  `${EXPENSES_MOUNT}/organizations/${orgId}/hr/expense-categories`
const EXPENSE_BALANCES_BASE = (orgId: string) =>
  `${EXPENSES_MOUNT}/organizations/${orgId}/hr/expense-balances`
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

export interface Employee {
  id: string
  orgId: string
  code: string
  status: string
  firstNameEn: string
  lastNameEn: string
}

export interface ExpenseCategory {
  id: string
  orgId: string
  code: string
  nameEn: string
  nameAr: string
  requiresReceipt: boolean
  approvalThresholdMinor: string | null
  status: string
}

export interface ExpenseClaimLine {
  id: string
  categoryId: string
  expenseDate: string
  description: string
  amountMinor: string
}

export interface ExpenseClaim {
  id: string
  orgId: string
  employeeId: string
  currency: string
  totalAmountMinor: string
  status: string
  lines: ExpenseClaimLine[]
  note: string | null
  reimbursementMethod: string | null
  decidedBy: string | null
}

export interface ExpenseAdvance {
  id: string
  orgId: string
  employeeId: string
  amountMinor: string
  settledAmountMinor: string
  balanceMinor: string
  currency: string
  purpose: string
  status: string
}

export interface ExpenseLoanInstallment {
  id: string
  sequence: number
  dueDate: string
  amountMinor: string
  status: string
  paidAt: string | null
}

export interface ExpenseLoan {
  id: string
  orgId: string
  employeeId: string
  principalMinor: string
  outstandingMinor: string
  currency: string
  purpose: string
  installmentCount: number
  status: string
  installments: ExpenseLoanInstallment[]
  firstDueDate: string
}

export interface ExpenseEmployeeBalance {
  employeeId: string
  currency: string
  openClaimsMinor: string
  unreimbursedApprovedMinor: string
  openAdvancesMinor: string
  openLoansMinor: string
  asOfDate: string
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

/**
 * Categories are created DRAFT; only ACTIVE categories are usable in
 * claim lines and settle, so a category must be activated first.
 */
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
  data: {
    employeeId: string
    currency: string
    lines: {
      categoryId: string
      expenseDate: string
      description: string
      amountMinor: string
    }[]
    note?: string | null
  },
): Promise<ExpenseClaim> {
  return apiPost<ExpenseClaim>(
    request,
    EXPENSE_CLAIMS_BASE(orgId),
    data,
    account.accessToken,
  )
}

async function submitExpenseClaim(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  expenseClaimId: string,
): Promise<ExpenseClaim> {
  return apiPostNoBody<ExpenseClaim>(
    request,
    `${EXPENSE_CLAIMS_BASE(orgId)}/${expenseClaimId}/submit`,
    account.accessToken,
  )
}



async function getExpenseClaim(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  expenseClaimId: string,
): Promise<ExpenseClaim> {
  return apiGet<ExpenseClaim>(
    request,
    `${EXPENSE_CLAIMS_BASE(orgId)}/${expenseClaimId}`,
    account.accessToken,
  )
}

async function listExpenseClaims(
  request: APIRequestContext,
  account: Account,
  orgId: string,
): Promise<{ items: ExpenseClaim[]; total: number }> {
  return apiGet<{ items: ExpenseClaim[]; total: number }>(
    request,
    EXPENSE_CLAIMS_BASE(orgId),
    account.accessToken,
  )
}

async function submitExpenseAdvance(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  expenseAdvanceId: string,
): Promise<ExpenseAdvance> {
  return apiPostNoBody<ExpenseAdvance>(
    request,
    `${EXPENSE_ADVANCES_BASE(orgId)}/${expenseAdvanceId}/submit`,
    account.accessToken,
  )
}





async function getExpenseAdvance(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  expenseAdvanceId: string,
): Promise<ExpenseAdvance> {
  return apiGet<ExpenseAdvance>(
    request,
    `${EXPENSE_ADVANCES_BASE(orgId)}/${expenseAdvanceId}`,
    account.accessToken,
  )
}

async function submitExpenseLoan(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  expenseLoanId: string,
): Promise<ExpenseLoan> {
  return apiPostNoBody<ExpenseLoan>(
    request,
    `${EXPENSE_LOANS_BASE(orgId)}/${expenseLoanId}/submit`,
    account.accessToken,
  )
}



async function getExpenseLoan(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  expenseLoanId: string,
): Promise<ExpenseLoan> {
  return apiGet<ExpenseLoan>(
    request,
    `${EXPENSE_LOANS_BASE(orgId)}/${expenseLoanId}`,
    account.accessToken,
  )
}

async function getExpenseEmployeeBalance(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  employeeId: string,
): Promise<ExpenseEmployeeBalance> {
  return apiGet<ExpenseEmployeeBalance>(
    request,
    `${EXPENSE_BALANCES_BASE(orgId)}?employeeId=${employeeId}`,
    account.accessToken,
  )
}

/**
 * The second account for a journey: a member with an "Expense
 * requester" role, so the owner can decide documents they did not
 * create (D-EXP-2). Returns the member's account.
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
      name: `Expense requester ${uniqueId().slice(0, 8)}`,
      // Resources are the underscored registry names (leave
      // precedent: hr_leave_request) — the roles API rejects the
      // kebab-case permission keys (422, resource pattern).
      permissions: [
        { resource: "hr_expense_claim", action: "create" },
        { resource: "hr_expense_claim", action: "read" },
        { resource: "hr_expense_claim", action: "list" },
        { resource: "hr_expense_claim", action: "update" },
        { resource: "hr_advance", action: "create" },
        { resource: "hr_advance", action: "read" },
        { resource: "hr_advance", action: "list" },
        { resource: "hr_advance", action: "update" },
        { resource: "hr_loan", action: "create" },
        { resource: "hr_loan", action: "read" },
        { resource: "hr_loan", action: "list" },
        { resource: "hr_loan", action: "update" },
        { resource: "hr_expense_category", action: "list" },
        { resource: "hr_expense_category", action: "read" },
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
  const identifier = `e2e-exp-requester-${uniqueId()}@example.com`
  // Register BEFORE inviting: the invitation service's sign-up auto-link
  // (`linkPendingInvitations`) has no caller in the sign-up /
  // OTP-verify paths, so an invitation created for an unregistered
  // identifier never gets `invitee_user_id` set and accept-by-id 404s.
  // Inviting an already registered, OTP-verified user resolves them at
  // invite time (`findVerifiedByContact`) and sets the link, so the
  // accept finds the row. The missing auto-link is flagged to Bot-001
  // in #479; inviting an existing user is a real journey too.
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
// resolves to the `free` plan, so no system plan includes
// `module.hr_expenses`, and there is no HTTP endpoint that enables a
// module per-org. Per Bot-001's decision (#479 comment 7379895270),
// each arrange step below therefore enables the HR modules for its own
// org directly in the CI test database first (`enableHrModulesForE2E`,
// e2e support only): it inserts the organization_modules rows and runs
// the same entitlement recompute the integration tests use
// (`setModuleOverride` + `recomputeEntitlements`). No new endpoint, no
// plan change, nothing in production code; the helper refuses unless
// TEST_DATABASE_URL points at localhost or localtest.me. The server
// script already enables hr_core, hr_attendance, hr_leave, hr_expenses
// and accounting and verifies all five.

test.describe("hr expenses (real browser, real API, real database)", () => {
  test("claim journey: create in the UI with receipt → submit → approve → reimburse", async ({
    signedInPage: page,
    browser,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const employee = await createEmployee(request, account, org.id)
    const category = await createExpenseCategory(request, account, org.id)
    await activateExpenseCategory(request, account, org.id, category.id)
    const requester = await inviteRequester(request, account, org.id)

    // Claims list: empty state first (owner's page).
    await page.goto(`/organization/${org.id}/hr/expenses`)
    await expect(
      page.getByRole("heading", { name: t("list.title") }),
    ).toBeVisible()
    await expect(page.getByText(t("empty.title")).first()).toBeVisible()
    await snap(page, testInfo, "expenses-list-empty-en-light-desktop")

    // The requester creates the claim in the UI. Line fields stay
    // disabled until a category is picked (LineItems), so the category
    // goes first; the total is live from the typed amounts.
    const memberPage = await pageAs(page, requester)
    await memberPage.goto(`/organization/${org.id}/hr/expenses`)
    await memberPage
      .getByRole("button", { name: t("create.button") })
      .click()
    const dialog = memberPage.getByRole("dialog")
    // Employee is a picker (#1478), not a raw UUID input: open it and
    // choose the employee by name (option portaled to document.body).
    await dialog.getByLabel(t("form.employeeId")).click()
    await memberPage
      .getByRole("option", {
        name: `${employee.firstNameEn} ${employee.lastNameEn}`,
      })
      .first()
      .click()
    await dialog.getByLabel(t("form.category")).click()
    // The combobox popup renders in a Base UI portal on document.body,
    // outside the dialog element, so a dialog-scoped option locator
    // never matches; scope the option to the page instead.
    await memberPage
      .getByRole("option", { name: category.nameEn })
      .first()
      .click()
    // The form renders a second (disabled) line row, so the line
    // labels match twice — the first row is the editable one.
    await dialog.getByLabel(t("form.expenseDate")).first().fill("2026-12-01")
    await dialog.getByLabel(t("form.description")).first().fill("Taxi to the airport")
    await dialog.getByLabel(t("form.amount")).first().fill("125.50")
    await expect(dialog.getByText(/125\.50/)).toBeVisible()
    await snap(memberPage, testInfo, "expense-claim-form-en-light-desktop")
    await dialog
      .getByRole("button", { name: t("create.submit") })
      .click()
    // The dialog only closes when the create mutation succeeds, so wait
    // for it before reading the list through the API.
    await expect(dialog).toBeHidden({ timeout: 15000 })
    await expect(memberPage.getByText("125.50 USD").first()).toBeVisible()
    await memberPage.close()

    const created = (await listExpenseClaims(request, account, org.id))
      .items[0]
    expect(created.totalAmountMinor).toBe("12550")
    expect(created.status).toBe("DRAFT")
    // The requester submits (the owner cannot: they did not create it,
    // and the requester is the one holding the DRAFT).
    await submitExpenseClaim(request, requester, org.id, created.id)

    // Detail: the owner attaches a receipt, then approves and
    // reimburses from the UI.
    await page.goto(`/organization/${org.id}/hr/expenses/${created.id}`)
    await expect(
      page.getByRole("heading", { name: t("details.overviewTitle") }),
    ).toBeVisible()
    const approverField = page
      .getByText(t("details.decidedBy"), { exact: true })
      .locator("..")
      .locator("dd")
    await expect(approverField).toHaveText("\u2014")

    // Receipts tab: the attachments panel stores the bytes (HR never
    // stores file bytes); text/plain is an allowed type.
    await page.getByRole("tab", { name: t("details.tabs.receipts") }).click()
    const receiptPath = testInfo.outputPath("receipt.txt")
    writeFileSync(receiptPath, "Taxi receipt 2026-12-01: $125.50\n")
    await page.locator('input[type="file"]').setInputFiles(receiptPath)
    // The upload must persist server-side first: poll the attachments
    // list until the receipt is there, so a missing name in the UI
    // points at the panel, not the upload.
    await expect
      .poll(
        async () =>
          apiGet<{ items: { fileName: string }[] }>(
            request,
            `/attachment/organizations/${org.id}/attachments?targetType=hr_expense_claim&targetId=${created.id}`,
            account.accessToken,
          ),
        { timeout: 15000 },
      )
      .toMatchObject({ items: [{ fileName: "receipt.txt" }] })
    await expect(page.getByText("receipt.txt")).toBeVisible()
    await snap(page, testInfo, "expense-claim-receipts-en-light-desktop")

    await page.getByRole("tab", { name: t("details.tabs.overview") }).click()
    await page.getByRole("button", { name: t("actions.approve") }).click()
    const decideDialog = page.getByRole("dialog", {
      name: t("decide.approveTitle"),
    })
    await expect(decideDialog).toBeVisible()
    await decideDialog
      .getByRole("button", { name: t("decide.approveSubmit") })
      .click()
    await expect(
      page.getByText(t("labels.claimStatuses.APPROVED")).first(),
    ).toBeVisible()
    const approved = await getExpenseClaim(request, account, org.id, created.id)
    expect(approved.decidedBy).toBeTruthy()
    await expect(approverField).toHaveText(t("details.approverNameNotShown"))
    await snap(page, testInfo, "expense-claim-approved-en-light-desktop")

    const arabicPage = await browser.newPage({ viewport: { width: 390, height: 844 } })
    try {
      await arabicPage.addInitScript((token) => {
        localStorage.setItem("accessToken", token)
        localStorage.setItem("i18nextLng", "ar")
        localStorage.setItem("theme", "dark")
      }, account.accessToken)
      await arabicPage.goto(new URL(`/organization/${org.id}/hr/expenses/${created.id}`, page.url()).href)
      await expect(
        arabicPage.getByText(tAr("details.decidedBy"), { exact: true }).locator("..").locator("dd"),
      ).toHaveText(tAr("details.approverNameNotShown"))
      await snap(arabicPage, testInfo, "expense-claim-approved-ar-dark-mobile")
    } finally {
      await arabicPage.close()
    }

    await page.getByRole("button", { name: t("actions.reimburse") }).click()
    const reimburseDialog = page.getByRole("dialog", {
      name: t("reimburse.title"),
    })
    await expect(reimburseDialog).toBeVisible()
    await reimburseDialog
      .getByRole("button", { name: t("reimburse.submit") })
      .click()
    await expect(
      page.getByText(t("labels.claimStatuses.REIMBURSED")).first(),
    ).toBeVisible()

    // Side effects verified through the API, not the UI: the balance
    // shows nothing open for the employee anymore.
    await expect
      .poll(async () =>
        getExpenseEmployeeBalance(request, account, org.id, employee.id),
      )
      .toMatchObject({
        openClaimsMinor: "0",
        unreimbursedApprovedMinor: "0",
      })

    // #1607: the list names the approver instead of printing the raw
    // `decidedBy` user id. The name comes from the member directory the
    // owner may read, so the expected text is that member's username.
    const members = await apiGet<{
      items: { userId: string; username: string }[]
    }>(
      request,
      `/organization-users/organizations/${org.id}/members?page=1&pageSize=100`,
      account.accessToken,
    )
    const approverMember = members.items.find(
      (member) => member.userId === approved.decidedBy,
    )
    expect(approverMember?.username).toBeTruthy()
    await page.goto(`/organization/${org.id}/hr/expenses`)
    const decidedRow = page.getByRole("row", {
      name: new RegExp(employee.firstNameEn),
    })
    await expect(
      decidedRow.getByText(approverMember!.username, { exact: true }),
    ).toBeVisible()
    await expect(decidedRow.getByText(approved.decidedBy!)).toHaveCount(0)
    await snap(page, testInfo, "expense-claim-list-approver-en-light-desktop")
  })

  test("self-approval is refused", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const employee = await createEmployee(request, account, org.id)
    const category = await createExpenseCategory(request, account, org.id)
    await activateExpenseCategory(request, account, org.id, category.id)

    // The owner creates and submits the claim, so the owner is its
    // requester (`requestedBy` is the caller).
    const mine = await createExpenseClaim(request, account, org.id, {
      employeeId: employee.id,
      currency: "USD",
      lines: [
        {
          categoryId: category.id,
          expenseDate: "2026-12-01",
          description: "Taxi to the airport",
          amountMinor: "12550",
        },
      ],
      note: "Mine",
    })
    await submitExpenseClaim(request, account, org.id, mine.id)

    // Approving it in the UI is refused by the server (D-EXP-2).
    await page.goto(`/organization/${org.id}/hr/expenses/${mine.id}`)
    await page.getByRole("button", { name: t("actions.approve") }).click()
    const decideDialog = page.getByRole("dialog", {
      name: t("decide.approveTitle"),
    })
    await expect(decideDialog).toBeVisible()
    await decideDialog
      .getByRole("button", { name: t("decide.approveSubmit") })
      .click()
    // The refusal is shown as the decide dialog's server error
    // (`role="alert"` inside the form). The dialog shows the server's
    // message, which is the locale string without its trailing full
    // stop, so match the shared stem instead of the full locale string
    // (leave precedent, Web e2e job 144333094934).
    const refusal = t("errors.HR_EXPENSE_CLAIM_SELF_APPROVAL").replace(
      /\.$/,
      "",
    )
    await expect(decideDialog.getByRole("alert")).toContainText(refusal)

    await expect
      .poll(async () =>
        getExpenseClaim(request, account, org.id, mine.id),
      )
      .toMatchObject({ status: "SUBMITTED" })
  })

  test("advance journey: create → submit → approve → give → settle part → recover rest", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const employee = await createEmployee(request, account, org.id)
    const category = await createExpenseCategory(request, account, org.id)
    await activateExpenseCategory(request, account, org.id, category.id)
    const requester = await inviteRequester(request, account, org.id)

    // The requester creates the advance in the UI.
    const memberPage = await pageAs(page, requester)
    await memberPage.goto(`/organization/${org.id}/hr/loans`)
    await memberPage
      .getByRole("button", { name: t("advance.create.button") })
      .click()
    const dialog = memberPage.getByRole("dialog")
    // Employee is a picker (#1478), not a raw UUID input: open it and
    // choose the employee by name (option portaled to document.body).
    await dialog.getByLabel(t("form.employeeId")).click()
    await memberPage
      .getByRole("option", {
        name: `${employee.firstNameEn} ${employee.lastNameEn}`,
      })
      .first()
      .click()
    await dialog.getByLabel(t("form.amount")).fill("500.00")
    await dialog.getByLabel(t("form.purpose")).fill("Field trip float")
    await dialog
      .getByRole("button", { name: t("advance.create.submit") })
      .click()
    await expect(dialog).toBeHidden({ timeout: 15000 })
    await expect(memberPage.getByText("500.00 USD").first()).toBeVisible()
    await memberPage.close()

    const created = await apiGet<{ items: ExpenseAdvance[]; total: number }>(
      request,
      EXPENSE_ADVANCES_BASE(org.id),
      account.accessToken,
    ).then((list) => list.items[0])
    expect(created.amountMinor).toBe("50000")
    expect(created.status).toBe("DRAFT")
    await submitExpenseAdvance(request, requester, org.id, created.id)

    // Detail: the owner approves, gives, settles part, then recovers
    // the rest — all from the UI.
    await page.goto(`/organization/${org.id}/hr/loans/advances/${created.id}`)
    await expect(
      page.getByRole("heading", { name: t("details.overviewTitle") }),
    ).toBeVisible()
    await page.getByRole("button", { name: t("actions.approve") }).click()
    const decideDialog = page.getByRole("dialog", {
      name: t("decide.approveTitle"),
    })
    await expect(decideDialog).toBeVisible()
    await decideDialog
      .getByRole("button", { name: t("decide.approveSubmit") })
      .click()
    await expect(
      page.getByText(t("labels.advanceStatuses.APPROVED"), { exact: true }).first(),
    ).toBeVisible()

    await page.getByRole("button", { name: t("actions.give") }).click()
    const giveDialog = page.getByRole("dialog", {
      name: t("advance.give.title"),
    })
    await expect(giveDialog).toBeVisible()
    await giveDialog
      .getByRole("button", { name: t("advance.give.submit") })
      .click()
    // The give must land server-side first (same API-poll pattern as
    // the loan journey's disburse): if the UI never offers Settle,
    // the poll says whether the advance is GIVEN or still APPROVED.
    await expect
      .poll(
        async () => getExpenseAdvance(request, account, org.id, created.id),
        { timeout: 15000 },
      )
      .toMatchObject({ status: "GIVEN" })
    await expect(
      page.getByText(t("labels.advanceStatuses.GIVEN"), { exact: true }).first(),
    ).toBeVisible()
    await snap(page, testInfo, "expense-advance-given-en-light-desktop")

    await page.getByRole("button", { name: t("actions.settle") }).click()
    const settleDialog = page.getByRole("dialog", {
      name: t("advance.settle.title"),
    })
    await expect(settleDialog).toBeVisible()
    await settleDialog.getByLabel(t("advance.settle.amount")).fill("200.00")
    await settleDialog.getByLabel(t("form.category")).click()
    await page
      .getByRole("option", { name: category.nameEn })
      .first()
      .click()
    await settleDialog.getByLabel(t("form.expenseDate")).fill("2026-12-02")
    await settleDialog.getByLabel(t("form.description")).fill("Hotel")
    await settleDialog
      .getByRole("button", { name: t("advance.settle.submit") })
      .click()
    // A partial settle leaves the advance GIVEN with a 300.00 balance.
    await expect
      .poll(async () =>
        getExpenseAdvance(request, account, org.id, created.id),
      )
      .toMatchObject({
        status: "GIVEN",
        settledAmountMinor: "20000",
        balanceMinor: "30000",
      })

    await page.getByRole("button", { name: t("actions.recover") }).click()
    const recoverDialog = page.getByRole("dialog", {
      name: t("advance.recover.title"),
    })
    await expect(recoverDialog).toBeVisible()
    await recoverDialog
      .getByRole("button", { name: t("advance.recover.submit") })
      .click()
    await expect
      .poll(async () =>
        getExpenseAdvance(request, account, org.id, created.id),
      )
      .toMatchObject({ status: "RECOVERED" })
  })

  test("loan journey: create → submit → approve → disburse → schedule shows equal installments", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const employee = await createEmployee(request, account, org.id)
    const requester = await inviteRequester(request, account, org.id)

    // The requester creates the loan in the UI.
    const memberPage = await pageAs(page, requester)
    await memberPage.goto(`/organization/${org.id}/hr/loans`)
    await memberPage
      .getByRole("tab", { name: t("loansPage.tabs.loans") })
      .click()
    await memberPage
      .getByRole("button", { name: t("loan.create.button") })
      .click()
    const dialog = memberPage.getByRole("dialog")
    // Employee is a picker (#1478), not a raw UUID input: open it and
    // choose the employee by name (option portaled to document.body).
    await dialog.getByLabel(t("form.employeeId")).click()
    await memberPage
      .getByRole("option", {
        name: `${employee.firstNameEn} ${employee.lastNameEn}`,
      })
      .first()
      .click()
    await dialog.getByLabel(t("loan.form.principal")).fill("1000.00")
    await dialog.getByLabel(t("form.purpose")).fill("Emergency loan")
    await dialog.getByLabel(t("loan.form.installmentCount")).fill("3")
    await dialog.getByLabel(t("loan.form.firstDueDate")).fill("2027-01-01")
    await dialog
      .getByRole("button", { name: t("loan.create.submit") })
      .click()
    await expect(dialog).toBeHidden({ timeout: 15000 })
    await expect(memberPage.getByText("1,000.00 USD").first()).toBeVisible()
    await memberPage.close()

    const created = await apiGet<{ items: ExpenseLoan[]; total: number }>(
      request,
      EXPENSE_LOANS_BASE(org.id),
      account.accessToken,
    ).then((list) => list.items[0])
    expect(created.principalMinor).toBe("100000")
    expect(created.status).toBe("DRAFT")
    await submitExpenseLoan(request, requester, org.id, created.id)

    // Detail: the owner approves and disburses from the UI.
    await page.goto(`/organization/${org.id}/hr/loans/${created.id}`)
    await expect(
      page.getByRole("heading", { name: t("details.overviewTitle") }),
    ).toBeVisible()
    await page.getByRole("button", { name: t("actions.approve") }).click()
    const decideDialog = page.getByRole("dialog", {
      name: t("decide.approveTitle"),
    })
    await expect(decideDialog).toBeVisible()
    await decideDialog
      .getByRole("button", { name: t("decide.approveSubmit") })
      .click()
    await expect(
      page.getByText(t("labels.loanStatuses.APPROVED"), { exact: true }).first(),
    ).toBeVisible()

    await page.getByRole("button", { name: t("actions.disburse") }).click()
    const disburseDialog = page.getByRole("dialog", {
      name: t("loan.disburse.title"),
    })
    await expect(disburseDialog).toBeVisible()
    await disburseDialog
      .getByRole("button", { name: t("loan.disburse.submit") })
      .click()
    await expect(
      page.getByText(t("labels.loanStatuses.DISBURSED"), { exact: true }).first(),
    ).toBeVisible()
    await snap(page, testInfo, "expense-loan-disbursed-en-light-desktop")

    // The schedule is derived at approval: equal installments, the
    // last one taking the remainder (100000 / 3).
    await expect
      .poll(async () => getExpenseLoan(request, account, org.id, created.id))
      .toMatchObject({ status: "DISBURSED" })
    const disbursed = await getExpenseLoan(
      request,
      account,
      org.id,
      created.id,
    )
    expect(
      disbursed.installments.map((i) => i.amountMinor),
    ).toEqual(["33333", "33333", "33334"])

    // The schedule tab shows the derived installments.
    await page.getByRole("tab", { name: t("details.tabs.schedule") }).click()
    await expect(page.getByText("333.33 USD").first()).toBeVisible()
    await expect(page.getByText("333.34 USD")).toBeVisible()
  })

  test("balances statement shows open claims for one employee", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const employee = await createEmployee(request, account, org.id)
    const category = await createExpenseCategory(request, account, org.id)
    await activateExpenseCategory(request, account, org.id, category.id)
    const claim = await createExpenseClaim(request, account, org.id, {
      employeeId: employee.id,
      currency: "USD",
      lines: [
        {
          categoryId: category.id,
          expenseDate: "2026-12-01",
          description: "Taxi to the airport",
          amountMinor: "12550",
        },
      ],
    })

    // The statement lives on the balances tab of the expenses page.
    await page.goto(`/organization/${org.id}/hr/expenses`)
    await page.getByRole("tab", { name: t("page.tabs.balances") }).click()
    await expect(
      page.getByRole("heading", { name: t("balance.title") }),
    ).toBeVisible()
    await page.getByLabel(t("balance.employee")).fill(employee.id)
    await page.getByRole("button", { name: t("balance.show") }).click()
    await expect(page.getByText(t("balance.rows.openClaims"))).toBeVisible()
    await expect(page.getByText("125.50 USD").first()).toBeVisible()
    await expect(
      page.getByText(t("balance.rows.unreimbursedApproved")),
    ).toBeVisible()

    // The statement agrees with the API for this employee.
    await expect
      .poll(async () =>
        getExpenseEmployeeBalance(request, account, org.id, employee.id),
      )
      .toMatchObject({
        openClaimsMinor: "12550",
        unreimbursedApprovedMinor: "0",
        openAdvancesMinor: "0",
        openLoansMinor: "0",
      })
    expect(claim.status).toBe("DRAFT")
  })

  test("expenses layout: narrow, Arabic RTL and dark have no axe violations", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    // Four variants x (list + dialog + detail axe + screenshots) does
    // not fit the 30s default test timeout (leave precedent, job
    // 144359971960); dashboard-matrix.e2e.ts uses the same 150s budget.
    test.setTimeout(150_000)
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const employee = await createEmployee(request, account, org.id)
    const category = await createExpenseCategory(request, account, org.id)
    await activateExpenseCategory(request, account, org.id, category.id)
    const requester = await inviteRequester(request, account, org.id)
    const pending = await createExpenseClaim(request, requester, org.id, {
      employeeId: employee.id,
      currency: "USD",
      lines: [
        {
          categoryId: category.id,
          expenseDate: "2026-12-01",
          description: "Taxi to the airport",
          amountMinor: "12550",
        },
      ],
    })
    await submitExpenseClaim(request, requester, org.id, pending.id)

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
      await variantPage.goto(`/organization/${org.id}/hr/expenses`)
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

      // Open the claim dialog and check it (and the page) for axe
      // violations; screenshots are attached to the report per variant.
      await variantPage
        .getByRole("button", {
          name:
            variant.locale === "ar"
              ? tAr("create.button")
              : t("create.button"),
        })
        .click()
      const dialog = variantPage.getByRole("dialog")
      await expect(dialog).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `expense-claim-form-${variant.name}`,
      )

      // #1176: submitting the empty claim form fails validation and the
      // message renders in the variant's language (the expected string
      // comes from the expenses locale files, so Arabic variants assert
      // the Arabic string itself after a real validation failure).
      const localeCopy = copyLocale("expenses", variant.locale)
      await dialog
        .getByRole("button", { name: localeCopy("create.submit") })
        .click()
      await expect(
        dialog.getByText(localeCopy("validation.employeeRequired")),
      ).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `expense-claim-validation-${variant.name}`,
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
        `/organization/${org.id}/hr/expenses/${pending.id}`,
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
        `expense-claim-detail-${variant.name}`,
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

  test("a viewer sees the expenses list but no create or approve buttons", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)
    const employee = await createEmployee(request, account, org.id)
    const category = await createExpenseCategory(request, account, org.id)
    await activateExpenseCategory(request, account, org.id, category.id)
    const requester = await inviteRequester(request, account, org.id)
    const pending = await createExpenseClaim(request, requester, org.id, {
      employeeId: employee.id,
      currency: "USD",
      lines: [
        {
          categoryId: category.id,
          expenseDate: "2026-12-01",
          description: "Taxi to the airport",
          amountMinor: "12550",
        },
      ],
    })
    await submitExpenseClaim(request, requester, org.id, pending.id)

    const viewerRoleId = await getViewerRoleId(request, account, org.id)
    const inviteeIdentifier = `e2e-exp-viewer-${uniqueId()}@example.com`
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
    await memberPage.goto(`/organization/${org.id}/hr/expenses`)
    await expect(
      memberPage.getByRole("heading", { name: t("list.title") }),
    ).toBeVisible()
    await expect(
      memberPage.getByRole("button", { name: t("create.button") }),
    ).toHaveCount(0)

    await memberPage.goto(`/organization/${org.id}/hr/expenses/${pending.id}`)
    await expect(
      memberPage.getByRole("button", { name: t("actions.approve") }),
    ).toHaveCount(0)
    await expect(
      memberPage.getByRole("button", { name: t("actions.reject") }),
    ).toHaveCount(0)
    await expect(
      memberPage.getByRole("button", { name: t("actions.reimburse") }),
    ).toHaveCount(0)
  })
})

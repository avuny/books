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

const t = copy("employee")
const tAr = copyLocale("employee", "ar")

// Employee API helpers, kept in this spec until they are needed by a second
// spec (then move them into `support/api.ts`, mirroring `createLead` /
// `listLeads`). Paths mirror the lead helpers: the `/employee` mount prefix
// plus the route path `/organizations/{orgId}/hr/employees`.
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
  orgId: string
  code: string
  status: string
  firstNameEn: string
  lastNameEn: string
  hireDate: string | null
  terminationDate: string | null
  departmentId: string | null
  branchId: string | null
  managerId: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

async function listEmployees(
  request: APIRequestContext,
  account: Account,
  orgId: string,
): Promise<{ items: EmployeeListItem[]; total: number }> {
  return apiGet<{ items: EmployeeListItem[]; total: number }>(
    request,
    EMPLOYEE_BASE(orgId),
    account.accessToken,
  )
}

async function createEmployee(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: {
    firstNameEn: string
    lastNameEn: string
    firstNameAr: string
    lastNameAr: string
    nationalId?: string | null
    birthDate?: string | null
    hireDate?: string | null
  },
): Promise<EmployeeListItem> {
  return apiPost<EmployeeListItem>(
    request,
    EMPLOYEE_BASE(orgId),
    data,
    account.accessToken,
  )
}

async function updateEmployee(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  employeeId: string,
  data: { status?: string; firstNameEn?: string; lastNameEn?: string },
): Promise<EmployeeListItem> {
  const res = await request.patch(
    `${API_URL}/api${EMPLOYEE_BASE(orgId)}/${employeeId}`,
    {
      data,
      headers: { authorization: `Bearer ${account.accessToken}` },
    },
  )
  const body = (await res.json()) as Envelope<EmployeeListItem>
  if (!res.ok() || !body.success) {
    throw new Error(
      `PATCH ${EMPLOYEE_BASE(orgId)}/${employeeId} failed: ${res.status()} ${JSON.stringify(body)}`,
    )
  }
  return body.data
}

async function terminateEmployee(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  employeeId: string,
  reason: string,
): Promise<EmployeeListItem> {
  return apiPost<EmployeeListItem>(
    request,
    `${EMPLOYEE_BASE(orgId)}/${employeeId}/terminate`,
    { reason },
    account.accessToken,
  )
}

// BLOCKED on hr_core entitlement: no system plan includes `module.hr_core`
// and no endpoint enables a module per-org, so every `createEmployee`
// arrange below answers 403 HR_EMPLOYEE_MODULE_DISABLED. The module-disabled journey
// runs as a normal test; the rest are `test.fixme` with this reason. Remove
// the `.fixme` once hr_core is entitled (a fixme test that passes fails the
// suite, which is the tripwire that the flag must come off).

test.describe("hr employees (real browser, real API, real database)", () => {
  test("with HR disabled the sidebar has no Employees entry, the list is empty, and create is rejected", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)

    await page.goto(`/organization/${org.id}/hr/employees`)
    await expect(
      page.getByRole("heading", { name: t("list.title") }),
    ).toBeVisible()
    // Reads are not gated by the module, so the list renders empty; the
    // sidebar (server-driven) must not offer Employees while HR is locked.
    await page.waitForLoadState("networkidle")
    await expect(
      page.getByRole("link", { name: t("list.title"), exact: true }),
    ).toHaveCount(0)
    // The shared DataTable renders the empty state twice (desktop table +
    // `md:hidden` mobile block); exactly one is visible per viewport.
    await expect(page.getByText(t("empty.title")).first()).toBeVisible()

    // Create is attempted as the owner; the server rejects it.
    await page.getByRole("button", { name: t("actions.create") }).click()
    const dialog = page.getByRole("dialog")
    await dialog
      .getByLabel(t("fields.firstNameEn.label"))
      .fill(`E2E ${uniqueId()}`)
    await dialog
      .getByLabel(t("fields.lastNameEn.label"))
      .fill(`Employee ${uniqueId()}`)
    await dialog.getByLabel(t("fields.firstNameAr.label")).fill("موظف")
    await dialog.getByLabel(t("fields.lastNameAr.label")).fill("اختبار")
    await dialog.getByLabel(t("fields.hireDate.label")).fill("2026-01-05")
    await dialog.getByRole("button", { name: t("create.submitLabel") }).click()
    await expect(dialog.getByRole("alert")).toContainText(
      t("errors.HR_EMPLOYEE_MODULE_DISABLED"),
    )

    // Nothing was created.
    await expect
      .poll(async () => (await listEmployees(request, account, org.id)).total)
      .toBe(0)
  })

  test.fixme("employee journey: create → list → detail → edit → terminate", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const firstNameEn = `E2E ${uniqueId()}`
    const lastNameEn = "Employee"
    const employee = await createEmployee(request, account, org.id, {
      firstNameEn,
      lastNameEn,
      firstNameAr: "موظف",
      lastNameAr: "اختبار",
      nationalId: "12345678901234",
      birthDate: "1990-05-01",
      hireDate: "2026-01-05",
    })

    // List shows the new employee (DRAFT).
    await page.goto(`/organization/${org.id}/hr/employees`)
    await expect(page.getByText(`${firstNameEn} ${lastNameEn}`)).toBeVisible()
    await expect(page.getByText(employee.code)).toBeVisible()
    await page.getByText(`${firstNameEn} ${lastNameEn}`).click()

    // Detail opens on the Profile tab; the owner holds read_sensitive, so
    // the national id is shown, not locked.
    await expect(
      page.getByRole("heading", { name: `${firstNameEn} ${lastNameEn}` }),
    ).toBeVisible()
    await expect(page.getByText("12345678901234")).toBeVisible()

    // Activate through the API (DRAFT → ACTIVE), then edit the last name
    // in the UI.
    await updateEmployee(request, account, org.id, employee.id, {
      status: "ACTIVE",
    })
    await page.getByRole("button", { name: t("actions.edit") }).click()
    const editDialog = page.getByRole("dialog")
    await editDialog
      .getByLabel(t("fields.lastNameEn.label"))
      .fill("Edited")
    await editDialog
      .getByRole("button", { name: t("update.submitLabel") })
      .click()
    await expect(
      page.getByRole("heading", { name: `${firstNameEn} Edited` }),
    ).toBeVisible()

    // Terminate from the detail page: the dialog requires a reason, and a
    // second terminate is refused by the server (TERMINATED is terminal).
    await page.getByRole("button", { name: t("actions.terminate") }).click()
    const terminateDialog = page.getByRole("dialog")
    await expect(
      terminateDialog.getByText(t("terminate.title")),
    ).toBeVisible()
    await terminateDialog
      .getByRole("button", { name: t("terminate.submitLabel") })
      .click()
    // Empty reason is refused client-side: the dialog stays open.
    await expect(
      terminateDialog.getByText(t("terminate.title")),
    ).toBeVisible()
    await terminateDialog
      .getByLabel(t("fields.terminationReason.label"))
      .fill("End of contract")
    await terminateDialog
      .getByRole("button", { name: t("terminate.submitLabel") })
      .click()
    await expect(
      page.getByText(t("labels.statuses.TERMINATED")),
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: t("actions.terminate") }),
    ).toHaveCount(0)

    // Side effects verified through the API, not the UI.
    await expect
      .poll(async () =>
        (await listEmployees(request, account, org.id)).items.find(
          (item) => item.id === employee.id,
        ),
      )
      .toMatchObject({ status: "TERMINATED", lastNameEn: "Edited" })
    await expect(
      terminateEmployee(request, account, org.id, employee.id, "Again"),
    ).rejects.toThrow()
  })

  test.fixme("employee journey in Arabic renders RTL with Arabic copy", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const employee = await createEmployee(request, account, org.id, {
      firstNameEn: `E2E ${uniqueId()}`,
      lastNameEn: "Employee",
      firstNameAr: "موظف",
      lastNameAr: "اختبار",
      hireDate: "2026-01-05",
    })

    // Same locale mechanism as the app's detector: i18next caches the
    // language choice in localStorage (`i18nextLng`).
    const arPage = await page.context().newPage()
    await arPage.addInitScript((token) => {
      localStorage.setItem("accessToken", token)
      localStorage.setItem("i18nextLng", "ar")
    }, account.accessToken)
    await arPage.goto(`/organization/${org.id}/hr/employees`)
    await expect(
      arPage.getByRole("heading", { name: tAr("list.title") }),
    ).toBeVisible()
    await expect
      .poll(async () =>
        arPage.evaluate(() => document.documentElement.dir),
      )
      .toBe("rtl")
    await expect(arPage.getByText(tAr("empty.description"))).toBeVisible()

    await arPage.goto(
      `/organization/${org.id}/hr/employees/${employee.id}`,
    )
    await expect(
      arPage.getByRole("heading", {
        name: `${employee.firstNameEn} ${employee.lastNameEn}`,
      }),
    ).toBeVisible()
    await expect(
      arPage.getByRole("tab", { name: tAr("details.tabs.profile") }),
    ).toBeVisible()
  })

  test.fixme("a viewer sees the employee list but no create or terminate buttons, and sensitive fields are locked", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    // Blocked on #464 as well as entitlement: the Viewer role needs an
    // explicit `list:employee` grant (CRM precedent) before it can see the
    // list at all. Verify this arrange when the fixme is lifted.
    const org = await createOrganization(request, account)
    const employee = await createEmployee(request, account, org.id, {
      firstNameEn: `E2E ${uniqueId()}`,
      lastNameEn: "Employee",
      firstNameAr: "موظف",
      lastNameAr: "اختبار",
      nationalId: "12345678901234",
      birthDate: "1990-05-01",
      hireDate: "2026-01-05",
    })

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
    await memberPage.goto(`/organization/${org.id}/hr/employees`)
    await expect(
      memberPage.getByRole("heading", { name: t("list.title") }),
    ).toBeVisible()
    await expect(
      memberPage.getByRole("button", { name: t("actions.create") }),
    ).toHaveCount(0)
    await expect(
      memberPage.getByText(`${employee.firstNameEn} ${employee.lastNameEn}`),
    ).toBeVisible()

    await memberPage.goto(
      `/organization/${org.id}/hr/employees/${employee.id}`,
    )
    await expect(
      memberPage.getByRole("button", { name: t("actions.terminate") }),
    ).toHaveCount(0)
    // No read_sensitive: the national id shows the lock label, never the value.
    await expect(
      memberPage.getByText(t("details.maskedLabel")),
    ).toBeVisible()
    await expect(memberPage.getByText("12345678901234")).toHaveCount(0)
  })
})

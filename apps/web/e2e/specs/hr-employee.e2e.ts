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
): Promise<{ status: number; code: string }> {
  const res = await request.get(`${API_URL}/api${path}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json().catch(() => ({}))) as ErrorBody
  if (res.ok() && body.success) {
    throw new Error(`GET ${path} unexpectedly succeeded`)
  }
  // The API envelope carries the code at the top level
  // (`handleResult` returns `{ success: false, code, message, type }`).
  return { status: res.status(), code: body.code ?? body.error?.code ?? "" }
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
    userId?: string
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

/**
 * A member with exactly the grants named. Register BEFORE inviting:
 * the invitation service's sign-up auto-link has no caller in the
 * sign-up / OTP-verify paths, so an invitation created for an
 * unregistered identifier never gets `invitee_user_id` set and
 * accept-by-id 404s (training/reports precedent). `effect` defaults
 * to allow server-side; a deny statement is accepted as-is, which
 * the deny-beats-allow leg below relies on.
 */
async function inviteMemberWithGrants(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  grants: { resource: string; action: string; effect?: "allow" | "deny" }[],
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
 * The en + ar screenshot pair for one state: a fresh page per locale
 * at desktop size, light theme, signed in as `account`; `prepare`
 * drives the variant page to the state being photographed and asserts
 * its localized copy before the shot. Resets the shared page's locale
 * afterwards (the variant loop leaves i18nextLng=ar in the shared
 * localStorage — the #473 fix-round lesson; reports precedent).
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
      `employee-${slug}-${orgId.slice(0, 8)}-${variant.name}`,
    )
    await variantPage.close()
  }
  // Reset the shared locale. The shared page may never have
  // navigated (the viewer journey drives a member page and only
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

// The e2e default plan includes HR (apps/server/src/api/test-support/database.ts), so the
// module-disabled journey switches `hr_core` off itself instead of inheriting an organization
// whose plan lacks it. The viewer journeys below enable `hr_core` through the e2e-only DB
// helper before arranging employees (the create write gate refuses otherwise) and run for
// real; the remaining two `test.fixme` journeys still need that same enable/arrange
// treatment before they can be lifted.

/**
 * Arrange one viewer journey state in its own organization. The
 * unlinked and linked states are separate tests (#1410): together
 * they measured 94.2s against Playwright's 90s test budget, while
 * every API request answered correctly. Splitting the states keeps
 * every assertion and capture below, with each test comfortably
 * inside the budget instead of depending on runner speed.
 */
async function arrangeViewer(
  request: APIRequestContext,
  account: Account,
): Promise<{
  org: Awaited<ReturnType<typeof createOrganization>>
  member: Account
  other: EmployeeListItem
  otherName: string
}> {
  const org = await createOrganization(request, account)
  await enableHrModulesForE2E(org.id, ["hr_core"])
  const other = await createEmployee(request, account, org.id, {
    firstNameEn: `E2E ${uniqueId()}`,
    lastNameEn: "Other",
    firstNameAr: "موظف",
    lastNameAr: "آخر",
    nationalId: "12345678901234",
    birthDate: "1990-05-01",
    hireDate: "2026-01-05",
  })
  const otherName = `${other.firstNameEn} ${other.lastNameEn}`

  // Register BEFORE inviting (see inviteMemberWithGrants): an
  // invitation for an unregistered identifier never auto-links.
  const viewerRoleId = await getViewerRoleId(request, account, org.id)
  const identifier = `e2e-viewer-${uniqueId()}@example.com`
  const member = await registerAccount(request, identifier)
  const invitation = await inviteMember(
    request,
    account,
    org.id,
    identifier,
    viewerRoleId,
  )
  await acceptInvitation(request, member, invitation.id)
  return { org, member, other, otherName }
}

test.describe("hr employees (real browser, real API, real database)", () => {
  test("with HR disabled the sidebar has no Employees entry, the list is empty, and create is rejected", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await switchModuleOff(request, account, org.id, "hr_core")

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

  // Viewer scope (#464 scoped grants): the Viewer role holds plain
  // read/list on employee but no `hr_scope` grant and no
  // read_sensitive/create/terminate, so the live resolver narrows it
  // to its own linked employee row. The unlinked and linked states
  // are separate tests with separate organizations/members (#1410
  // test-budget split); together they exceeded the 90s cap even
  // though every request answered correctly.
  test("an unlinked viewer sees no employees and another employee detail is hidden", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const { org, member, other, otherName } = await arrangeViewer(
      request,
      account,
    )

    // Unlinked own scope: the list answers empty and the other
    // employee's detail is a scope 404, not a permission refusal.
    const unlinkedList = await listEmployees(request, member, org.id)
    expect(unlinkedList.total).toBe(0)
    expect(unlinkedList.items).toEqual([])
    const hidden = await apiGetExpectError(
      request,
      `${EMPLOYEE_BASE(org.id)}/${other.id}`,
      member.accessToken,
    )
    expect(hidden.status).toBe(404)
    expect(hidden.code).toBe("HR_EMPLOYEE_NOT_FOUND")

    const memberPage = await pageAs(page, member)
    await memberPage.goto(`/organization/${org.id}/hr/employees`)
    await expect(
      memberPage.getByRole("heading", { name: t("list.title") }),
    ).toBeVisible()
    // The shared DataTable renders the empty state twice (desktop
    // table + `md:hidden` mobile block); exactly one is visible.
    await expect(memberPage.getByText(t("empty.title")).first()).toBeVisible()
    await expect(memberPage.getByText(otherName)).toHaveCount(0)
    await expect(
      memberPage.getByRole("button", { name: t("actions.create") }),
    ).toHaveCount(0)

    await snapVariants(
      page,
      testInfo,
      member,
      org.id,
      "viewer-empty-list",
      async (variantPage, tt) => {
        await variantPage.goto(`/organization/${org.id}/hr/employees`)
        await expect(
          variantPage.getByRole("heading", { name: tt("list.title") }),
        ).toBeVisible()
        await expect(
          variantPage.getByText(tt("empty.title")).first(),
        ).toBeVisible()
        await expect(variantPage.getByText(otherName)).toHaveCount(0)
        await expect(
          variantPage.getByRole("button", { name: tt("actions.create") }),
        ).toHaveCount(0)
      },
    )

    // The detail URL of a non-visible employee shows the back link
    // and an alert only: no name, no masked label, no terminate, no
    // national ID. The alert text itself is not asserted (the error
    // namespace locale can lag); the code is asserted at the API
    // layer above.
    await memberPage.goto(`/organization/${org.id}/hr/employees/${other.id}`)
    await expect(memberPage.getByText(t("details.back"))).toBeVisible()
    await expect(memberPage.getByRole("alert").first()).toBeVisible()
    await expect(memberPage.getByText(otherName)).toHaveCount(0)
    await expect(memberPage.getByText(t("details.maskedLabel"))).toHaveCount(
      0,
    )
    await expect(
      memberPage.getByRole("button", { name: t("actions.terminate") }),
    ).toHaveCount(0)
    await expect(memberPage.getByText("12345678901234")).toHaveCount(0)

    await snapVariants(
      page,
      testInfo,
      member,
      org.id,
      "viewer-detail-404",
      async (variantPage, tt) => {
        await variantPage.goto(
          `/organization/${org.id}/hr/employees/${other.id}`,
        )
        await expect(variantPage.getByText(tt("details.back"))).toBeVisible()
        await expect(variantPage.getByRole("alert").first()).toBeVisible()
        await expect(variantPage.getByText(otherName)).toHaveCount(0)
        await expect(
          variantPage.getByText(tt("details.maskedLabel")),
        ).toHaveCount(0)
        await expect(
          variantPage.getByRole("button", {
            name: tt("actions.terminate"),
          }),
        ).toHaveCount(0)
        await expect(variantPage.getByText("12345678901234")).toHaveCount(0)
      },
    )
    await memberPage.close()
  })

  test("a viewer sees only its own linked employee, with no create or terminate buttons and sensitive fields masked", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const { org, member, other, otherName } = await arrangeViewer(
      request,
      account,
    )
    const memberPage = await pageAs(page, member)

    // Link the viewer to its own employee row; a second, unlinked
    // employee (`other`, above) stays invisible.
    const own = await createEmployee(request, account, org.id, {
      firstNameEn: `E2E ${uniqueId()}`,
      lastNameEn: "Viewer",
      firstNameAr: "موظف",
      lastNameAr: "مشاهد",
      nationalId: "23456789012345",
      birthDate: "1991-06-02",
      hireDate: "2026-01-05",
      userId: member.id,
    })
    const ownName = `${own.firstNameEn} ${own.lastNameEn}`

    const linkedList = await listEmployees(request, member, org.id)
    expect(linkedList.total).toBe(1)
    expect(linkedList.items.map((item) => item.id)).toEqual([own.id])
    const stillHidden = await apiGetExpectError(
      request,
      `${EMPLOYEE_BASE(org.id)}/${other.id}`,
      member.accessToken,
    )
    expect(stillHidden.status).toBe(404)
    expect(stillHidden.code).toBe("HR_EMPLOYEE_NOT_FOUND")

    await memberPage.goto(`/organization/${org.id}/hr/employees`)
    await expect(
      memberPage.getByRole("heading", { name: t("list.title") }),
    ).toBeVisible()
    await expect(memberPage.getByText(ownName).first()).toBeVisible()
    await expect(memberPage.getByText(otherName)).toHaveCount(0)
    await expect(
      memberPage.getByRole("button", { name: t("actions.create") }),
    ).toHaveCount(0)

    // Own detail: no read_sensitive, so the national ID shows the
    // masked label, never the value, and there is no terminate.
    await memberPage.goto(`/organization/${org.id}/hr/employees/${own.id}`)
    await expect(
      memberPage.getByRole("heading", { name: ownName }),
    ).toBeVisible()
    await expect(
      memberPage.getByText(t("details.maskedLabel")).first(),
    ).toBeVisible()
    await expect(memberPage.getByText("23456789012345")).toHaveCount(0)
    await expect(
      memberPage.getByRole("button", { name: t("actions.terminate") }),
    ).toHaveCount(0)

    await snapVariants(
      page,
      testInfo,
      member,
      org.id,
      "viewer-own-masked",
      async (variantPage, tt) => {
        await variantPage.goto(
          `/organization/${org.id}/hr/employees/${own.id}`,
        )
        await expect(
          variantPage.getByRole("heading", { name: ownName }),
        ).toBeVisible()
        await expect(
          variantPage.getByText(tt("details.maskedLabel")).first(),
        ).toBeVisible()
        await expect(variantPage.getByText("23456789012345")).toHaveCount(0)
        await expect(
          variantPage.getByRole("button", {
            name: tt("actions.terminate"),
          }),
        ).toHaveCount(0)
      },
    )
    await memberPage.close()
  })

  // Deny beats allow (#464 scoped grants), API-only: a custom role
  // granting employee read+list and `hr_scope` scope_all, with a
  // second scope_all statement denying it, resolves as if the scope
  // grant were absent — own-unlinked, so the list is empty and the
  // detail is the same scope 404. Without the deny, scope_all would
  // make the seeded employee visible.
  test("a scope_all deny beats the scope_all allow", async ({
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id, ["hr_core"])
    const employee = await createEmployee(request, account, org.id, {
      firstNameEn: `E2E ${uniqueId()}`,
      lastNameEn: "Employee",
      firstNameAr: "موظف",
      lastNameAr: "اختبار",
      hireDate: "2026-01-05",
    })
    const member = await inviteMemberWithGrants(
      request,
      account,
      org.id,
      [
        { resource: "employee", action: "read" },
        { resource: "employee", action: "list" },
        { resource: "hr_scope", action: "scope_all" },
        { resource: "hr_scope", action: "scope_all", effect: "deny" },
      ],
      "Employee-deny-scope",
    )

    const list = await listEmployees(request, member, org.id)
    expect(list.total).toBe(0)
    expect(list.items).toEqual([])
    const hidden = await apiGetExpectError(
      request,
      `${EMPLOYEE_BASE(org.id)}/${employee.id}`,
      member.accessToken,
    )
    expect(hidden.status).toBe(404)
    expect(hidden.code).toBe("HR_EMPLOYEE_NOT_FOUND")
  })
})

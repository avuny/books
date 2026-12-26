import { randomUUID } from "node:crypto"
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
import { API_URL } from "../support/env.ts"
import { enableHrModulesForE2E } from "../support/hr-modules.ts"

const t = copy("onboarding")
const tAr = copyLocale("onboarding", "ar")

// HR 09 Onboarding (#473): real browser, real API, real database.
// Each test arranges its own org and enables hr_core + hr_onboarding
// through the e2e-only DB helper (no HTTP endpoint, no plan change), so
// the journeys are order-independent: nothing relies on another spec's
// state, and the module is switched off again at the end of the journeys
// that test the switch (the switch itself is the behaviour under test).
//
// The journeys cover the SPEC §8 acceptance criteria: AC1 (template
// creates an instance with the right due dates), AC2 (settlement totals
// match a hand-calculated example), AC3 (unrecovered balances surface
// and need an approval note), AC4 (completing the checklist never
// changes employee status); plus template CRUD, asset handover,
// the post refusal (D-ONB-2), the module-disabled behaviour and the
// amount masking without read_sensitive (H7).
//
// Screenshots: the journeys attach the checklists list, the instance
// detail, the settlements list and the settlement detail in en and ar
// (snap helper, leave precedent — the Playwright config only
// screenshots on failure); Bot-001 inspects the set on the PR before
// merge (screenshot rule).
//
// Error text in dialog alerts: the server's error `message` is the
// English responseMessage when the onboarding i18n namespace is not
// yet registered, and the locale text once `pnpm intl:generate` runs
// (the e2e job builds the server first, which regenerates
// `i18next.ts` from `apps/server/src/api/intl/locales/` — the same
// generator follow-up recruitment carries). The alerts are therefore
// asserted against the contracts locale strings, recruitment precedent.

// Onboarding API helpers, kept in this spec until they are needed by a
// second spec (then move them into `support/api.ts`, mirroring
// `createLead` / `listLeads`). Paths are the server's final routes
// (verified against the onboarding hono routes + the leave mount
// precedent in `apps/server/src/api/routes.ts`): the server mounts the
// onboarding router at `/onboarding`, and the route files carry the
// full `/organizations/{orgId}/hr/...` paths, so live URLs are
// `/api/onboarding/organizations/{orgId}/hr/checklists` (etc.).
// The module switch lives on the organization-module router, mounted
// at `/organizationModule`.
const ONBOARDING_MOUNT = "/onboarding"
const EMPLOYEE_MOUNT = "/employee"
const MODULES_MOUNT = "/organizationModule"

const TEMPLATES_BASE = (orgId: string) =>
  `${ONBOARDING_MOUNT}/organizations/${orgId}/hr/checklists/templates`
const INSTANCES_BASE = (orgId: string) =>
  `${ONBOARDING_MOUNT}/organizations/${orgId}/hr/checklists`
const SETTLEMENTS_BASE = (orgId: string) =>
  `${ONBOARDING_MOUNT}/organizations/${orgId}/hr/settlements`
const EMPLOYEE_BASE = (orgId: string) =>
  `${EMPLOYEE_MOUNT}/organizations/${orgId}/hr/employees`
const MODULE_SWITCH_BASE = (orgId: string) =>
  `${MODULES_MOUNT}/organizations/${orgId}/modules`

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

async function apiPostExpectError(
  request: APIRequestContext,
  path: string,
  data: unknown,
  token: string
): Promise<{ status: number; code: string }> {
  const res = await request.post(`${API_URL}/api${path}`, {
    data,
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as ErrorBody
  if (res.ok() && body.success) {
    throw new Error(`POST ${path} unexpectedly succeeded`)
  }
  // The API envelope carries the code at the top level
  // (`handleResult` returns `{ success: false, code, message, type }`).
  return { status: res.status(), code: body.code ?? body.error?.code ?? "" }
}

async function apiPutExpectError(
  request: APIRequestContext,
  path: string,
  data: unknown,
  token: string
): Promise<{ status: number; code: string; body: ErrorBody }> {
  const res = await request.put(`${API_URL}/api${path}`, {
    data,
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as ErrorBody
  if (res.ok() && body.success) {
    throw new Error(`PUT ${path} unexpectedly succeeded`)
  }
  return {
    status: res.status(),
    code: body.code ?? body.error?.code ?? "",
    body,
  }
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

async function apiPatch<T>(
  request: APIRequestContext,
  path: string,
  data: unknown,
  token: string
): Promise<T> {
  const res = await request.patch(`${API_URL}/api${path}`, {
    data,
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `PATCH ${path} failed: ${res.status()} ${JSON.stringify(body)}`
    )
  }
  return body.data
}

async function apiPatchExpectError(
  request: APIRequestContext,
  path: string,
  data: unknown,
  token: string
): Promise<{ status: number; code: string }> {
  const res = await request.patch(`${API_URL}/api${path}`, {
    data,
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as ErrorBody
  if (res.ok() && body.success) {
    throw new Error(`PATCH ${path} unexpectedly succeeded`)
  }
  return { status: res.status(), code: body.code ?? body.error?.code ?? "" }
}

async function apiDelete(
  request: APIRequestContext,
  path: string,
  token: string
): Promise<void> {
  const res = await request.delete(`${API_URL}/api${path}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  if (!res.ok() && res.status() !== 204) {
    throw new Error(`DELETE ${path} failed: ${res.status()}`)
  }
}

async function apiDeleteExpectError(
  request: APIRequestContext,
  path: string,
  token: string
): Promise<{ status: number; code: string }> {
  const res = await request.delete(`${API_URL}/api${path}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json().catch(() => ({}))) as ErrorBody
  if (res.ok() || res.status() === 204) {
    throw new Error(`DELETE ${path} unexpectedly succeeded`)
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

export interface ChecklistTemplate {
  id: string
  orgId: string
  type: string
  nameEn: string
  nameAr: string
  isActive: boolean
}

export interface ChecklistTemplateItem {
  id: string
  orgId: string
  templateId: string
  titleEn: string
  titleAr: string
  ownerRole: string
  dueOffsetDays: number
  isRequired: boolean
}

export interface ChecklistInstance {
  id: string
  orgId: string
  templateId: string
  employeeId: string
  status: string
  startDate: string
  dueDate: string | null
  totalItems: number
  completedItems: number
  skippedItems: number
  completedBy: string | null
  completedAt: string | null
}

export interface ChecklistInstanceItem {
  id: string
  orgId: string
  instanceId: string
  templateItemId: string | null
  titleEn: string
  titleAr: string
  ownerRole: string
  dueDate: string | null
  status: string
  completedBy: string | null
  completedAt: string | null
}

export interface AssetHandover {
  id: string
  orgId: string
  instanceId: string
  assetId: string
  status: string
  handedBy: string | null
  handedAt: string | null
}

export interface FinalSettlement {
  id: string
  orgId: string
  employeeId: string
  status: string
  approvalNote: string | null
  totalEarningsMinor: string | null
  totalRecoveriesMinor: string | null
  netMinor: string | null
  unrecoveredMinor: string | null
  lines?: FinalSettlementLine[]
}

export interface FinalSettlementLine {
  id: string
  orgId: string
  settlementId: string
  kind: string
  sourceType: string
  label: string
  amountMinor: string
  balanceHalfUnits: number | null
}

interface OffsetList<T> {
  items: T[]
  total: number
}

async function createEmployee(
  request: APIRequestContext,
  account: Account,
  orgId: string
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
    account.accessToken
  )
}

async function getEmployee(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  employeeId: string
): Promise<Employee> {
  return apiGet<Employee>(
    request,
    `${EMPLOYEE_BASE(orgId)}/${employeeId}`,
    account.accessToken
  )
}

async function activateEmployee(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  employeeId: string
): Promise<Employee> {
  return apiPatch<Employee>(
    request,
    `${EMPLOYEE_BASE(orgId)}/${employeeId}`,
    { status: "ACTIVE" },
    account.accessToken
  )
}

async function terminateEmployee(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  employeeId: string,
  reason: string
): Promise<Employee> {
  return apiPost<Employee>(
    request,
    `${EMPLOYEE_BASE(orgId)}/${employeeId}/terminate`,
    { reason },
    account.accessToken
  )
}

async function createTemplate(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  overrides: Partial<ChecklistTemplate> = {}
): Promise<ChecklistTemplate> {
  const suffix = uniqueId()
  return apiPost<ChecklistTemplate>(
    request,
    TEMPLATES_BASE(orgId),
    {
      type: "ONBOARDING",
      nameEn: `E2E Onboarding ${suffix}`,
      nameAr: `قائمة تعيين ${suffix}`,
      ...overrides,
    },
    account.accessToken
  )
}

async function createTemplateItem(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  templateId: string,
  data: {
    titleEn: string
    titleAr: string
    ownerRole: string
    dueOffsetDays: number
    isRequired: boolean
  }
): Promise<ChecklistTemplateItem> {
  return apiPost<ChecklistTemplateItem>(
    request,
    `${TEMPLATES_BASE(orgId)}/${templateId}/items`,
    data,
    account.accessToken
  )
}

async function listTemplateItems(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  templateId: string
): Promise<OffsetList<ChecklistTemplateItem>> {
  return apiGet<OffsetList<ChecklistTemplateItem>>(
    request,
    `${TEMPLATES_BASE(orgId)}/${templateId}/items`,
    account.accessToken
  )
}

async function updateTemplate(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  templateId: string,
  data: { nameEn?: string; nameAr?: string }
): Promise<ChecklistTemplate> {
  return apiPatch<ChecklistTemplate>(
    request,
    `${TEMPLATES_BASE(orgId)}/${templateId}`,
    data,
    account.accessToken
  )
}

async function createInstance(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: { templateId: string; employeeId: string; startDate?: string }
): Promise<ChecklistInstance> {
  return apiPost<ChecklistInstance>(
    request,
    INSTANCES_BASE(orgId),
    data,
    account.accessToken
  )
}

async function getInstance(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  instanceId: string
): Promise<ChecklistInstance> {
  return apiGet<ChecklistInstance>(
    request,
    `${INSTANCES_BASE(orgId)}/${instanceId}`,
    account.accessToken
  )
}

async function listInstances(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<OffsetList<ChecklistInstance>> {
  return apiGet<OffsetList<ChecklistInstance>>(
    request,
    INSTANCES_BASE(orgId),
    account.accessToken
  )
}

async function listInstanceItems(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  instanceId: string
): Promise<OffsetList<ChecklistInstanceItem>> {
  return apiGet<OffsetList<ChecklistInstanceItem>>(
    request,
    `${INSTANCES_BASE(orgId)}/${instanceId}/items`,
    account.accessToken
  )
}

async function completeInstanceItem(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  instanceId: string,
  itemId: string
): Promise<ChecklistInstanceItem> {
  return apiPost<ChecklistInstanceItem>(
    request,
    `${INSTANCES_BASE(orgId)}/${instanceId}/items/${itemId}/complete`,
    {},
    account.accessToken
  )
}

async function createHandover(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  instanceId: string,
  assetId: string
): Promise<AssetHandover> {
  return apiPost<AssetHandover>(
    request,
    `${INSTANCES_BASE(orgId)}/${instanceId}/handovers`,
    { assetId, note: "E2E handover" },
    account.accessToken
  )
}

async function listHandovers(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  instanceId: string
): Promise<OffsetList<AssetHandover>> {
  return apiGet<OffsetList<AssetHandover>>(
    request,
    `${INSTANCES_BASE(orgId)}/${instanceId}/handovers`,
    account.accessToken
  )
}

async function createSettlement(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  employeeId: string
): Promise<FinalSettlement> {
  return apiPost<FinalSettlement>(
    request,
    SETTLEMENTS_BASE(orgId),
    { employeeId },
    account.accessToken
  )
}

async function getSettlement(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  settlementId: string
): Promise<FinalSettlement> {
  return apiGet<FinalSettlement>(
    request,
    `${SETTLEMENTS_BASE(orgId)}/${settlementId}`,
    account.accessToken
  )
}

async function listSettlements(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<OffsetList<FinalSettlement>> {
  return apiGet<OffsetList<FinalSettlement>>(
    request,
    SETTLEMENTS_BASE(orgId),
    account.accessToken
  )
}

async function createSettlementLine(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  settlementId: string,
  data: { kind: string; label: string; amountMinor: string }
): Promise<FinalSettlementLine> {
  return apiPost<FinalSettlementLine>(
    request,
    `${SETTLEMENTS_BASE(orgId)}/${settlementId}/lines`,
    { sourceType: "MANUAL", ...data },
    account.accessToken
  )
}

async function updateSettlementLine(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  settlementId: string,
  lineId: string,
  data: { amountMinor?: string; label?: string }
): Promise<FinalSettlementLine> {
  return apiPatch<FinalSettlementLine>(
    request,
    `${SETTLEMENTS_BASE(orgId)}/${settlementId}/lines/${lineId}`,
    data,
    account.accessToken
  )
}

async function deleteSettlementLine(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  settlementId: string,
  lineId: string
): Promise<void> {
  return apiDelete(
    request,
    `${SETTLEMENTS_BASE(orgId)}/${settlementId}/lines/${lineId}`,
    account.accessToken
  )
}

/** Switch hr_onboarding on or off through the real module-switch endpoint. */
async function setOnboardingModule(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  enabled: boolean
): Promise<{ status: number; body: unknown }> {
  const res = await request.put(
    `${API_URL}/api${MODULE_SWITCH_BASE(orgId)}/hr_onboarding`,
    {
      data: { enabled },
      headers: { authorization: `Bearer ${account.accessToken}` },
    }
  )
  return { status: res.status(), body: await res.json().catch(() => ({})) }
}

async function getModuleState(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<string | undefined> {
  const data = await apiGet<{ modules: { key: string; state: string }[] }>(
    request,
    MODULE_SWITCH_BASE(orgId),
    account.accessToken
  )
  return data.modules.find((m) => m.key === "hr_onboarding")?.state
}

/**
 * The second account for a journey: a member with exactly the grants
 * the test names, so the owner can approve what they did not create
 * (H12) and so masking can be observed without read_sensitive.
 * Returns the member's account.
 */
async function inviteMemberWithGrants(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  grants: { resource: string; action: string }[],
  roleName: string
): Promise<Account> {
  const role = await apiPost<{ id: string }>(
    request,
    `/roles/organizations/${orgId}/roles`,
    {
      name: `${roleName} ${uniqueId().slice(0, 8)}`,
      permissions: grants,
    },
    account.accessToken
  )
  const identifier = `e2e-${roleName.toLowerCase()}-${uniqueId()}@example.com`
  // Register BEFORE inviting: the invitation service's sign-up auto-link
  // has no caller in the sign-up / OTP-verify paths, so an invitation
  // created for an unregistered identifier never gets `invitee_user_id`
  // set and accept-by-id 404s. Inviting an already registered,
  // OTP-verified user resolves them at invite time and sets the link
  // (leave precedent).
  const member = await registerAccount(request, identifier)
  const invitation = await inviteMember(
    request,
    account,
    orgId,
    identifier,
    role.id
  )
  await acceptInvitation(request, member, invitation.id)
  return member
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

/** Attach a full-page screenshot to the test report (CI artifacts). */
async function snap(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true }),
    contentType: "image/png",
  })
}

/**
 * The settlement approver: list/read/approve on settlements plus
 * employee read, and scope_all because the member is not linked to
 * an employee row (#464 — without it they resolve own-unlinked and
 * cannot read rows for the journey employee).
 */
async function inviteSettlementApprover(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<Account> {
  return inviteMemberWithGrants(
    request,
    account,
    orgId,
    [
      { resource: "hr_final_settlement", action: "list" },
      { resource: "hr_final_settlement", action: "read" },
      { resource: "hr_final_settlement", action: "approve" },
      { resource: "employee", action: "list" },
      { resource: "employee", action: "read" },
      { resource: "hr_scope", action: "scope_all" },
    ],
    "Settlement-approver"
  )
}

/**
 * A DRAFT settlement in the unrecovered state phase 1 of the
 * settlement journey proves line by line: salary 50000 + bonus 30000
 * earnings, loan recovery -90000, so net -10000 and unrecovered
 * 10000. Phase 2 arranges it directly instead of replaying phase 1.
 */
async function arrangeUnrecoveredSettlement(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  employeeId: string
): Promise<{ settlement: FinalSettlement; salaryLine: FinalSettlementLine }> {
  const settlement = await createSettlement(request, account, orgId, employeeId)
  const salaryLine = await createSettlementLine(
    request,
    account,
    orgId,
    settlement.id,
    {
      kind: "SALARY_TO_DATE",
      label: "Salary to date",
      amountMinor: "50000",
    }
  )
  await createSettlementLine(request, account, orgId, settlement.id, {
    kind: "OTHER_EARNING",
    label: "Performance bonus",
    amountMinor: "30000",
  })
  await createSettlementLine(request, account, orgId, settlement.id, {
    kind: "LOAN_RECOVERY",
    label: "Loan recovery",
    amountMinor: "-90000",
  })
  return { settlement, salaryLine }
}

test.describe("hr onboarding (real browser, real API, real database)", () => {
  test("onboarding journey: template → instance → complete/skip → COMPLETED → reopen", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)

    const employee = await createEmployee(request, account, org.id)
    await activateEmployee(request, account, org.id, employee.id)
    const employeeName = `${employee.firstNameEn} ${employee.lastNameEn}`

    const template = await createTemplate(request, account, org.id)
    const requiredItem = await createTemplateItem(
      request,
      account,
      org.id,
      template.id,
      {
        titleEn: "Complete paperwork",
        titleAr: "إكمال الأوراق",
        ownerRole: "HR",
        dueOffsetDays: 0,
        isRequired: true,
      }
    )
    const optionalItem = await createTemplateItem(
      request,
      account,
      org.id,
      template.id,
      {
        titleEn: "Set up workstation",
        titleAr: "تجهيز محطة العمل",
        ownerRole: "IT",
        dueOffsetDays: 5,
        isRequired: false,
      }
    )

    // Template update: the new name shows on the templates tab.
    const updatedName = `E2E Onboarding updated ${uniqueId()}`
    await updateTemplate(request, account, org.id, template.id, {
      nameEn: updatedName,
    })

    // AC1: the instance starts 2026-12-01, so its due date is the start
    // plus the largest item offset (5 days) and each item carries its
    // own offset from the start.
    const instance = await createInstance(request, account, org.id, {
      templateId: template.id,
      employeeId: employee.id,
      startDate: "2026-12-01",
    })
    expect(instance.status).toBe("NOT_STARTED")
    expect(instance.dueDate).toBe("2026-12-06")
    expect(instance.totalItems).toBe(2)
    const items = (
      await listInstanceItems(request, account, org.id, instance.id)
    ).items
    expect(items).toHaveLength(2)
    // Instance items are snapshots with their own ids; the template
    // item id is the link back to the template row.
    const requiredInstanceItem = items.find(
      (i) => i.templateItemId === requiredItem.id
    )
    const optionalInstanceItem = items.find(
      (i) => i.templateItemId === optionalItem.id
    )
    expect(requiredInstanceItem?.dueDate).toBe("2026-12-01")
    expect(optionalInstanceItem?.dueDate).toBe("2026-12-06")

    // D-ONB-15 / canDisable: an open instance blocks switching the
    // module off, and the refusal names the blocker as data.
    const blocked = await apiPutExpectError(
      request,
      `${MODULE_SWITCH_BASE(org.id)}/hr_onboarding`,
      { enabled: false },
      account.accessToken
    )
    expect(blocked.status).toBe(409)
    expect(blocked.code).toBe("MODULE_IN_USE")
    expect(
      (blocked.body as { blockers?: { code?: string }[] }).blockers?.some(
        (b) => b.code === "HR_ONBOARDING_HAS_OPEN_INSTANCES"
      )
    ).toBe(true)

    // Checklists list shows the instance with the employee and the
    // updated template name; the templates tab shows the updated name.
    await page.goto(`/organization/${org.id}/hr/checklists`)
    await expect(
      page.getByRole("heading", { name: t("list.checklistInstances.title") })
    ).toBeVisible()
    await expect(page.getByText(employeeName)).toBeVisible()
    await page
      .getByRole("tab", { name: t("list.checklistTemplates.title") })
      .click()
    await expect(page.getByText(updatedName)).toBeVisible()
    await page
      .getByRole("tab", { name: t("list.checklistInstances.title") })
      .click()

    // Instance detail shows both snapshot items, progress 0/2, and the
    // NOT_STARTED badge (scoped here because the list page's status
    // filter tabs carry the same label).
    await page.goto(`/organization/${org.id}/hr/checklists/${instance.id}`)
    await expect(
      page.getByRole("heading", { name: employeeName })
    ).toBeVisible()
    // Status asked for by its row, like the counter below: the list
    // page's status filter tabs carry the same label, so bare text
    // is ambiguous wherever both render.
    await expect(
      page.locator(
        `dt:has-text("${t("checklistInstance.details.statusTitle")}") + dd`
      )
    ).toHaveText(t("labels.checklistInstanceStatuses.NOT_STARTED"))
    await expect(
      page.locator("li", { hasText: "Complete paperwork" })
    ).toBeVisible()
    await expect(
      page.locator("li", { hasText: "Set up workstation" })
    ).toBeVisible()
    // Same row-scoped counter as below (#1403): "0/2" is a substring of a
    // date such as 12/02/2026, so bare text is ambiguous on some days.
    await expect(
      page.locator(
        `dt:has-text("${t("checklistInstance.details.progressTitle")}") + dd`
      )
    ).toHaveText("0/2")

    // A required item cannot be skipped (409); the server refuses even
    // though the UI offers skip for every PENDING item (the DTO carries
    // no isRequired — transitions note).
    const skipRefused = await apiPostExpectError(
      request,
      `${INSTANCES_BASE(org.id)}/${instance.id}/items/${requiredInstanceItem?.id}/skip`,
      {},
      account.accessToken
    )
    expect(skipRefused.status).toBe(409)
    expect(skipRefused.code).toBe("HR_CHECKLIST_INSTANCE_ITEM_INVALID_STATE")

    // Complete the required item through the UI dialog, then skip the
    // optional one: the last open item finishing completes the instance.
    const requiredRow = page.locator("li", { hasText: "Complete paperwork" })
    await requiredRow
      .getByRole("button", { name: t("actions.completeItem") })
      .click()
    const completeDialog = page.getByRole("dialog")
    await completeDialog
      .getByRole("button", {
        name: t("checklistInstanceItem.complete.submitLabel"),
      })
      .click()
    await expect(
      page
        .locator("li", { hasText: "Complete paperwork" })
        .getByText(t("labels.checklistInstanceItemStatuses.COMPLETED"))
    ).toBeVisible()

    const optionalRow = page.locator("li", { hasText: "Set up workstation" })
    await optionalRow.getByRole("button", { name: t("actions.skip") }).click()
    const skipDialog = page.getByRole("dialog")
    await skipDialog
      .getByRole("button", {
        name: t("checklistInstanceItem.skip.submitLabel"),
      })
      .click()
    await expect(
      page
        .locator("li", { hasText: "Set up workstation" })
        .getByText(t("labels.checklistInstanceItemStatuses.SKIPPED"))
    ).toBeVisible()

    // The instance is COMPLETED with completedBy = the actor (the
    // owner), and the employee is still ACTIVE (AC4: completing the
    // checklist never terminates the employee).
    await expect
      .poll(
        async () =>
          (await getInstance(request, account, org.id, instance.id)).status
      )
      .toBe("COMPLETED")
    const completed = await getInstance(request, account, org.id, instance.id)
    expect(completed.completedBy).toBe(account.id)
    expect(completed.completedAt).toBeTruthy()
    expect(completed.completedItems).toBe(1)
    expect(completed.skippedItems).toBe(1)
    // The counter, asked for by its row rather than by text that looks like it
    // (#1403). The instance detail renders the progress count and its dates as
    // sibling <dt>/<dd> pairs, so a bare getByText("2/2") also matched the
    // timestamp "12/12/2026, 12:00:00 AM" on the 12th of a month and the
    // assertion failed on the calendar instead of on the code.
    await expect(
      page.locator(
        `dt:has-text("${t("checklistInstance.details.progressTitle")}") + dd`
      )
    ).toHaveText("2/2")
    expect(
      (await getEmployee(request, account, org.id, employee.id)).status
    ).toBe("ACTIVE")

    // Asset handover: created against a plain uuid (the extras module
    // does not exist yet, D-ONB-12), completed through the UI dialog.
    const assetId = randomUUID()
    await createHandover(request, account, org.id, instance.id, assetId)
    await page.reload()
    await expect(page.locator("li", { hasText: assetId })).toBeVisible()
    await expect(
      page
        .locator("li", { hasText: assetId })
        .getByText(t("labels.assetHandoverStatuses.PENDING"))
    ).toBeVisible()
    await page
      .locator("li", { hasText: assetId })
      .getByRole("button", { name: t("actions.complete") })
      .click()
    const handoverDialog = page.getByRole("dialog")
    await handoverDialog
      .getByRole("button", {
        name: t("assetHandover.complete.submitLabel"),
      })
      .click()
    await expect(
      page
        .locator("li", { hasText: assetId })
        .getByText(t("labels.assetHandoverStatuses.HANDED_OVER"))
    ).toBeVisible()
    const handovers = (
      await listHandovers(request, account, org.id, instance.id)
    ).items
    expect(handovers).toHaveLength(1)
    expect(handovers[0]?.status).toBe("HANDED_OVER")
    expect(handovers[0]?.handedBy).toBe(account.id)

    // Review screenshots (en + ar): checklists list, instance detail.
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
        [account.accessToken, variant.locale]
      )
      await variantPage.goto(`/organization/${org.id}/hr/checklists`)
      await expect(
        variantPage.getByRole("heading", {
          name:
            variant.locale === "ar"
              ? tAr("list.checklistInstances.title")
              : t("list.checklistInstances.title"),
        })
      ).toBeVisible()
      await expect(variantPage.getByText(employeeName)).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `onboarding-checklists-list-${variant.name}`
      )
      await variantPage.goto(
        `/organization/${org.id}/hr/checklists/${instance.id}`
      )
      await expect(
        variantPage.getByRole("heading", { name: employeeName })
      ).toBeVisible()
      await expect(
        variantPage.locator("li", {
          hasText:
            variant.locale === "ar" ? "إكمال الأوراق" : "Complete paperwork",
        })
      ).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `onboarding-instance-detail-${variant.name}`
      )
      await variantPage.close()
    }

    // Reopen the completed item: the instance goes back to IN_PROGRESS
    // and completedBy is cleared.
    await page
      .locator("li", { hasText: "Complete paperwork" })
      .getByRole("button", { name: t("actions.reopen") })
      .click()
    // ConfirmDialog is a Base UI AlertDialog (role "alertdialog"), not a
    // Dialog (role "dialog") — same as the review/post dialogs above.
    const reopenDialog = page.getByRole("alertdialog", {
      name: t("checklistInstanceItem.reopen.title"),
    })
    await reopenDialog
      .getByRole("button", {
        name: t("checklistInstanceItem.reopen.submitLabel"),
      })
      .click()
    await expect
      .poll(
        async () =>
          (await getInstance(request, account, org.id, instance.id)).status
      )
      .toBe("IN_PROGRESS")
    const reopened = await getInstance(request, account, org.id, instance.id)
    expect(reopened.completedBy).toBeNull()
    expect(reopened.completedAt).toBeNull()

    // Template delete is refused while instances exist (409); a
    // template item deletes cleanly and the running instance keeps its
    // snapshot (still 2 items).
    const deleteRefused = await apiDeleteExpectError(
      request,
      `${TEMPLATES_BASE(org.id)}/${template.id}`,
      account.accessToken
    )
    expect(deleteRefused.status).toBe(409)
    expect(deleteRefused.code).toBe("HR_CHECKLIST_TEMPLATE_REFERENCED")
    await apiDelete(
      request,
      `${TEMPLATES_BASE(org.id)}/${template.id}/items/${optionalItem.id}`,
      account.accessToken
    )
    expect(
      (await listTemplateItems(request, account, org.id, template.id)).total
    ).toBe(1)
    expect(
      (await listInstanceItems(request, account, org.id, instance.id)).total
    ).toBe(2)

    // Finish the reopened item so the instance completes again, then
    // the module switches off (a COMPLETED instance does not block)
    // and back on with the data intact.
    await completeInstanceItem(
      request,
      account,
      org.id,
      instance.id,
      requiredInstanceItem!.id
    )
    await expect
      .poll(
        async () =>
          (await getInstance(request, account, org.id, instance.id)).status
      )
      .toBe("COMPLETED")
    // The instance is COMPLETED, so switching off is allowed — but
    // the module winds down before it reads as off (Q6, same as the
    // disable journey); the data survives the switch and the re-enable.
    const switchedOff = await setOnboardingModule(
      request,
      account,
      org.id,
      false
    )
    expect(switchedOff.status).toBe(200)
    expect(await getModuleState(request, account, org.id)).toBe("winding_down")
    const switchedOn = await setOnboardingModule(request, account, org.id, true)
    expect(switchedOn.status).toBe(200)
    expect(await getModuleState(request, account, org.id)).toBe("enabled")
    expect(
      (await getInstance(request, account, org.id, instance.id)).status
    ).toBe("COMPLETED")
  })

  test("with hr_onboarding disabled the lists render empty and create is refused", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)

    const employee = await createEmployee(request, account, org.id)
    const template = await createTemplate(request, account, org.id)

    // The module switches off cleanly (no open instances, no draft
    // settlements), so the journey below proves the disabled state
    // itself rather than depending on another spec's org. A module
    // that was live winds down before it reads as off (Q6 — the
    // organization-module int test asserts winding_down on switch-off,
    // and the recruitment journey notes the same); winding_down is
    // not effective, so writes are refused below.
    const switchedOff = await setOnboardingModule(
      request,
      account,
      org.id,
      false
    )
    expect(switchedOff.status).toBe(200)
    expect(await getModuleState(request, account, org.id)).toBe("winding_down")

    await page.goto(`/organization/${org.id}/hr/checklists`)
    await expect(
      page.getByRole("heading", { name: t("list.checklistInstances.title") })
    ).toBeVisible()
    // Reads are not gated by the module, so the list renders empty; the
    // sidebar (server-driven) must not offer Checklists while it is locked.
    await page.waitForLoadState("networkidle")
    await expect(
      page.getByRole("link", {
        name: t("list.checklistInstances.title"),
        exact: true,
      })
    ).toHaveCount(0)
    await expect(
      page.getByText(t("checklistInstance.empty.title")).first()
    ).toBeVisible()

    // Create is attempted as the owner; the server rejects it. Both
    // the template and employee fields are async comboboxes, not text
    // inputs (#1340): each is picked by name (leave precedent — the
    // popup renders in a Base UI portal on document.body, outside the
    // dialog, so the options are scoped to the page).
    await page.getByRole("button", { name: t("actions.create") }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel(t("fields.template.label")).click()
    await page.getByRole("option", { name: template.nameEn }).first().click()
    await dialog.getByLabel(t("fields.employee.label")).click()
    await page
      .getByRole("option", {
        name: `${employee.firstNameEn} ${employee.lastNameEn}`,
      })
      .first()
      .click()
    await dialog
      .getByRole("button", { name: t("checklistInstance.create.submitLabel") })
      .click()
    await expect(dialog.getByRole("alert")).toContainText(
      t("errors.HR_ONBOARDING_MODULE_DISABLED")
    )

    // Nothing was created, through the UI or the API.
    await expect
      .poll(async () => (await listInstances(request, account, org.id)).total)
      .toBe(0)
    const refused = await apiPostExpectError(
      request,
      INSTANCES_BASE(org.id),
      { templateId: template.id, employeeId: employee.id },
      account.accessToken
    )
    expect(refused.status).toBe(403)
    expect(refused.code).toBe("HR_ONBOARDING_MODULE_DISABLED")

    // The settlements list renders empty too, and re-enabling restores
    // the exact prior state (the template is still there).
    await page.goto(`/organization/${org.id}/hr/settlements`)
    await expect(
      page.getByRole("heading", { name: t("list.finalSettlements.title") })
    ).toBeVisible()
    await expect(
      page.getByText(t("finalSettlement.empty.title")).first()
    ).toBeVisible()
    const switchedOn = await setOnboardingModule(request, account, org.id, true)
    expect(switchedOn.status).toBe(200)
    expect(await getModuleState(request, account, org.id)).toBe("enabled")
    await page.reload()
    await expect(
      page.getByRole("link", {
        name: t("list.checklistInstances.title"),
        exact: true,
      })
    ).toHaveCount(1)
  })

  // #1432 phase split: the settlement journey used to run lines →
  // totals → review → approve → post-refused in one test. It measured
  // 61.9s in a green full-matrix run and passed the 90s suite default
  // on a busy shard, so PR #1449 gave it a 180s budget as a stopgap.
  // It is now two phase tests, each arranging its own org (the
  // order-independence rule at the top of this file), so neither
  // needs an explicit budget: phase 1 proves the draft worksheet
  // (lines, totals, unrecovered balance, list/detail rendering) and
  // phase 2 proves review → approve → post-refused from the same
  // unrecovered state, arranged directly by
  // `arrangeUnrecoveredSettlement`. No assertion from the single
  // journey is dropped; the approver invite moves to phase 2, the
  // only phase that approves.
  test("settlement journey phase 1: draft lines → totals → unrecovered balance", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)

    const employee = await createEmployee(request, account, org.id)
    await activateEmployee(request, account, org.id, employee.id)
    const employeeName = `${employee.firstNameEn} ${employee.lastNameEn}`

    // A DRAFT settlement is preparable while the employee is ACTIVE;
    // review needs them TERMINATED.
    const settlement = await createSettlement(
      request,
      account,
      org.id,
      employee.id
    )
    expect(settlement.status).toBe("DRAFT")

    // D-ONB-15 / canDisable: a draft settlement blocks switching the
    // module off.
    const blocked = await apiPutExpectError(
      request,
      `${MODULE_SWITCH_BASE(org.id)}/hr_onboarding`,
      { enabled: false },
      account.accessToken
    )
    expect(blocked.status).toBe(409)
    expect(blocked.code).toBe("MODULE_IN_USE")
    expect(
      (blocked.body as { blockers?: { code?: string }[] }).blockers?.some(
        (b) => b.code === "HR_ONBOARDING_HAS_DRAFT_SETTLEMENTS"
      )
    ).toBe(true)

    // AC2: lines are proposals (D-ONB-1) with reviewer-entered amounts
    // (D-ONB-3 — no auto-valuation). Hand-calculated: earnings
    // 50000 + 25000 = 75000, recoveries 10000, net 65000,
    // unrecovered 0.
    await createSettlementLine(request, account, org.id, settlement.id, {
      kind: "SALARY_TO_DATE",
      label: "Salary to date",
      amountMinor: "50000",
    })
    const bonusLine = await createSettlementLine(
      request,
      account,
      org.id,
      settlement.id,
      {
        kind: "OTHER_EARNING",
        label: "Performance bonus",
        amountMinor: "25000",
      }
    )
    const loanLine = await createSettlementLine(
      request,
      account,
      org.id,
      settlement.id,
      {
        kind: "LOAN_RECOVERY",
        label: "Loan recovery",
        amountMinor: "-10000",
      }
    )
    // The sign rule refuses a recovery kind with a positive amount.
    const signRefused = await apiPostExpectError(
      request,
      `${SETTLEMENTS_BASE(org.id)}/${settlement.id}/lines`,
      {
        kind: "LOAN_RECOVERY",
        label: "Bad loan line",
        amountMinor: "100",
        sourceType: "MANUAL",
      },
      account.accessToken
    )
    expect(signRefused.status).toBe(409)
    expect(signRefused.code).toBe("HR_FINAL_SETTLEMENT_LINE_INVALID_STATE")

    const totals = await getSettlement(request, account, org.id, settlement.id)
    expect(totals.totalEarningsMinor).toBe("75000")
    expect(totals.totalRecoveriesMinor).toBe("10000")
    expect(totals.netMinor).toBe("65000")
    expect(totals.unrecoveredMinor).toBe("0")
    expect(totals.lines).toHaveLength(3)

    // Line update recomputes the totals; line delete removes the
    // recovery; then a larger recovery leaves an unrecovered balance
    // (AC3 setup: net -10000, unrecovered 10000).
    await updateSettlementLine(
      request,
      account,
      org.id,
      settlement.id,
      bonusLine.id,
      {
        amountMinor: "30000",
      }
    )
    const afterUpdate = await getSettlement(
      request,
      account,
      org.id,
      settlement.id
    )
    expect(afterUpdate.totalEarningsMinor).toBe("80000")
    expect(afterUpdate.netMinor).toBe("70000")
    await deleteSettlementLine(
      request,
      account,
      org.id,
      settlement.id,
      loanLine.id
    )
    const afterDelete = await getSettlement(
      request,
      account,
      org.id,
      settlement.id
    )
    expect(afterDelete.totalRecoveriesMinor).toBe("0")
    expect(afterDelete.netMinor).toBe("80000")
    await createSettlementLine(request, account, org.id, settlement.id, {
      kind: "LOAN_RECOVERY",
      label: "Loan recovery",
      amountMinor: "-90000",
    })
    const unrecovered = await getSettlement(
      request,
      account,
      org.id,
      settlement.id
    )
    expect(unrecovered.totalEarningsMinor).toBe("80000")
    expect(unrecovered.totalRecoveriesMinor).toBe("90000")
    expect(unrecovered.netMinor).toBe("-10000")
    expect(unrecovered.unrecoveredMinor).toBe("10000")

    // The settlements list and the worksheet show the settlement and
    // its lines; the list row carries the masked-aware totals.
    await page.goto(`/organization/${org.id}/hr/settlements`)
    await expect(
      page.getByRole("heading", { name: t("list.finalSettlements.title") })
    ).toBeVisible()
    await expect(page.getByText(employeeName)).toBeVisible()
    await page.goto(`/organization/${org.id}/hr/settlements/${settlement.id}`)
    await expect(
      page.getByRole("heading", { name: employeeName })
    ).toBeVisible()
    // A line row renders both its label and its kind label, so the
    // label text matches twice per row — scope to the row, not the text.
    await expect(
      page.locator("li", { hasText: "Salary to date" })
    ).toBeVisible()
    await expect(
      page.locator("li", { hasText: "Performance bonus" })
    ).toBeVisible()
    await expect(page.locator("li", { hasText: "Loan recovery" })).toBeVisible()
    await expect(
      page.locator(
        `dt:has-text("${t("finalSettlement.details.statusTitle")}") + dd`
      )
    ).toHaveText(t("labels.finalSettlementStatuses.DRAFT"))
  })

  test("settlement journey phase 2: review → approve → post refused", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)

    const employee = await createEmployee(request, account, org.id)
    await activateEmployee(request, account, org.id, employee.id)
    const employeeName = `${employee.firstNameEn} ${employee.lastNameEn}`

    // A second member approves: the creator (owner) can never approve
    // their own settlement (H12).
    const approver = await inviteSettlementApprover(request, account, org.id)

    // The unrecovered state phase 1 ends in, arranged directly:
    // earnings 80000, recoveries 90000, net -10000, unrecovered 10000.
    const { settlement, salaryLine } = await arrangeUnrecoveredSettlement(
      request,
      account,
      org.id,
      employee.id
    )
    expect(settlement.status).toBe("DRAFT")

    await page.goto(`/organization/${org.id}/hr/settlements/${settlement.id}`)
    await expect(
      page.getByRole("heading", { name: employeeName })
    ).toBeVisible()

    // Terminate the employee (a separate permissioned action, R4),
    // then review through the UI dialog.
    await terminateEmployee(request, account, org.id, employee.id, "E2E leaver")
    await page.getByRole("button", { name: t("actions.review") }).click()
    // ConfirmDialog is a Base UI AlertDialog (role "alertdialog"), not a
    // Dialog (role "dialog"): getByRole("dialog") never matches it, so
    // the confirm click timed out (leave journey precedent, Web e2e job
    // 144297502841). Scope by the dialog title so the button is found.
    const reviewDialog = page.getByRole("alertdialog", {
      name: t("finalSettlement.review.title"),
    })
    await reviewDialog
      .getByRole("button", { name: t("finalSettlement.review.submitLabel") })
      .click()
    await expect
      .poll(
        async () =>
          (await getSettlement(request, account, org.id, settlement.id)).status
      )
      .toBe("REVIEWED")

    // Lines freeze once the settlement leaves DRAFT.
    const frozen = await apiPatchExpectError(
      request,
      `${SETTLEMENTS_BASE(org.id)}/${settlement.id}/lines/${salaryLine.id}`,
      { amountMinor: "1" },
      account.accessToken
    )
    expect(frozen.status).toBe(409)
    expect(frozen.code).toBe("HR_FINAL_SETTLEMENT_LINE_INVALID_STATE")

    // H12: the creator cannot approve their own settlement (403).
    const selfApproval = await apiPostExpectError(
      request,
      `${SETTLEMENTS_BASE(org.id)}/${settlement.id}/approve`,
      {},
      account.accessToken
    )
    expect(selfApproval.status).toBe(403)
    expect(selfApproval.code).toBe("HR_FINAL_SETTLEMENT_FORBIDDEN")

    // AC3: the approver cannot approve without a note while an
    // unrecovered balance remains (422).
    const noteRequired = await apiPostExpectError(
      request,
      `${SETTLEMENTS_BASE(org.id)}/${settlement.id}/approve`,
      {},
      approver.accessToken
    )
    expect(noteRequired.status).toBe(422)
    expect(noteRequired.code).toBe("HR_FINAL_SETTLEMENT_APPROVAL_NOTE_REQUIRED")

    // The approver approves through the UI dialog, with the note.
    const approverPage = await pageAs(page, approver)
    await approverPage.goto(
      `/organization/${org.id}/hr/settlements/${settlement.id}`
    )
    await expect(
      approverPage.getByRole("heading", { name: employeeName })
    ).toBeVisible()
    // The approver's sidebar carries an "Approve" menu button, so
    // the bare button locator resolves to two elements (strict-mode
    // violation); scope to <main>, which holds the details actions.
    await approverPage
      .getByRole("main")
      .getByRole("button", { name: t("actions.approve") })
      .click()
    const approveDialog = approverPage.getByRole("dialog")
    await approveDialog
      .getByLabel(t("fields.approvalNote.label"))
      .fill("E2E approval note — unrecovered balance accepted")
    await approveDialog
      .getByRole("button", { name: t("finalSettlement.approve.submitLabel") })
      .click()
    await expect
      .poll(
        async () =>
          (await getSettlement(request, account, org.id, settlement.id)).status
      )
      .toBe("APPROVED")
    await approverPage.close()

    // Review screenshots (en + ar): settlements list, settlement detail.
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
        [account.accessToken, variant.locale]
      )
      await variantPage.goto(`/organization/${org.id}/hr/settlements`)
      await expect(
        variantPage.getByRole("heading", {
          name:
            variant.locale === "ar"
              ? tAr("list.finalSettlements.title")
              : t("list.finalSettlements.title"),
        })
      ).toBeVisible()
      await expect(variantPage.getByText(employeeName)).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `onboarding-settlements-list-${variant.name}`
      )
      await variantPage.goto(
        `/organization/${org.id}/hr/settlements/${settlement.id}`
      )
      await expect(
        variantPage.getByRole("heading", { name: employeeName })
      ).toBeVisible()
      await expect(
        variantPage.locator("li", { hasText: "Salary to date" })
      ).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `onboarding-settlement-detail-${variant.name}`
      )
      await variantPage.close()
    }

    // D-ONB-2: posting refuses until the accounting owner lands
    // SALARIES_PAYABLE + the final_settlement event — the button is
    // offered so the refusal is visible, never an accounting call.
    // The variant screenshot loop leaves i18nextLng=ar in the
    // shared localStorage (its last variant is Arabic); reset it so
    // the reload renders in English and the English copy below
    // matches (the Arabic button reads "ترحيل", not "Post").
    await page.evaluate(() => localStorage.setItem("i18nextLng", "en"))
    await page.reload()
    await page.getByRole("button", { name: t("actions.post") }).click()
    // ConfirmDialog is a Base UI AlertDialog (role "alertdialog"), not a
    // Dialog (role "dialog") — same as the review dialog above.
    const postDialog = page.getByRole("alertdialog", {
      name: t("finalSettlement.post.title"),
    })
    await postDialog
      .getByRole("button", { name: t("finalSettlement.post.submitLabel") })
      .click()
    // The refusal is shown as the post dialog's description: a modal
    // AlertDialog hides the page behind it from the accessibility
    // tree while open, so `page.getByRole("alert")` finds nothing
    // (leave journey precedent). The dialog shows the server's
    // message, which is the locale string without its trailing full
    // stop, so match the shared stem instead of the full string.
    const refusal = t("errors.HR_FINAL_SETTLEMENT_POSTING_UNAVAILABLE").replace(
      /\.$/,
      ""
    )
    await expect(postDialog.getByText(refusal)).toBeVisible()
    expect(
      (await getSettlement(request, account, org.id, settlement.id)).status
    ).toBe("APPROVED")

    // An APPROVED settlement does not block switching off; the data
    // survives the switch and the re-enable. The module winds down
    // before it reads as off (Q6, same as the disable journey).
    const switchedOff = await setOnboardingModule(
      request,
      account,
      org.id,
      false
    )
    expect(switchedOff.status).toBe(200)
    expect(await getModuleState(request, account, org.id)).toBe("winding_down")
    const switchedOn = await setOnboardingModule(request, account, org.id, true)
    expect(switchedOn.status).toBe(200)
    expect(
      (await getSettlement(request, account, org.id, settlement.id)).status
    ).toBe("APPROVED")
  })

  test("amounts are masked without read_sensitive", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)

    const employee = await createEmployee(request, account, org.id)
    const employeeName = `${employee.firstNameEn} ${employee.lastNameEn}`
    const settlement = await createSettlement(
      request,
      account,
      org.id,
      employee.id
    )
    await createSettlementLine(request, account, org.id, settlement.id, {
      kind: "SALARY_TO_DATE",
      label: "Salary to date",
      amountMinor: "50000",
    })

    // The owner sees the amounts; the member (list/read, no
    // read_sensitive) sees nulls on both the list and the detail DTOs
    // (H7), while the lines themselves stay visible.
    const ownerDetail = await getSettlement(
      request,
      account,
      org.id,
      settlement.id
    )
    expect(ownerDetail.totalEarningsMinor).toBe("50000")
    expect(ownerDetail.netMinor).toBe("50000")

    const member = await inviteMemberWithGrants(
      request,
      account,
      org.id,
      [
        { resource: "hr_final_settlement", action: "list" },
        { resource: "hr_final_settlement", action: "read" },
        { resource: "employee", action: "list" },
        { resource: "employee", action: "read" },
        // #464: the member is not linked to an employee row, so
        // without scope_all they resolve own-unlinked and cannot
        // create/read rows for the journey employee; this member
        // acts org-wide in these journeys.
        { resource: "hr_scope", action: "scope_all" },
      ],
      "Settlement-viewer"
    )
    const memberDetail = await getSettlement(
      request,
      member,
      org.id,
      settlement.id
    )
    expect(memberDetail.totalEarningsMinor).toBeNull()
    expect(memberDetail.totalRecoveriesMinor).toBeNull()
    expect(memberDetail.netMinor).toBeNull()
    expect(memberDetail.unrecoveredMinor).toBeNull()
    expect(memberDetail.lines).toHaveLength(1)
    // #464/G1: line amounts mask without read_sensitive too; the
    // previous "50000" here was the pre-#464 line-amount leak.
    expect(memberDetail.lines?.[0]?.amountMinor).toBeNull()
    const memberList = await listSettlements(request, member, org.id)
    expect(memberList.items[0]?.totalEarningsMinor).toBeNull()
    expect(memberList.items[0]?.netMinor).toBeNull()

    // The member's worksheet says the amounts are hidden, shows the
    // line, and offers no review / approve / post / create actions.
    const memberPage = await pageAs(page, member)
    await memberPage.goto(
      `/organization/${org.id}/hr/settlements/${settlement.id}`
    )
    await expect(
      memberPage.getByRole("heading", { name: employeeName })
    ).toBeVisible()
    await expect(
      memberPage.getByText(t("finalSettlement.details.amountsMasked"))
    ).toBeVisible()
    await expect(
      memberPage.locator("li", { hasText: "Salary to date" })
    ).toBeVisible()
    await expect(
      memberPage.getByRole("button", { name: t("actions.review") })
    ).toHaveCount(0)
    await expect(
      memberPage.getByRole("button", { name: t("actions.approve") })
    ).toHaveCount(0)
    await expect(
      memberPage.getByRole("button", { name: t("actions.post") })
    ).toHaveCount(0)
    await expect(
      memberPage.getByRole("button", { name: t("actions.create") })
    ).toHaveCount(0)
    await memberPage.close()
  })
})

// #1176: a failed submit shows the module's own copy, so the Arabic UI shows
// Arabic. The variant submits the form untouched, which is how a user meets
// these messages: before #1176 those fields answered with zod's English
// defaults.
const validationVariants = [
  {
    name: "en-light-desktop",
    locale: "en",
    theme: "light",
    viewport: { width: 1280, height: 720 },
  },
  {
    name: "ar-rtl-light-desktop",
    locale: "ar",
    theme: "light",
    viewport: { width: 1280, height: 720 },
  },
  {
    name: "ar-rtl-dark-mobile",
    locale: "ar",
    theme: "dark",
    viewport: { width: 390, height: 844 },
  },
] as const

for (const v of validationVariants) {
  const localeCopy = copyLocale("onboarding", v.locale)

  test.describe(`hr onboarding validation, ${v.name}`, () => {
    test("an empty form shows the localized messages", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      await enableHrModulesForE2E(org.id)

      const variantPage = await page.context().newPage()
      await variantPage.setViewportSize(v.viewport)
      await variantPage.addInitScript(
        ([token, locale, theme]) => {
          localStorage.setItem("accessToken", token)
          localStorage.setItem("i18nextLng", locale)
          localStorage.setItem("theme", theme)
        },
        [account.accessToken, v.locale, v.theme]
      )

      await variantPage.goto(`/organization/${org.id}/hr/checklists`)
      const createButton = variantPage.getByRole("button", {
        name: localeCopy("actions.create"),
      })
      await expect(createButton).toBeVisible()
      await createButton.click()

      const dialog = variantPage.getByRole("dialog")
      await expect(dialog).toBeVisible()
      await dialog
        .getByRole("button", {
          name: localeCopy("checklistInstance.create.submitLabel"),
        })
        .click()

      await expect(
        dialog.getByText(localeCopy("validation.templateRequired"))
      ).toBeVisible()
      await expect(
        dialog.getByText(localeCopy("validation.employeeRequired"))
      ).toBeVisible()
      await snap(variantPage, testInfo, `hr-onboarding-validation-${v.name}`)
      await variantPage.close()
    })
  })
}

import AxeBuilder from "@axe-core/playwright"
import type { APIRequestContext } from "@playwright/test"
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

const t = copy("org-structure")
const tAr = copyLocale("org-structure", "ar")

// `copy()` returns the raw locale string; interpolate `{var}` placeholders
// here (the app does it through i18next-icu, the spec does it by hand).
function fmt(key: string, vars: Record<string, string | number>): string {
  let out = t(key)
  for (const [name, value] of Object.entries(vars)) {
    out = out.replace(`{${name}}`, String(value))
  }
  return out
}

// Org-structure API helpers, kept in this spec until they are needed by a
// second spec (then move them into `support/api.ts`, mirroring
// `createLead` / `listLeads`). Paths mirror the employee helpers: the
// mount prefix plus the route path
// `/organizations/{orgId}/hr/departments` (etc.).
//
// The server mounts org-structure at `/orgStructure` (backend
// `apps/server/src/api/routes.ts`: `app.route("/orgStructure", ...)`).
const ORG_STRUCTURE_MOUNT = "/orgStructure"

const DEPARTMENT_BASE = (orgId: string) =>
  `${ORG_STRUCTURE_MOUNT}/organizations/${orgId}/hr/departments`
const POSITION_BASE = (orgId: string) =>
  `${ORG_STRUCTURE_MOUNT}/organizations/${orgId}/hr/positions`
const BRANCH_BASE = (orgId: string) =>
  `${ORG_STRUCTURE_MOUNT}/organizations/${orgId}/hr/branches`
const GRADE_BASE = (orgId: string) =>
  `${ORG_STRUCTURE_MOUNT}/organizations/${orgId}/hr/grades`
const ORG_CHART_PATH = (orgId: string) =>
  `${ORG_STRUCTURE_MOUNT}/organizations/${orgId}/hr/org-chart`

// Backend codes are client-supplied (1–32 chars); default one when the
// caller does not pass it, so arrange helpers never send a code-less
// create (the backend refuses it with 422).
const codeFor = (prefix: string) => `${prefix}-${uniqueId()}`.slice(0, 32)

const withCode = <T extends { code?: string }>(
  data: T,
  prefix: string
): T & { code: string } => {
  const { code, ...rest } = data
  return { ...rest, code: code ?? codeFor(prefix) } as T & { code: string }
}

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

export interface DepartmentListItem {
  id: string
  orgId: string
  code: string
  nameEn: string
  nameAr: string
  parentId: string | null
  headEmployeeId: string | null
  status: string
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface PositionListItem {
  id: string
  orgId: string
  code: string
  titleEn: string
  titleAr: string
  departmentId: string | null
  gradeId: string | null
  headcountPlanned: number | null
  vacancyCount: number | null
  headcountExceeded: boolean
  status: string
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface BranchListItem {
  id: string
  orgId: string
  code: string
  name: string
  address: string | null
  status: string
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface GradeListItem {
  id: string
  orgId: string
  code: string
  name: string
  rank: number
  status: string
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

async function listDepartments(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{ items: DepartmentListItem[]; total: number }> {
  return apiGet<{ items: DepartmentListItem[]; total: number }>(
    request,
    DEPARTMENT_BASE(orgId),
    account.accessToken
  )
}

async function createDepartment(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: {
    code?: string
    nameEn: string
    nameAr: string
    parentId?: string | null
    headEmployeeId?: string | null
  }
): Promise<DepartmentListItem> {
  return apiPost<DepartmentListItem>(
    request,
    DEPARTMENT_BASE(orgId),
    withCode(data, "DEPT"),
    account.accessToken
  )
}

async function listPositions(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{ items: PositionListItem[]; total: number }> {
  return apiGet<{ items: PositionListItem[]; total: number }>(
    request,
    POSITION_BASE(orgId),
    account.accessToken
  )
}

async function createPosition(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: {
    code?: string
    titleEn: string
    titleAr: string
    departmentId: string
    gradeId?: string | null
    headcountPlanned: number
  }
): Promise<PositionListItem> {
  return apiPost<PositionListItem>(
    request,
    POSITION_BASE(orgId),
    withCode(data, "POS"),
    account.accessToken
  )
}

async function createBranch(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: { code?: string; name: string; address?: string | null }
): Promise<BranchListItem> {
  return apiPost<BranchListItem>(
    request,
    BRANCH_BASE(orgId),
    withCode(data, "BR"),
    account.accessToken
  )
}

async function listBranches(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{ items: BranchListItem[]; total: number }> {
  return apiGet<{ items: BranchListItem[]; total: number }>(
    request,
    BRANCH_BASE(orgId),
    account.accessToken
  )
}

async function createGrade(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: {
    code?: string
    name: string
    rank: number
    salaryBandMin?: number | null
    salaryBandMax?: number | null
  }
): Promise<GradeListItem> {
  return apiPost<GradeListItem>(
    request,
    GRADE_BASE(orgId),
    withCode(data, "GR"),
    account.accessToken
  )
}

async function listGrades(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{ items: GradeListItem[]; total: number }> {
  return apiGet<{ items: GradeListItem[]; total: number }>(
    request,
    GRADE_BASE(orgId),
    account.accessToken
  )
}

export interface OrgChartEmployeeNode {
  id: string
  code: string
  name: string
  positionId: string | null
  positionTitle: string | null
  managerId: string | null
  reports: OrgChartEmployeeNode[]
}

export interface OrgChartDepartmentNode {
  id: string
  code: string
  nameEn: string
  nameAr: string
  headEmployee: { id: string; name: string } | null
  children: OrgChartDepartmentNode[]
  employees: OrgChartEmployeeNode[]
}

export interface OrgChartData {
  departments: OrgChartDepartmentNode[]
  unassignedEmployees: OrgChartEmployeeNode[]
  depth: number
  depthCap: number
  truncated: boolean
}

async function getOrgChart(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<OrgChartData> {
  return apiGet<OrgChartData>(
    request,
    ORG_CHART_PATH(orgId),
    account.accessToken
  )
}

/** Every employee name in a chart, wherever it sits in the tree. */
function chartEmployeeNames(chart: OrgChartData): string[] {
  const names: string[] = []
  const walkEmployees = (list: OrgChartEmployeeNode[]) => {
    for (const employee of list) {
      names.push(employee.name)
      walkEmployees(employee.reports)
    }
  }
  const walkDepartments = (list: OrgChartDepartmentNode[]) => {
    for (const department of list) {
      walkEmployees(department.employees)
      walkDepartments(department.children)
    }
  }
  walkDepartments(chart.departments)
  walkEmployees(chart.unassignedEmployees)
  return names
}

/** Minimal employee arrange (same shape as the hr-employee spec). */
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
    departmentId?: string | null
    positionId?: string | null
    managerId?: string | null
  }
): Promise<{ id: string; firstNameEn: string; lastNameEn: string }> {
  return apiPost<{ id: string; firstNameEn: string; lastNameEn: string }>(
    request,
    `/employee/organizations/${orgId}/hr/employees`,
    data,
    account.accessToken
  )
}

// The e2e default plan includes HR (apps/server/src/api/test-support/database.ts), so the
// module-disabled journey switches `hr_core` off itself instead of inheriting an organization
// whose plan lacks it; every arrange below still answers 403 with a per-resource code
// (HR_DEPARTMENT_MODULE_DISABLED for departments, HR_POSITION_MODULE_DISABLED,
// HR_BRANCH_MODULE_DISABLED, HR_GRADE_MODULE_DISABLED — there is no single
// HR_ORG_STRUCTURE_MODULE_DISABLED). The rest are `test.fixme` on their own arrange, not on
// entitlement.

test.describe("hr org structure (real browser, real API, real database)", () => {
  test("with HR disabled the sidebar has no Departments entry, the list is empty, and create is rejected", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await switchModuleOff(request, account, org.id, "hr_core")

    await page.goto(`/organization/${org.id}/hr/departments`)
    await expect(
      page.getByRole("heading", { name: t("department.list.title") })
    ).toBeVisible()
    await page.waitForLoadState("networkidle")
    await expect(
      page.getByRole("link", {
        name: t("department.list.title"),
        exact: true,
      })
    ).toHaveCount(0)
    // The shared DataTable renders the empty state twice (desktop table +
    // `md:hidden` mobile block); exactly one is visible per viewport.
    await expect(
      page.getByText(t("department.empty.title")).first()
    ).toBeVisible()

    // Create is attempted as the owner; the server rejects it.
    await page.getByRole("button", { name: t("actions.create") }).click()
    const dialog = page.getByRole("dialog")
    await dialog
      .getByLabel(t("fields.code.label"))
      .fill(`E2E-${uniqueId()}`.slice(0, 32))
    await dialog.getByLabel(t("fields.nameEn.label")).fill(`E2E ${uniqueId()}`)
    await dialog.getByLabel(t("fields.nameAr.label")).fill("قسم اختبار")
    await dialog
      .getByRole("button", { name: t("department.create.submitLabel") })
      .click()
    await expect(dialog.getByRole("alert")).toContainText(
      t("errors.HR_DEPARTMENT_MODULE_DISABLED")
    )

    // Nothing was created.
    await expect
      .poll(async () => (await listDepartments(request, account, org.id)).total)
      .toBe(0)
  })

  test.fixme("department journey: create → list → tree → detail → edit → deactivate", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const parentName = `E2E Parent ${uniqueId()}`
    const parent = await createDepartment(request, account, org.id, {
      nameEn: parentName,
      nameAr: "قسم رئيسي",
    })
    const childName = `E2E Child ${uniqueId()}`
    await createDepartment(request, account, org.id, {
      nameEn: childName,
      nameAr: "قسم فرعي",
      parentId: parent.id,
    })

    // List shows both departments.
    await page.goto(`/organization/${org.id}/hr/departments`)
    await expect(page.getByText(parentName)).toBeVisible()
    await expect(page.getByText(childName)).toBeVisible()

    // Tree view nests the child under the parent.
    await page
      .getByRole("button", { name: t("department.list.viewToggle.tree") })
      .click()
    const tree = page.getByRole("tree")
    await expect(tree.getByText(parentName)).toBeVisible()
    await expect(tree.getByText(childName)).toBeVisible()

    // Back to the table, open the detail, edit the name.
    await page
      .getByRole("button", { name: t("department.list.viewToggle.table") })
      .click()
    await page.getByText(childName).click()
    await expect(page.getByRole("heading", { name: childName })).toBeVisible()
    await expect(page.getByText(parentName)).toBeVisible()
    await page.getByRole("button", { name: t("actions.edit") }).click()
    const editDialog = page.getByRole("dialog")
    await editDialog
      .getByLabel(t("fields.nameEn.label"))
      .fill(`${childName} Edited`)
    await editDialog
      .getByRole("button", { name: t("department.update.submitLabel") })
      .click()
    await expect(
      page.getByRole("heading", { name: `${childName} Edited` })
    ).toBeVisible()

    // Deactivate from the detail page.
    await page.getByRole("button", { name: t("actions.deactivate") }).click()
    await expect(page.getByText(t("labels.statuses.INACTIVE"))).toBeVisible()

    // Side effects verified through the API, not the UI.
    await expect
      .poll(async () =>
        (await listDepartments(request, account, org.id)).items.find(
          (item) => item.id === parent.id
        )
      )
      .toMatchObject({ status: "ACTIVE", nameEn: parentName })
  })

  test.fixme("department journey rejects a parent cycle", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const parent = await createDepartment(request, account, org.id, {
      nameEn: `E2E Parent ${uniqueId()}`,
      nameAr: "قسم رئيسي",
    })
    const child = await createDepartment(request, account, org.id, {
      nameEn: `E2E Child ${uniqueId()}`,
      nameAr: "قسم فرعي",
      parentId: parent.id,
    })

    // Setting the parent's parent to its own child must be refused.
    await expect(
      apiPatch(
        request,
        `${DEPARTMENT_BASE(org.id)}/${parent.id}`,
        { parentId: child.id },
        account.accessToken
      )
    ).rejects.toThrow()
    await page.goto(`/organization/${org.id}/hr/departments/${parent.id}`)
    await expect(
      page.getByRole("heading", { name: parent.nameEn })
    ).toBeVisible()
  })

  test.fixme("position journey: create → list with vacancy → detail → edit", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const department = await createDepartment(request, account, org.id, {
      nameEn: `E2E Dept ${uniqueId()}`,
      nameAr: "قسم اختبار",
    })
    const grade = await createGrade(request, account, org.id, {
      name: `E2E Grade ${uniqueId()}`,
      rank: 1,
      salaryBandMin: 100000,
      salaryBandMax: 200000,
    })
    const titleEn = `E2E Position ${uniqueId()}`
    const position = await createPosition(request, account, org.id, {
      titleEn,
      titleAr: "منصب اختبار",
      departmentId: department.id,
      gradeId: grade.id,
      headcountPlanned: 2,
    })

    // List shows the position with 2 of 2 vacancies (no employees yet).
    await page.goto(`/organization/${org.id}/hr/positions`)
    await expect(page.getByText(titleEn)).toBeVisible()
    await expect(
      page.getByText(
        fmt("position.table.vacancyLabel", { vacancy: 2, planned: 2 })
      )
    ).toBeVisible()
    await page.getByText(titleEn).click()

    // Detail shows the department, grade and vacancy.
    await expect(page.getByRole("heading", { name: titleEn })).toBeVisible()
    await expect(page.getByText(department.nameEn)).toBeVisible()
    await expect(page.getByText(grade.name)).toBeVisible()

    // Edit the planned headcount in the UI.
    await page.getByRole("button", { name: t("actions.edit") }).click()
    const editDialog = page.getByRole("dialog")
    await editDialog.getByLabel(t("fields.headcountPlanned.label")).fill("3")
    await editDialog
      .getByRole("button", { name: t("position.update.submitLabel") })
      .click()
    await expect(
      page.getByText(
        fmt("position.table.vacancyLabel", { vacancy: 3, planned: 3 })
      )
    ).toBeVisible()

    // Side effects verified through the API, not the UI.
    await expect
      .poll(async () =>
        (await listPositions(request, account, org.id)).items.find(
          (item) => item.id === position.id
        )
      )
      .toMatchObject({
        headcountPlanned: 3,
        vacancyCount: 3,
        headcountExceeded: false,
      })
  })

  test.fixme("position journey warns when headcount is exceeded", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const department = await createDepartment(request, account, org.id, {
      nameEn: `E2E Dept ${uniqueId()}`,
      nameAr: "قسم اختبار",
    })
    const position = await createPosition(request, account, org.id, {
      titleEn: `E2E Position ${uniqueId()}`,
      titleAr: "منصب اختبار",
      departmentId: department.id,
      headcountPlanned: 1,
    })
    // Two ACTIVE employees in a position planned for one: hiring is not
    // blocked, the list warns instead (SPEC R3). Employee create accepts
    // positionId (employee CreateEmployeeSchema, plain uuid soft reference),
    // so the arrange assigns both employees to the position.
    await createEmployee(request, account, org.id, {
      firstNameEn: `E2E ${uniqueId()}`,
      lastNameEn: "One",
      firstNameAr: "موظف",
      lastNameAr: "واحد",
      hireDate: "2026-01-05",
      departmentId: department.id,
      positionId: position.id,
    })
    await createEmployee(request, account, org.id, {
      firstNameEn: `E2E ${uniqueId()}`,
      lastNameEn: "Two",
      firstNameAr: "موظف",
      lastNameAr: "اثنان",
      hireDate: "2026-01-05",
      departmentId: department.id,
      positionId: position.id,
    })

    await page.goto(`/organization/${org.id}/hr/positions`)
    await expect(page.getByText(position.titleEn)).toBeVisible()
    await expect(
      page.getByText(t("position.table.vacancyExceeded"))
    ).toBeVisible()
    await expect
      .poll(async () =>
        (await listPositions(request, account, org.id)).items.find(
          (item) => item.id === position.id
        )
      )
      .toMatchObject({
        headcountPlanned: 1,
        vacancyCount: 0,
        headcountExceeded: true,
      })
  })

  test.fixme("branch journey: create → branches tab → edit → delete", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const branchName = `E2E Branch ${uniqueId()}`
    await createBranch(request, account, org.id, {
      name: branchName,
      address: "12 Nile St, Cairo",
    })

    // Branches live as a tab inside the Departments screen, not a route.
    await page.goto(`/organization/${org.id}/hr/departments`)
    await page
      .getByRole("tab", { name: t("department.list.resourceTabs.branches") })
      .click()
    await expect(page.getByText(branchName)).toBeVisible()
    await expect(page.getByText("12 Nile St, Cairo")).toBeVisible()
    await expect(page).toHaveURL(/\/hr\/departments$/)

    // Edit the address in the UI through the row actions menu.
    await page
      .getByRole("button", {
        name: fmt("branch.table.actionsFor", { name: branchName }),
      })
      .click()
    await page.getByRole("menuitem", { name: t("actions.edit") }).click()
    const editDialog = page.getByRole("dialog")
    await editDialog.getByLabel(t("fields.address.label")).fill("New address")
    await editDialog
      .getByRole("button", { name: t("branch.update.submitLabel") })
      .click()
    await expect(page.getByText("New address")).toBeVisible()
    await expect
      .poll(async () => (await listBranches(request, account, org.id)).total)
      .toBe(1)
  })

  test.fixme("grade journey: create → grades tab → salary band is never listed", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const gradeName = `E2E Grade ${uniqueId()}`
    await createGrade(request, account, org.id, {
      name: gradeName,
      rank: 1,
      salaryBandMin: 100000,
      salaryBandMax: 200000,
    })

    // Grades live as a tab inside the Positions screen, not a route.
    await page.goto(`/organization/${org.id}/hr/positions`)
    await page
      .getByRole("tab", { name: t("position.list.resourceTabs.grades") })
      .click()
    await expect(page.getByText(gradeName)).toBeVisible()
    // The salary band is sensitive: it never appears in the list.
    await expect(page.getByText("100000")).toHaveCount(0)
    await expect(page.getByText("200000")).toHaveCount(0)
    await expect(page).toHaveURL(/\/hr\/positions$/)

    // The band is visible on the edit form to the owner (read_sensitive).
    await page
      .getByRole("button", {
        name: fmt("grade.table.actionsFor", { name: gradeName }),
      })
      .click()
    await page.getByRole("menuitem", { name: t("actions.edit") }).click()
    const editDialog = page.getByRole("dialog")
    await expect(
      editDialog.getByLabel(t("fields.salaryBandMin.label"))
    ).toHaveValue("100000")
    await expect(
      editDialog.getByLabel(t("fields.salaryBandMax.label"))
    ).toHaveValue("200000")
    await expect
      .poll(async () => (await listGrades(request, account, org.id)).total)
      .toBe(1)
  })

  test.fixme("org chart journey: departments and reporting lines render as a tree", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const parent = await createDepartment(request, account, org.id, {
      nameEn: `E2E Parent ${uniqueId()}`,
      nameAr: "قسم رئيسي",
    })
    const child = await createDepartment(request, account, org.id, {
      nameEn: `E2E Child ${uniqueId()}`,
      nameAr: "قسم فرعي",
      parentId: parent.id,
    })
    const manager = await createEmployee(request, account, org.id, {
      firstNameEn: `E2E ${uniqueId()}`,
      lastNameEn: "Manager",
      firstNameAr: "مدير",
      lastNameAr: "اختبار",
      hireDate: "2026-01-05",
      departmentId: parent.id,
    })
    const report = await createEmployee(request, account, org.id, {
      firstNameEn: `E2E ${uniqueId()}`,
      lastNameEn: "Report",
      firstNameAr: "موظف",
      lastNameAr: "اختبار",
      hireDate: "2026-01-05",
      departmentId: child.id,
      managerId: manager.id,
    })

    await page.goto(`/organization/${org.id}/hr/org-chart`)
    await expect(
      page.getByRole("heading", { name: t("orgChart.title") })
    ).toBeVisible()
    const tree = page.getByRole("tree")
    await expect(tree.getByText(parent.nameEn)).toBeVisible()
    await expect(tree.getByText(child.nameEn)).toBeVisible()
    await expect(
      tree.getByText(`${manager.firstNameEn} ${manager.lastNameEn}`)
    ).toBeVisible()
    await expect(
      tree.getByText(`${report.firstNameEn} ${report.lastNameEn}`)
    ).toBeVisible()

    // Collapse all hides the nested nodes; expand all brings them back.
    await page
      .getByRole("button", { name: t("orgChart.tree.collapseAll") })
      .click()
    await expect(tree.getByText(child.nameEn)).toHaveCount(0)
    await page
      .getByRole("button", { name: t("orgChart.tree.expandAll") })
      .click()
    await expect(tree.getByText(child.nameEn)).toBeVisible()

    // Side effects verified through the API, not the UI: the response
    // carries departments (with nested children and employees),
    // unassignedEmployees, depth, depthCap and truncated — no
    // generic kind/nodes tree. Employee nodes carry `name` as
    // "firstNameEn lastNameEn".
    const chart = await getOrgChart(request, account, org.id)
    expect(chart.depth).toBeGreaterThan(1)
    expect(chart.depthCap).toBe(10)
    expect(chart.truncated).toBe(false)
    expect(chart.departments.map((d) => d.nameEn)).toContain(parent.nameEn)
    expect(chartEmployeeNames(chart)).toContain(
      `${manager.firstNameEn} ${manager.lastNameEn}`
    )
    expect(chartEmployeeNames(chart)).toContain(
      `${report.firstNameEn} ${report.lastNameEn}`
    )
    await expect
      .poll(async () => (await getOrgChart(request, account, org.id)).depth)
      .toBeGreaterThan(1)
    await expect((await getOrgChart(request, account, org.id)).truncated).toBe(
      false
    )
  })

  test.fixme("org structure journey in Arabic renders RTL with Arabic copy", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await createDepartment(request, account, org.id, {
      nameEn: `E2E Dept ${uniqueId()}`,
      nameAr: "قسم اختبار",
    })

    const arPage = await page.context().newPage()
    await arPage.addInitScript((token) => {
      localStorage.setItem("accessToken", token)
      localStorage.setItem("i18nextLng", "ar")
    }, account.accessToken)
    await arPage.goto(`/organization/${org.id}/hr/departments`)
    await expect(
      arPage.getByRole("heading", { name: tAr("department.list.title") })
    ).toBeVisible()
    await expect
      .poll(async () => arPage.evaluate(() => document.documentElement.dir))
      .toBe("rtl")
    await expect(arPage.getByText("قسم اختبار")).toBeVisible()

    await arPage.goto(`/organization/${org.id}/hr/org-chart`)
    await expect(
      arPage.getByRole("heading", { name: tAr("orgChart.title") })
    ).toBeVisible()
    await expect(
      arPage.getByRole("tree", { name: tAr("orgChart.tree.label") })
    ).toBeVisible()
  })

  test.fixme("a viewer sees the lists but no create buttons, and the salary band is locked", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const gradeName = `E2E Grade ${uniqueId()}`
    await createGrade(request, account, org.id, {
      name: gradeName,
      rank: 1,
      salaryBandMin: 100000,
      salaryBandMax: 200000,
    })
    await createDepartment(request, account, org.id, {
      nameEn: `E2E Dept ${uniqueId()}`,
      nameAr: "قسم اختبار",
    })

    const viewerRoleId = await getViewerRoleId(request, account, org.id)
    const inviteeIdentifier = `e2e-viewer-${uniqueId()}@example.com`
    const invitation = await inviteMember(
      request,
      account,
      org.id,
      inviteeIdentifier,
      viewerRoleId
    )
    const member = await registerAccount(request, inviteeIdentifier)
    await acceptInvitation(request, member, invitation.id)

    const memberPage = await page.context().newPage()
    await memberPage.addInitScript(
      (token) => localStorage.setItem("accessToken", token),
      member.accessToken
    )
    await memberPage.goto(`/organization/${org.id}/hr/departments`)
    await expect(
      memberPage.getByRole("heading", { name: t("department.list.title") })
    ).toBeVisible()
    await expect(
      memberPage.getByRole("button", { name: t("actions.create") })
    ).toHaveCount(0)

    // Grades tab: the viewer sees the grade name but never the band.
    await memberPage.goto(`/organization/${org.id}/hr/positions`)
    await memberPage
      .getByRole("tab", { name: t("position.list.resourceTabs.grades") })
      .click()
    await expect(memberPage.getByText(gradeName)).toBeVisible()
    await expect(memberPage.getByText("100000")).toHaveCount(0)
    await expect(memberPage.getByText("200000")).toHaveCount(0)
  })

  test.fixme("org structure layout: narrow, Arabic RTL and dark have no axe violations", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await createDepartment(request, account, org.id, {
      nameEn: `E2E Dept ${uniqueId()}`,
      nameAr: "قسم اختبار",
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
        [account.accessToken, variant.locale, variant.theme]
      )
      await variantPage.goto(`/organization/${org.id}/hr/departments`)
      await expect(
        variantPage.getByRole("heading", {
          name:
            variant.locale === "ar"
              ? tAr("department.list.title")
              : t("department.list.title"),
        })
      ).toBeVisible()

      // Open the create dialog and check it (and the page) for axe
      // violations; screenshots are attached by the Playwright reporter.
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
      const axe = await new AxeBuilder({ page: variantPage })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze()
      expect(
        axe.violations.map((v) => ({ id: v.id, first: v.nodes[0]?.target }))
      ).toEqual([])

      // The org chart renders in the same variant without axe violations.
      await variantPage.goto(`/organization/${org.id}/hr/org-chart`)
      await expect(
        variantPage.getByRole("heading", {
          name:
            variant.locale === "ar"
              ? tAr("orgChart.title")
              : t("orgChart.title"),
        })
      ).toBeVisible()
      const chartAxe = await new AxeBuilder({ page: variantPage })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze()
      expect(
        chartAxe.violations.map((v) => ({
          id: v.id,
          first: v.nodes[0]?.target,
        }))
      ).toEqual([])
      await variantPage.close()
    }
  })
})

// #1176: a failed submit on the create-department form shows the
// validation messages in the variant's language (expected strings come
// from the org-structure locale files, so Arabic variants assert the
// Arabic strings themselves after a real validation failure). The
// dialog opens regardless of module entitlement, so no HR arrange is
// needed beyond an organization.
const VALIDATION_BOOT = { timeout: 30_000 }
const validationDesktop = { width: 1440, height: 900 }
const validationMobile = { width: 390, height: 844 }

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
  const localeCopy = copyLocale("org-structure", v.locale)

  test.describe(`hr org structure validation, ${v.name}`, () => {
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

    test("create department with blank code and names shows the localized validation messages", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)

      await page.goto(`/organization/${org.id}/hr/departments`)
      await expect(
        page.getByRole("heading", { name: localeCopy("department.list.title") })
      ).toBeVisible(VALIDATION_BOOT)
      await page
        .getByRole("button", { name: localeCopy("actions.create") })
        .click()

      const dialog = page.getByRole("dialog")
      await expect(dialog).toBeVisible(VALIDATION_BOOT)
      // Code and both names start blank, so a failed submit must
      // surface the localized required message.
      await dialog
        .getByRole("button", {
          name: localeCopy("department.create.submitLabel"),
        })
        .click()

      await expect(
        dialog.getByText(localeCopy("validation.textRequired")).first()
      ).toBeVisible(VALIDATION_BOOT)
      await testInfo.attach(`hr-org-structure-validation-${v.name}`, {
        body: await page.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      })
    })
  })
}

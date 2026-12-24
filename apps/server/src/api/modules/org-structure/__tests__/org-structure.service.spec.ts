import { describe, expect, it } from "vitest"
import { RoleErrorCode } from "@avuny/contracts"
import { OrgStructureErrorCode } from "@avuny/contracts/org-structure"
import { TranslationErrorCode } from "@avuny/contracts/translations"
import type { HrDepartment, HrEmployee, HrGrade, HrPosition } from "@avuny/db"
import { createOrgStructureService } from "../org-structure.service.js"
import {
  createFakeOrgStructureRepository,
  makeBranchRow,
  makeDepartmentRow,
  makeGradeRow,
  makeOrgEmployeeRow,
  makePositionRow,
  FakeActivityLog,
  FakeModuleGate,
  FakePermissionChecker,
  FakeScopeResolver,
} from "../testing.js"

const ACTOR = "actor-1"
const ORG = "org-1"

function setup(
  initial: {
    departments?: HrDepartment[]
    positions?: HrPosition[]
    branches?: ReturnType<typeof makeBranchRow>[]
    grades?: HrGrade[]
    employees?: HrEmployee[]
  } = {}
) {
  const repository = createFakeOrgStructureRepository(initial)
  const permissions = new FakePermissionChecker()
  const activityLog = new FakeActivityLog()
  const modules = new FakeModuleGate({ hr_core: "enabled" })
  const scope = new FakeScopeResolver()
  const service = createOrgStructureService({
    repository,
    permissions,
    activityLog,
    modules,
    scope,
  })
  return { service, repository, permissions, activityLog, modules, scope }
}

const departmentInput = {
  code: "TEST-DEPT-002",
  nameEn: "Operations",
  nameAr: "العمليات",
}

const positionInput = {
  code: "TEST-POS-002",
  titleEn: "Operations Lead",
  titleAr: "قائد العمليات",
}

const branchInput = {
  code: "TEST-BRANCH-002",
  name: "Alexandria branch",
}

const gradeInput = {
  code: "TEST-GRADE-002",
  name: "Lead",
  rank: 8,
  salaryBandMin: 6000000,
  salaryBandMax: 10000000,
}

describe("org-structure service", () => {
  /* ---------------------------------------------------------- authorization */

  const requiredCalls = [
    [
      "createDepartment",
      (t: ReturnType<typeof setup>) =>
        t.service.createDepartment(ACTOR, ORG, departmentInput),
    ],
    [
      "getDepartment",
      (t: ReturnType<typeof setup>) =>
        t.service.getDepartment(ACTOR, ORG, "department-1"),
    ],
    [
      "listDepartments",
      (t: ReturnType<typeof setup>) =>
        t.service.listDepartments(ACTOR, ORG, { page: 1, pageSize: 20 }),
    ],
    [
      "listDepartmentOptions",
      (t: ReturnType<typeof setup>) =>
        t.service.listDepartmentOptions(ACTOR, ORG, { limit: 20 }),
    ],
    [
      "updateDepartment",
      (t: ReturnType<typeof setup>) =>
        t.service.updateDepartment(ACTOR, ORG, "department-1", {
          nameEn: "New",
        }),
    ],
    [
      "deleteDepartment",
      (t: ReturnType<typeof setup>) =>
        t.service.deleteDepartment(ACTOR, ORG, "department-1"),
    ],
    [
      "createPosition",
      (t: ReturnType<typeof setup>) =>
        t.service.createPosition(ACTOR, ORG, positionInput),
    ],
    [
      "getPosition",
      (t: ReturnType<typeof setup>) =>
        t.service.getPosition(ACTOR, ORG, "position-1"),
    ],
    [
      "listPositions",
      (t: ReturnType<typeof setup>) =>
        t.service.listPositions(ACTOR, ORG, { page: 1, pageSize: 20 }),
    ],
    [
      "listPositionOptions",
      (t: ReturnType<typeof setup>) =>
        t.service.listPositionOptions(ACTOR, ORG, { limit: 20 }),
    ],
    [
      "updatePosition",
      (t: ReturnType<typeof setup>) =>
        t.service.updatePosition(ACTOR, ORG, "position-1", {
          titleEn: "New",
        }),
    ],
    [
      "deletePosition",
      (t: ReturnType<typeof setup>) =>
        t.service.deletePosition(ACTOR, ORG, "position-1"),
    ],
    [
      "createBranch",
      (t: ReturnType<typeof setup>) =>
        t.service.createBranch(ACTOR, ORG, branchInput),
    ],
    [
      "getBranch",
      (t: ReturnType<typeof setup>) =>
        t.service.getBranch(ACTOR, ORG, "branch-1"),
    ],
    [
      "listBranches",
      (t: ReturnType<typeof setup>) =>
        t.service.listBranches(ACTOR, ORG, { page: 1, pageSize: 20 }),
    ],
    [
      "listBranchOptions",
      (t: ReturnType<typeof setup>) =>
        t.service.listBranchOptions(ACTOR, ORG, { limit: 20 }),
    ],
    [
      "updateBranch",
      (t: ReturnType<typeof setup>) =>
        t.service.updateBranch(ACTOR, ORG, "branch-1", { name: "New" }),
    ],
    [
      "deleteBranch",
      (t: ReturnType<typeof setup>) =>
        t.service.deleteBranch(ACTOR, ORG, "branch-1"),
    ],
    [
      "createGrade",
      (t: ReturnType<typeof setup>) =>
        t.service.createGrade(ACTOR, ORG, gradeInput),
    ],
    [
      "getGrade",
      (t: ReturnType<typeof setup>) =>
        t.service.getGrade(ACTOR, ORG, "grade-1"),
    ],
    [
      "listGrades",
      (t: ReturnType<typeof setup>) =>
        t.service.listGrades(ACTOR, ORG, { page: 1, pageSize: 20 }),
    ],
    [
      "listGradeOptions",
      (t: ReturnType<typeof setup>) =>
        t.service.listGradeOptions(ACTOR, ORG, { limit: 20 }),
    ],
    [
      "updateGrade",
      (t: ReturnType<typeof setup>) =>
        t.service.updateGrade(ACTOR, ORG, "grade-1", { name: "New" }),
    ],
    [
      "deleteGrade",
      (t: ReturnType<typeof setup>) =>
        t.service.deleteGrade(ACTOR, ORG, "grade-1"),
    ],
    [
      "getOrgChart",
      (t: ReturnType<typeof setup>) => t.service.getOrgChart(ACTOR, ORG),
    ],
  ] as const

  it.each(requiredCalls)("denies %s without permission", async (_name, run) => {
    const t = setup({
      departments: [makeDepartmentRow()],
      positions: [makePositionRow()],
      branches: [makeBranchRow()],
      grades: [makeGradeRow()],
    })
    t.permissions.setAllow(false)

    const result = await run(t)

    expect(result).toMatchObject({
      success: false,
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
    })
    // Denied calls touch neither the repository nor the audit log.
    expect(t.repository.departments.size).toBe(1)
    expect(t.repository.positions.size).toBe(1)
    expect(t.repository.branches.size).toBe(1)
    expect(t.repository.grades.size).toBe(1)
    expect(t.activityLog.entries).toHaveLength(0)
  })

  it("checks the permission before the module gate (D-EMP-5)", async () => {
    const t = setup()
    t.permissions.setAllow(false)
    t.modules.setState("hr_core", "disabled")

    const result = await t.service.createDepartment(ACTOR, ORG, departmentInput)

    expect(result).toMatchObject({
      success: false,
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
    })
  })

  it("checks the right permission key with the org as resource", async () => {
    const t = setup()
    await t.service.createDepartment(ACTOR, ORG, departmentInput)
    expect(t.permissions.checks[0]).toEqual({
      key: "create:hr-department",
      orgId: ORG,
      resourceId: ORG,
    })
    await t.service.createGrade(ACTOR, ORG, gradeInput)
    expect(t.permissions.checks).toContainEqual({
      key: "create:hr-grade",
      orgId: ORG,
      resourceId: ORG,
    })
  })

  it("still allows reads while hr_core is disabled", async () => {
    const t = setup({ departments: [makeDepartmentRow()] })
    t.modules.setState("hr_core", "disabled")

    const got = await t.service.getDepartment(ACTOR, ORG, "department-1")
    expect(got.success).toBe(true)
    const listed = await t.service.listDepartments(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
    })
    expect(listed.success).toBe(true)
    const chart = await t.service.getOrgChart(ACTOR, ORG)
    expect(chart.success).toBe(true)

    const created = await t.service.createDepartment(
      ACTOR,
      ORG,
      departmentInput
    )
    expect(created).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_DEPARTMENT_MODULE_DISABLED,
    })
    const createdGrade = await t.service.createGrade(ACTOR, ORG, gradeInput)
    expect(createdGrade).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_GRADE_MODULE_DISABLED,
    })
  })

  /* ------------------------------------------------------------ department */

  it("creates an ACTIVE department, no DRAFT anywhere (SPEC §3)", async () => {
    const t = setup()

    const result = await t.service.createDepartment(ACTOR, ORG, departmentInput)

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data).toMatchObject({
      orgId: ORG,
      status: "ACTIVE",
      code: "TEST-DEPT-002",
      nameEn: "Operations",
      parentId: null,
      headEmployeeId: null,
    })
    expect(t.activityLog.entries).toEqual([
      expect.objectContaining({
        action: "hr_department.created",
        resourceId: result.data.id,
        metadata: { code: "TEST-DEPT-002" },
      }),
    ])
  })

  it("dual-writes the department name map on create (#1946 pilot)", async () => {
    const t = setup()

    // Legacy-only write: the Arabic name lands in the map too.
    const legacy = await t.service.createDepartment(ACTOR, ORG, departmentInput)
    expect(legacy.success).toBe(true)
    if (!legacy.success) return
    expect(t.repository.departments.get(legacy.data.id)?.nameTranslations).toEqual(
      { ar: "العمليات" }
    )

    // Map write: `en` is the base, `ar` mirrors into the legacy column.
    const mapped = await t.service.createDepartment(ACTOR, ORG, {
      code: "TEST-DEPT-003",
      nameEn: "Finance",
      nameAr: "المالية",
      nameTranslations: { en: "Finance", ar: "المالية" },
    })
    expect(mapped.success).toBe(true)
    if (!mapped.success) return
    const row = t.repository.departments.get(mapped.data.id)
    expect(row?.nameEn).toBe("Finance")
    expect(row?.nameAr).toBe("المالية")
    expect(row?.nameTranslations).toEqual({ ar: "المالية" })
  })

  it("merges department name translations on update and refuses bad maps (#1946 pilot)", async () => {
    const t = setup({
      departments: [
        makeDepartmentRow({ nameTranslations: { ar: "الهندسة" } }),
      ],
    })

    // Legacy-only Arabic rename mirrors into the map.
    const renamed = await t.service.updateDepartment(ACTOR, ORG, "department-1", {
      nameAr: "هندسة البرمجيات",
    })
    expect(renamed.success).toBe(true)
    expect(
      t.repository.departments.get("department-1")?.nameTranslations
    ).toEqual({ ar: "هندسة البرمجيات" })

    // A disabled locale is refused and the stored map is kept.
    const refused = await t.service.updateDepartment(ACTOR, ORG, "department-1", {
      nameTranslations: { fr: "Ingénierie" },
    })
    expect(refused).toMatchObject({
      success: false,
      error: TranslationErrorCode.TRANSLATION_LOCALE_UNSUPPORTED,
    })
    expect(
      t.repository.departments.get("department-1")?.nameTranslations
    ).toEqual({ ar: "هندسة البرمجيات" })

    // Legacy and map disagreeing on the same name is refused, not merged.
    const conflict = await t.service.updateDepartment(ACTOR, ORG, "department-1", {
      nameAr: "أ",
      nameTranslations: { ar: "ب" },
    })
    expect(conflict).toMatchObject({
      success: false,
      error: TranslationErrorCode.TRANSLATION_VALUE_INVALID,
    })
  })

  it("refuses a duplicate department code in the same org (D-ORG-1)", async () => {
    const t = setup({ departments: [makeDepartmentRow()] })

    const result = await t.service.createDepartment(ACTOR, ORG, {
      code: "TEST-DEPT-001",
      nameEn: "Copy",
      nameAr: "نسخة",
    })

    expect(result).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_DEPARTMENT_CODE_CONFLICT,
    })
  })

  it("refuses an unknown parent and an unknown head (404)", async () => {
    const t = setup()

    const noParent = await t.service.createDepartment(ACTOR, ORG, {
      ...departmentInput,
      parentId: "missing-parent",
    })
    expect(noParent).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_DEPARTMENT_PARENT_NOT_FOUND,
    })

    const noHead = await t.service.createDepartment(ACTOR, ORG, {
      ...departmentInput,
      headEmployeeId: "missing-head",
    })
    expect(noHead).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_DEPARTMENT_HEAD_NOT_FOUND,
    })
  })

  it("refuses a parent cycle on update (SPEC §4 R1, AC2)", async () => {
    const parent = makeDepartmentRow({ id: "dept-a", code: "TEST-DEPT-A" })
    const child = makeDepartmentRow({
      id: "dept-b",
      code: "TEST-DEPT-B",
      parentId: "dept-a",
    })
    const t = setup({ departments: [parent, child] })

    const result = await t.service.updateDepartment(ACTOR, ORG, "dept-a", {
      parentId: "dept-b",
    })
    expect(result).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_DEPARTMENT_CYCLE,
    })

    // A legal reparent succeeds.
    const ok = await t.service.updateDepartment(ACTOR, ORG, "dept-b", {
      parentId: null,
    })
    expect(ok.success).toBe(true)
  })

  it("refuses to delete a referenced department, allows INACTIVE instead (SPEC §4 R2, AC3)", async () => {
    const dept = makeDepartmentRow()
    const employee = makeOrgEmployeeRow({ departmentId: "department-1" })
    const t = setup({ departments: [dept], employees: [employee] })

    const blocked = await t.service.deleteDepartment(
      ACTOR,
      ORG,
      "department-1"
    )
    expect(blocked).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_DEPARTMENT_REFERENCED,
    })

    const retired = await t.service.updateDepartment(ACTOR, ORG, "department-1", {
      status: "INACTIVE",
    })
    expect(retired.success).toBe(true)
    if (!retired.success) return
    expect(retired.data.status).toBe("INACTIVE")
  })

  it("refuses to delete a department with positions or child departments (R2)", async () => {
    const dept = makeDepartmentRow()
    const child = makeDepartmentRow({
      id: "department-2",
      code: "TEST-DEPT-002",
      parentId: "department-1",
    })
    const position = makePositionRow({ departmentId: "department-1" })
    const t = setup({ departments: [dept, child], positions: [position] })

    const blocked = await t.service.deleteDepartment(
      ACTOR,
      ORG,
      "department-1"
    )
    expect(blocked).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_DEPARTMENT_REFERENCED,
    })
  })

  it("deletes an unreferenced department and then 404s", async () => {
    const t = setup({ departments: [makeDepartmentRow()] })

    const deleted = await t.service.deleteDepartment(ACTOR, ORG, "department-1")
    expect(deleted.success).toBe(true)
    if (!deleted.success) return
    expect(deleted.data.id).toBe("department-1")

    const gone = await t.service.getDepartment(ACTOR, ORG, "department-1")
    expect(gone).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_DEPARTMENT_NOT_FOUND,
    })
    expect(t.activityLog.entries).toContainEqual(
      expect.objectContaining({ action: "hr_department.deleted" })
    )
  })

  it("lists departments with status, parent and search filters", async () => {
    const t = setup({
      departments: [
        makeDepartmentRow(),
        makeDepartmentRow({
          id: "department-2",
          code: "TEST-DEPT-002",
          nameEn: "Operations",
          nameAr: "العمليات",
          parentId: "department-1",
          status: "INACTIVE",
        }),
      ],
    })

    const all = await t.service.listDepartments(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
    })
    expect(all.success).toBe(true)
    if (!all.success) return
    expect(all.data.total).toBe(2)

    const inactive = await t.service.listDepartments(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      status: "INACTIVE",
    })
    if (!inactive.success) return
    expect(inactive.data.total).toBe(1)
    expect(inactive.data.items[0]?.id).toBe("department-2")

    const byParent = await t.service.listDepartments(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      parentId: "department-1",
    })
    if (!byParent.success) return
    expect(byParent.data.total).toBe(1)

    const searched = await t.service.listDepartments(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      search: "operations",
    })
    if (!searched.success) return
    expect(searched.data.total).toBe(1)
  })

  it("cursor-paginates department options and searches them", async () => {
    const t = setup({
      departments: [
        makeDepartmentRow({ nameEn: "Zebra Dept" }),
        makeDepartmentRow({
          // The options cursor carries a uuid id, so a non-uuid id is rejected
          // and page 2 repeats page 1.
          id: "00000000-0000-4000-9000-00000000d002",
          code: "TEST-DEPT-002",
          nameEn: "Apple Dept",
          nameAr: "تفاح",
        }),
      ],
    })

    const page1 = await t.service.listDepartmentOptions(ACTOR, ORG, {
      limit: 1,
    })
    expect(page1.success).toBe(true)
    if (!page1.success) return
    expect(page1.data.items).toHaveLength(1)
    expect(page1.data.items[0]?.name).toBe("Apple Dept")
    expect(page1.data.nextCursor).not.toBeNull()

    const page2 = await t.service.listDepartmentOptions(ACTOR, ORG, {
      limit: 1,
      cursor: page1.data.nextCursor ?? undefined,
    })
    if (!page2.success) return
    expect(page2.data.items).toHaveLength(1)
    expect(page2.data.items[0]?.name).toBe("Zebra Dept")

    const searched = await t.service.listDepartmentOptions(ACTOR, ORG, {
      limit: 10,
      search: "zebra",
    })
    if (!searched.success) return
    expect(searched.data.items.map((o) => o.name)).toEqual(["Zebra Dept"])
  })

  /* ------------------------------------------------------------ position */

  it("creates a position with department and grade links", async () => {
    const dept = makeDepartmentRow()
    const grade = makeGradeRow()
    const t = setup({ departments: [dept], grades: [grade] })

    const result = await t.service.createPosition(ACTOR, ORG, {
      ...positionInput,
      departmentId: "department-1",
      gradeId: "grade-1",
      headcountPlanned: 3,
    })

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data).toMatchObject({
      orgId: ORG,
      status: "ACTIVE",
      departmentId: "department-1",
      gradeId: "grade-1",
      headcountPlanned: 3,
      // A fresh position has no holders: the full plan is vacant.
      vacancyCount: 3,
      headcountExceeded: false,
    })
    expect(t.activityLog.entries).toEqual([
      expect.objectContaining({
        action: "hr_position.created",
        resourceId: result.data.id,
        metadata: { code: "TEST-POS-002" },
      }),
    ])
  })

  it("refuses a position with an unknown department or grade (404)", async () => {
    const t = setup()

    const noDept = await t.service.createPosition(ACTOR, ORG, {
      ...positionInput,
      departmentId: "missing-dept",
    })
    expect(noDept).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_POSITION_DEPARTMENT_NOT_FOUND,
    })

    const noGrade = await t.service.createPosition(ACTOR, ORG, {
      ...positionInput,
      gradeId: "missing-grade",
    })
    expect(noGrade).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_POSITION_GRADE_NOT_FOUND,
    })
  })

  it("computes vacancy counts and warns when headcount is exceeded (R3)", async () => {
    const position = makePositionRow({ headcountPlanned: 2 })
    const holder1 = makeOrgEmployeeRow({
      id: "employee-1",
      status: "ACTIVE",
      positionId: "position-1",
    })
    const holder2 = makeOrgEmployeeRow({
      id: "employee-2",
      code: "HR-EMP-000002",
      firstNameEn: "Grace",
      status: "ACTIVE",
      positionId: "position-1",
    })
    const draftHolder = makeOrgEmployeeRow({
      id: "employee-3",
      code: "HR-EMP-000003",
      firstNameEn: "Alan",
      status: "DRAFT",
      positionId: "position-1",
    })
    const t = setup({
      positions: [position],
      employees: [holder1, holder2, draftHolder],
    })

    // 2 ACTIVE holders against a plan of 2: no vacancy, no warning.
    // (The DRAFT holder does not count.)
    const got = await t.service.getPosition(ACTOR, ORG, "position-1")
    expect(got.success).toBe(true)
    if (!got.success) return
    expect(got.data.vacancyCount).toBe(0)
    expect(got.data.headcountExceeded).toBe(false)

    // A third ACTIVE holder exceeds the plan: vacancy stays 0 and the
    // warning turns on — hiring is never blocked (R3).
    const holder3 = makeOrgEmployeeRow({
      id: "employee-4",
      code: "HR-EMP-000004",
      firstNameEn: "Katherine",
      status: "ACTIVE",
      positionId: "position-1",
    })
    t.repository.employees.set(holder3.id, holder3)
    const exceeded = await t.service.getPosition(ACTOR, ORG, "position-1")
    if (!exceeded.success) return
    expect(exceeded.data.vacancyCount).toBe(0)
    expect(exceeded.data.headcountExceeded).toBe(true)
  })

  it("lists positions with vacancy counts from one grouped count", async () => {
    const position = makePositionRow({
      headcountPlanned: 5,
    })
    const holder = makeOrgEmployeeRow({
      status: "ACTIVE",
      positionId: "position-1",
    })
    const t = setup({ positions: [position], employees: [holder] })

    const listed = await t.service.listPositions(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
    })
    expect(listed.success).toBe(true)
    if (!listed.success) return
    expect(listed.data.items[0]).toMatchObject({
      id: "position-1",
      vacancyCount: 4,
      headcountExceeded: false,
    })
  })

  it("refuses to delete a position held by employees (SPEC §4 R2, AC3)", async () => {
    const position = makePositionRow()
    const holder = makeOrgEmployeeRow({ positionId: "position-1" })
    const t = setup({ positions: [position], employees: [holder] })

    const blocked = await t.service.deletePosition(ACTOR, ORG, "position-1")
    expect(blocked).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_POSITION_REFERENCED,
    })

    const retired = await t.service.updatePosition(ACTOR, ORG, "position-1", {
      status: "INACTIVE",
    })
    expect(retired.success).toBe(true)
  })

  it("refuses a duplicate position code (D-ORG-1)", async () => {
    const t = setup({ positions: [makePositionRow()] })

    const result = await t.service.createPosition(ACTOR, ORG, {
      code: "TEST-POS-001",
      titleEn: "Copy",
      titleAr: "نسخة",
    })
    expect(result).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_POSITION_CODE_CONFLICT,
    })
  })

  /* ------------------------------------------------------------ branch */

  it("creates, reads, updates and deletes a branch", async () => {
    const t = setup()

    const created = await t.service.createBranch(ACTOR, ORG, branchInput)
    expect(created.success).toBe(true)
    if (!created.success) return
    expect(created.data).toMatchObject({
      orgId: ORG,
      status: "ACTIVE",
      code: "TEST-BRANCH-002",
      address: null,
    })
    const id = created.data.id

    const updated = await t.service.updateBranch(ACTOR, ORG, id, {
      address: "12 Nile St, Cairo",
    })
    expect(updated.success).toBe(true)
    if (!updated.success) return
    expect(updated.data.address).toBe("12 Nile St, Cairo")

    const deleted = await t.service.deleteBranch(ACTOR, ORG, id)
    expect(deleted.success).toBe(true)
    expect(t.activityLog.entries.map((e) => e.action)).toEqual([
      "hr_branch.created",
      "hr_branch.updated",
      "hr_branch.deleted",
    ])
  })

  it("a branch delete is NOT blocked by employees referencing it (D-ORG-7)", async () => {
    const branch = makeBranchRow()
    const employee = makeOrgEmployeeRow({ branchId: "branch-1" })
    const t = setup({ branches: [branch], employees: [employee] })

    const deleted = await t.service.deleteBranch(ACTOR, ORG, "branch-1")
    expect(deleted.success).toBe(true)
  })

  it("refuses a duplicate branch code (D-ORG-1)", async () => {
    const t = setup({ branches: [makeBranchRow()] })

    const result = await t.service.createBranch(ACTOR, ORG, {
      code: "TEST-BRANCH-001",
      name: "Copy",
    })
    expect(result).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_BRANCH_CODE_CONFLICT,
    })
  })

  /* ------------------------------------------------------------ grade */

  it("creates a grade with a salary band and audits only the code (H7)", async () => {
    const t = setup()

    const result = await t.service.createGrade(ACTOR, ORG, gradeInput)

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data).toMatchObject({
      orgId: ORG,
      status: "ACTIVE",
      code: "TEST-GRADE-002",
      rank: 8,
      salaryBandMin: 6000000,
      salaryBandMax: 10000000,
    })
    const serialized = JSON.stringify(t.activityLog.entries)
    expect(serialized).not.toContain("6000000")
    expect(serialized).not.toContain("10000000")
  })

  it("refuses a band with min above max, at create and on update (422)", async () => {
    const t = setup()

    const badCreate = await t.service.createGrade(ACTOR, ORG, {
      code: "TEST-GRADE-003",
      name: "Bad",
      rank: 1,
      salaryBandMin: 9000000,
      salaryBandMax: 5000000,
    })
    expect(badCreate).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_GRADE_INVALID_BAND,
    })

    // The merged band must stay ordered: raising only the min past
    // the stored max is refused too.
    const grade = makeGradeRow()
    const t2 = setup({ grades: [grade] })
    const badUpdate = await t2.service.updateGrade(ACTOR, ORG, "grade-1", {
      salaryBandMin: 99000000,
    })
    expect(badUpdate).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_GRADE_INVALID_BAND,
    })
    // Clearing the max makes any min valid again.
    const cleared = await t2.service.updateGrade(ACTOR, ORG, "grade-1", {
      salaryBandMin: 99000000,
      salaryBandMax: null,
    })
    expect(cleared.success).toBe(true)
  })

  it("nulls the salary band without read_sensitive:hr-grade (D-ORG-10)", async () => {
    const t = setup({ grades: [makeGradeRow()] })
    t.permissions.deny("read_sensitive:hr-grade")

    const got = await t.service.getGrade(ACTOR, ORG, "grade-1")
    expect(got.success).toBe(true)
    if (!got.success) return
    expect(got.data.salaryBandMin).toBeNull()
    expect(got.data.salaryBandMax).toBeNull()
  })

  it("returns the full band with read_sensitive:hr-grade (D-ORG-10)", async () => {
    const t = setup({ grades: [makeGradeRow()] })

    const got = await t.service.getGrade(ACTOR, ORG, "grade-1")
    expect(got.success).toBe(true)
    if (!got.success) return
    expect(got.data.salaryBandMin).toBe(5000000)
    expect(got.data.salaryBandMax).toBe(9000000)
    // The sensitive check runs after the read permission.
    expect(t.permissions.checks.map((c) => c.key)).toContain(
      "read_sensitive:hr-grade"
    )
  })

  it("never carries the salary band in grade list items (H7)", async () => {
    const t = setup({ grades: [makeGradeRow()] })

    const listed = await t.service.listGrades(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
    })
    expect(listed.success).toBe(true)
    if (!listed.success) return
    const item = listed.data.items[0] as Record<string, unknown>
    expect(item).not.toHaveProperty("salaryBandMin")
    expect(item).not.toHaveProperty("salaryBandMax")
  })

  /* ------------------------------------------------- sensitive-read audit */

  it("audits an unmasked grade detail read exactly once, with allowlisted metadata (D-SEC-2/4)", async () => {
    const t = setup({ grades: [makeGradeRow()] })

    const result = await t.service.getGrade(ACTOR, ORG, "grade-1")

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.salaryBandMin).toBe(5000000)
    expect(result.data.salaryBandMax).toBe(9000000)
    expect(t.activityLog.entries).toEqual([
      {
        orgId: ORG,
        actorId: ACTOR,
        action: "hr_grade.sensitive_read",
        resourceId: "grade-1",
        metadata: { grant: "read_sensitive:hr-grade", surface: "detail" },
      },
    ])
    expect(t.activityLog.calls).toEqual([
      expect.objectContaining({ opts: { required: true } }),
    ])
    const serialized = JSON.stringify(t.activityLog.entries)
    expect(serialized).not.toContain("5000000")
    expect(serialized).not.toContain("9000000")
  })

  it("audits grade create and update disclosures, state entry first (D-SEC-2)", async () => {
    const created = setup()
    const createResult = await created.service.createGrade(
      ACTOR,
      ORG,
      gradeInput
    )
    expect(createResult.success).toBe(true)
    if (!createResult.success) return
    expect(created.activityLog.entries.map((e) => e.action)).toEqual([
      "hr_grade.created",
      "hr_grade.sensitive_read",
    ])
    expect(created.activityLog.entries[1]?.metadata).toEqual({
      grant: "read_sensitive:hr-grade",
      surface: "create",
    })
    const serialized = JSON.stringify(created.activityLog.entries)
    expect(serialized).not.toContain("6000000")
    expect(serialized).not.toContain("10000000")

    const updated = setup({ grades: [makeGradeRow()] })
    const updateResult = await updated.service.updateGrade(
      ACTOR,
      ORG,
      "grade-1",
      { name: "Principal" }
    )
    expect(updateResult.success).toBe(true)
    if (!updateResult.success) return
    expect(updateResult.data.salaryBandMin).toBe(5000000)
    expect(updated.activityLog.entries.map((e) => e.action)).toEqual([
      "hr_grade.updated",
      "hr_grade.sensitive_read",
    ])
    expect(updated.activityLog.entries[1]?.metadata).toEqual({
      grant: "read_sensitive:hr-grade",
      surface: "update",
    })
  })

  it("writes no sensitive-read entry for masked, 404 or list grade reads", async () => {
    const masked = setup({ grades: [makeGradeRow()] })
    masked.permissions.deny("read_sensitive:hr-grade")
    const got = await masked.service.getGrade(ACTOR, ORG, "grade-1")
    expect(got.success).toBe(true)
    expect(masked.activityLog.entries).toHaveLength(0)

    const missing = setup({ grades: [makeGradeRow()] })
    const notFound = await missing.service.getGrade(ACTOR, ORG, "grade-404")
    expect(notFound).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_GRADE_NOT_FOUND,
    })
    expect(missing.activityLog.entries).toHaveLength(0)

    const listed = setup({ grades: [makeGradeRow()] })
    const list = await listed.service.listGrades(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
    })
    expect(list.success).toBe(true)
    expect(listed.activityLog.entries).toHaveLength(0)
  })

  it("nulls the band when the required audit write fails, but writes stand (D-SEC-3)", async () => {
    const detail = setup({ grades: [makeGradeRow()] })
    detail.activityLog.failNext = true
    const got = await detail.service.getGrade(ACTOR, ORG, "grade-1")
    expect(got.success).toBe(true)
    if (!got.success) return
    expect(got.data.salaryBandMin).toBeNull()
    expect(got.data.salaryBandMax).toBeNull()
    expect(detail.activityLog.entries).toHaveLength(0)

    const created = setup()
    created.activityLog.failNext = true
    const createResult = await created.service.createGrade(
      ACTOR,
      ORG,
      gradeInput
    )
    expect(createResult.success).toBe(true)
    if (!createResult.success) return
    expect(createResult.data.salaryBandMin).toBeNull()
    expect(createResult.data.salaryBandMax).toBeNull()
    expect(created.repository.grades.has(createResult.data.id)).toBe(true)
    expect(created.activityLog.entries.map((e) => e.action)).toEqual([
      "hr_grade.created",
    ])

    const updated = setup({ grades: [makeGradeRow()] })
    updated.activityLog.failNext = true
    const updateResult = await updated.service.updateGrade(
      ACTOR,
      ORG,
      "grade-1",
      { name: "Principal" }
    )
    expect(updateResult.success).toBe(true)
    if (!updateResult.success) return
    expect(updateResult.data.name).toBe("Principal")
    expect(updateResult.data.salaryBandMin).toBeNull()
    expect(updateResult.data.salaryBandMax).toBeNull()
    expect(updated.activityLog.entries.map((e) => e.action)).toEqual([
      "hr_grade.updated",
    ])
  })

  it("refuses to delete a grade used by positions (SPEC §4 R2, AC3)", async () => {
    const grade = makeGradeRow()
    const position = makePositionRow({ gradeId: "grade-1" })
    const t = setup({ grades: [grade], positions: [position] })

    const blocked = await t.service.deleteGrade(ACTOR, ORG, "grade-1")
    expect(blocked).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_GRADE_REFERENCED,
    })
  })

  it("refuses a duplicate grade code (D-ORG-1)", async () => {
    const t = setup({ grades: [makeGradeRow()] })

    const result = await t.service.createGrade(ACTOR, ORG, {
      code: "TEST-GRADE-001",
      name: "Copy",
      rank: 1,
    })
    expect(result).toMatchObject({
      success: false,
      error: OrgStructureErrorCode.HR_GRADE_CODE_CONFLICT,
    })
  })

  /* ------------------------------------------------------------ org chart */

  it("builds the chart from department parents and employee managers (SPEC §4 R4, AC4)", async () => {
    const root = makeDepartmentRow({ id: "dept-root", code: "TEST-DEPT-ROOT" })
    const child = makeDepartmentRow({
      id: "dept-child",
      code: "TEST-DEPT-CHILD",
      nameEn: "Frontend",
      nameAr: "الواجهات",
      parentId: "dept-root",
    })
    const manager = makeOrgEmployeeRow({
      id: "employee-1",
      departmentId: "dept-root",
      positionId: "position-1",
    })
    const report = makeOrgEmployeeRow({
      id: "employee-2",
      code: "HR-EMP-000002",
      firstNameEn: "Grace",
      lastNameEn: "Hopper",
      firstNameAr: "غريس",
      lastNameAr: "هوبر",
      departmentId: "dept-root",
      positionId: "position-1",
      managerId: "employee-1",
    })
    const unassigned = makeOrgEmployeeRow({
      id: "employee-3",
      code: "HR-EMP-000003",
      firstNameEn: "Alan",
      lastNameEn: "Turing",
      firstNameAr: "آلان",
      lastNameAr: "تورينغ",
      departmentId: null,
    })
    const position = makePositionRow({ id: "position-1" })
    const t = setup({
      departments: [root, child],
      positions: [position],
      employees: [manager, report, unassigned],
    })

    const chart = await t.service.getOrgChart(ACTOR, ORG)
    expect(chart.success).toBe(true)
    if (!chart.success) return
    expect(chart.data.depth).toBe(2)
    expect(chart.data.depthCap).toBe(10)
    expect(chart.data.truncated).toBe(false)
    expect(chart.data.departments).toHaveLength(1)
    const rootNode = chart.data.departments[0]
    expect(rootNode?.code).toBe("TEST-DEPT-ROOT")
    expect(rootNode?.children).toHaveLength(1)
    expect(rootNode?.children[0]?.code).toBe("TEST-DEPT-CHILD")
    // The report nests under its manager inside the department.
    expect(rootNode?.employees).toHaveLength(1)
    const managerNode = rootNode?.employees[0]
    expect(managerNode?.name).toBe("Ada Lovelace")
    expect(managerNode?.positionTitle).toBe("Senior Engineer")
    expect(managerNode?.reports).toHaveLength(1)
    expect(managerNode?.reports[0]?.name).toBe("Grace Hopper")
    // Department-less employees land in unassignedEmployees.
    expect(chart.data.unassignedEmployees).toHaveLength(1)
    expect(chart.data.unassignedEmployees[0]?.name).toBe("Alan Turing")
    // No sensitive field is ever carried (AC4).
    const serialized = JSON.stringify(chart.data)
    expect(serialized).not.toContain("TEST-NATIONAL-ID-0001")
    expect(serialized).not.toContain("1998-01-01")
    expect(serialized).not.toContain("salaryBand")
  })

  it("truncates the chart at depth 10 and flags it (SPEC §4 R4)", async () => {
    const departments: HrDepartment[] = []
    for (let i = 0; i < 12; i++) {
      departments.push(
        makeDepartmentRow({
          id: `dept-${i}`,
          code: `TEST-DEPT-${i}`,
          nameEn: `Level ${i}`,
          parentId: i === 0 ? null : `dept-${i - 1}`,
        })
      )
    }
    const t = setup({ departments })

    const chart = await t.service.getOrgChart(ACTOR, ORG)
    expect(chart.success).toBe(true)
    if (!chart.success) return
    expect(chart.data.depth).toBe(10)
    expect(chart.data.depthCap).toBe(10)
    expect(chart.data.truncated).toBe(true)
    // The returned tree is exactly 10 levels deep.
    let node = chart.data.departments[0]
    let levels = 1
    while (node?.children[0]) {
      node = node.children[0]
      levels += 1
    }
    expect(levels).toBe(10)
  })

  it("shows a department head only when the caller may see them (AC4)", async () => {
    const dept = makeDepartmentRow({
      id: "dept-1",
      code: "TEST-DEPT-001",
      headEmployeeId: "employee-1",
    })
    const head = makeOrgEmployeeRow({
      id: "employee-1",
      departmentId: "dept-1",
    })
    const t = setup({ departments: [dept], employees: [head] })
    t.scope.setScope("own", "employee-2")

    const chart = await t.service.getOrgChart(ACTOR, ORG)
    expect(chart.success).toBe(true)
    if (!chart.success) return
    // The head is outside the "own" scope: the department shows, the
    // head reads as null, and no employee node leaks.
    expect(chart.data.departments[0]?.headEmployee).toBeNull()
    expect(chart.data.departments[0]?.employees).toHaveLength(0)
  })

  it("scope-filters the chart: own sees only self, direct-reports adds reports (D-EMP-8)", async () => {
    const dept = makeDepartmentRow({ id: "dept-1", code: "TEST-DEPT-001" })
    const manager = makeOrgEmployeeRow({
      id: "employee-1",
      departmentId: "dept-1",
    })
    const report = makeOrgEmployeeRow({
      id: "employee-2",
      code: "HR-EMP-000002",
      firstNameEn: "Grace",
      lastNameEn: "Hopper",
      departmentId: "dept-1",
      managerId: "employee-1",
    })
    const other = makeOrgEmployeeRow({
      id: "employee-3",
      code: "HR-EMP-000003",
      firstNameEn: "Alan",
      departmentId: "dept-1",
    })
    const t = setup({
      departments: [dept],
      employees: [manager, report, other],
    })

    t.scope.setScope("own", "employee-2")
    const own = await t.service.getOrgChart(ACTOR, ORG)
    if (!own.success) return
    expect(own.data.departments[0]?.employees).toHaveLength(1)
    expect(own.data.departments[0]?.employees[0]?.name).toBe("Grace Hopper")

    t.scope.setScope("direct-reports", "employee-1")
    const reports = await t.service.getOrgChart(ACTOR, ORG)
    if (!reports.success) return
    const names = reports.data.departments[0]?.employees.map((e) => e.name)
    expect(names).toEqual(["Ada Lovelace"])
    expect(
      reports.data.departments[0]?.employees[0]?.reports.map((e) => e.name)
    ).toEqual(["Grace Hopper"])
  })

  /* ------------------------------------------------------------ canDisable */

  it("canDisable allows disabling: org structure adds no blocker", async () => {
    const t = setup({
      departments: [makeDepartmentRow()],
      positions: [makePositionRow()],
      branches: [makeBranchRow()],
      grades: [makeGradeRow()],
    })

    const result = await t.service.canDisable(ORG)

    // No DRAFT status exists, no approvals exist, and every link is a
    // soft reference — nothing in this module blocks disabling hr_core.
    expect(result).toEqual({ allowed: true, blockers: [] })
  })
})

import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { and, eq } from "drizzle-orm"
import type {
  BranchDto,
  BranchOffsetListResponse,
  DepartmentDto,
  DepartmentOffsetListResponse,
  GradeDto,
  GradeOffsetListResponse,
  OrgChartResponse,
  PositionDto,
  PositionOffsetListResponse,
} from "@avuny/contracts/org-structure"
import { OrgStructureErrorCode } from "@avuny/contracts/org-structure"
import type { EmployeeDto } from "@avuny/contracts/employee"
import type { OptionListResponse } from "@avuny/contracts"
import {
  organizationActivityLogs,
  organizationEntitlementOverrides,
  organizationEntitlements,
  organizationModules,
} from "@avuny/db"
import { db } from "../../db.js"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  uniqueId,
  type TestApp,
  type TestOrganization,
  type TestUser,
} from "../../test-support/index.js"

const ZERO_ORG = "00000000-0000-0000-0000-000000000000"

describe("org-structure routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  /**
   * Enables the `hr_core` product module for one organization in the
   * test DB. Written inline, mirroring `setModuleOverride` in
   * test-support/factories.ts: that helper hardcodes the
   * `organizationModules` row to `module.crm`, so it cannot enable
   * `hr_core` — test-support needs a shared `enableHrCore` helper
   * (see MANIFEST). The override row + snapshot delete are the
   * mechanism; the next `getEntitlementSnapshot` read recomputes with
   * the override.
   */
  async function setHrCoreOverride(
    orgId: string,
    value: boolean,
    reason: string
  ): Promise<void> {
    await db
      .insert(organizationEntitlementOverrides)
      .values({
        orgId,
        key: "module.hr_core",
        kind: "module",
        value,
        reason,
      })
      .onConflictDoUpdate({
        target: [
          organizationEntitlementOverrides.orgId,
          organizationEntitlementOverrides.key,
        ],
        set: { value },
      })
    await db
      .insert(organizationModules)
      .values({ orgId, moduleKey: "module.hr_core", enabled: true })
      .onConflictDoUpdate({
        target: [organizationModules.orgId, organizationModules.moduleKey],
        set: { enabled: true },
      })
    await db
      .delete(organizationEntitlements)
      .where(eq(organizationEntitlements.orgId, orgId))
  }

  async function enableHrCore(orgId: string): Promise<void> {
    await setHrCoreOverride(
      orgId,
      true,
      "integration test: enable hr_core for org-structure tests"
    )
  }

  async function disableHrCore(orgId: string): Promise<void> {
    await setHrCoreOverride(
      orgId,
      false,
      "integration test: disable hr_core for org-structure tests"
    )
  }

  /**
   * Fresh tenant with the `hr_core` module enabled. Since #1919 a fresh org starts on Pro, which
   * includes the HR modules, so these tests set the state they test rather than inheriting it.
   */
  async function createHrTenant(): Promise<{
    owner: TestUser
    org: TestOrganization
  }> {
    const { owner, org } = await createUserWithOrganization(t.app)
    await enableHrCore(org.id)
    return { owner, org }
  }

  function departmentBase(orgId: string): string {
    return `/orgStructure/organizations/${orgId}/hr/departments`
  }
  function positionBase(orgId: string): string {
    return `/orgStructure/organizations/${orgId}/hr/positions`
  }
  function branchBase(orgId: string): string {
    return `/orgStructure/organizations/${orgId}/hr/branches`
  }
  function gradeBase(orgId: string): string {
    return `/orgStructure/organizations/${orgId}/hr/grades`
  }
  function orgChartBase(orgId: string): string {
    return `/orgStructure/organizations/${orgId}/hr/org-chart`
  }
  function employeeBase(orgId: string): string {
    return `/employee/organizations/${orgId}/hr/employees`
  }

  async function createDepartment(
    owner: TestUser,
    org: TestOrganization,
    overrides: Record<string, unknown> = {}
  ): Promise<DepartmentDto> {
    const id = uniqueId()
    return expectOk(
      await owner.api.post<DepartmentDto>(departmentBase(org.id), {
        json: {
          code: `TEST-DEPT-${id}`,
          nameEn: `Department ${id}`,
          nameAr: "قسم اختبار",
          ...overrides,
        },
      }),
      201
    )
  }

  async function createPosition(
    owner: TestUser,
    org: TestOrganization,
    overrides: Record<string, unknown> = {}
  ): Promise<PositionDto> {
    const id = uniqueId()
    return expectOk(
      await owner.api.post<PositionDto>(positionBase(org.id), {
        json: {
          code: `TEST-POS-${id}`,
          titleEn: `Position ${id}`,
          titleAr: "وظيفة اختبار",
          ...overrides,
        },
      }),
      201
    )
  }

  async function createBranch(
    owner: TestUser,
    org: TestOrganization,
    overrides: Record<string, unknown> = {}
  ): Promise<BranchDto> {
    const id = uniqueId()
    return expectOk(
      await owner.api.post<BranchDto>(branchBase(org.id), {
        json: {
          code: `TEST-BRANCH-${id}`,
          name: `Branch ${id}`,
          ...overrides,
        },
      }),
      201
    )
  }

  async function createGrade(
    owner: TestUser,
    org: TestOrganization,
    overrides: Record<string, unknown> = {}
  ): Promise<GradeDto> {
    const id = uniqueId()
    return expectOk(
      await owner.api.post<GradeDto>(gradeBase(org.id), {
        json: {
          code: `TEST-GRADE-${id}`,
          name: `Grade ${id}`,
          rank: 1,
          ...overrides,
        },
      }),
      201
    )
  }

  async function createEmployee(
    owner: TestUser,
    org: TestOrganization,
    overrides: Record<string, unknown> = {}
  ): Promise<EmployeeDto> {
    const id = uniqueId()
    return expectOk(
      await owner.api.post<EmployeeDto>(employeeBase(org.id), {
        json: {
          firstNameEn: `Emp ${id}`,
          lastNameEn: "Test",
          firstNameAr: "موظف",
          lastNameAr: "اختبار",
          hireDate: "2026-01-05",
          ...overrides,
        },
      }),
      201
    )
  }

  async function activateEmployee(
    owner: TestUser,
    org: TestOrganization,
    employeeId: string
  ): Promise<void> {
    await expectOk(
      await owner.api.patch<EmployeeDto>(
        `${employeeBase(org.id)}/${employeeId}`,
        { json: { status: "ACTIVE" } }
      ),
      200
    )
  }

  /* ------------------------------------------------------------------ Authentication */
  describe("authentication", () => {
    it("rejects every org-structure route without a token", async () => {
      const dept = departmentBase(ZERO_ORG)
      const pos = positionBase(ZERO_ORG)
      const branch = branchBase(ZERO_ORG)
      const grade = gradeBase(ZERO_ORG)
      const id = randomUUID()
      for (const base of [dept, pos, branch, grade]) {
        expectFailure(await t.anonymous.get(base), 401)
        expectFailure(await t.anonymous.get(`${base}/options`), 401)
        expectFailure(await t.anonymous.post(base, { json: {} }), 401)
        expectFailure(await t.anonymous.get(`${base}/${id}`), 401)
        expectFailure(
          await t.anonymous.patch(`${base}/${id}`, { json: {} }),
          401
        )
        expectFailure(await t.anonymous.delete(`${base}/${id}`), 401)
      }
      expectFailure(await t.anonymous.get(orgChartBase(ZERO_ORG)), 401)
    })
  })

  /* ------------------------------------------------------------------ Authorization */
  describe("authorization", () => {
    it("rejects a user outside the organization on every read and write", async () => {
      const { owner, org } = await createHrTenant()
      const outsider = await createUser(t.app)
      const department = await createDepartment(owner, org)
      const position = await createPosition(owner, org)
      const branch = await createBranch(owner, org)
      const grade = await createGrade(owner, org)

      // Create/patch bodies must be valid for the resource: request
      // validation runs before the service's permission check, so an
      // empty or wrong-field body would 422 instead of 403 (employee
      // precedent: outsider patch sends a valid field).
      for (const [base, id, postBody, patchBody] of [
        [
          departmentBase(org.id),
          department.id,
          { code: "X", nameEn: "Nope", nameAr: "لا" },
          { nameEn: "x" },
        ],
        [
          positionBase(org.id),
          position.id,
          { code: "X", titleEn: "Nope", titleAr: "لا" },
          { titleEn: "x" },
        ],
        [
          branchBase(org.id),
          branch.id,
          { code: "X", name: "Nope" },
          { name: "x" },
        ],
        [
          gradeBase(org.id),
          grade.id,
          { code: "X", name: "Nope", rank: 1 },
          { name: "x" },
        ],
      ] as const) {
        expectFailure(await outsider.api.get(base), 403)
        expectFailure(await outsider.api.get(`${base}/options`), 403)
        expectFailure(await outsider.api.get(`${base}/${id}`), 403)
        expectFailure(
          await outsider.api.post(base, {
            json: postBody,
          }),
          403
        )
        expectFailure(
          await outsider.api.patch(`${base}/${id}`, { json: patchBody }),
          403
        )
        expectFailure(await outsider.api.delete(`${base}/${id}`), 403)
      }
      expectFailure(await outsider.api.get(orgChartBase(org.id)), 403)
    })
  })

  /* ------------------------------------------------------------------ Entitlement */
  describe("entitlement", () => {
    it("blocks writes while hr_core is disabled but leaves reads open", async () => {
      // Since #1919 a fresh org starts on Pro, which includes hr_core, so the module is disabled
      // explicitly: this test is about the gate, not about what the starting plan happens to grant.
      const { owner, org } = await createHrTenant()
      await disableHrCore(org.id)

      await expectFailure(
        await owner.api.post(departmentBase(org.id), {
          json: {
            code: "TEST-DEPT-LOCKED",
            nameEn: "Locked",
            nameAr: "مقفل",
          },
        }),
        403,
        OrgStructureErrorCode.HR_DEPARTMENT_MODULE_DISABLED
      )
      await expectFailure(
        await owner.api.post(positionBase(org.id), {
          json: {
            code: "TEST-POS-LOCKED",
            titleEn: "Locked",
            titleAr: "مقفل",
          },
        }),
        403,
        OrgStructureErrorCode.HR_POSITION_MODULE_DISABLED
      )
      await expectFailure(
        await owner.api.post(branchBase(org.id), {
          json: { code: "TEST-BRANCH-LOCKED", name: "Locked" },
        }),
        403,
        OrgStructureErrorCode.HR_BRANCH_MODULE_DISABLED
      )
      await expectFailure(
        await owner.api.post(gradeBase(org.id), {
          json: { code: "TEST-GRADE-LOCKED", name: "Locked", rank: 1 },
        }),
        403,
        OrgStructureErrorCode.HR_GRADE_MODULE_DISABLED
      )

      // Reads are NOT gated: data stays readable while disabled.
      const list = expectOk(
        await owner.api.get<DepartmentOffsetListResponse>(
          departmentBase(org.id),
          { query: { page: 1, pageSize: 20 } }
        ),
        200
      )
      expect(list.total).toBe(0)
      const chart = expectOk(
        await owner.api.get<OrgChartResponse>(orgChartBase(org.id)),
        200
      )
      expect(chart.departments).toEqual([])
    })

    it("retains data while disabled and restores writes on re-enable (H11)", async () => {
      const { owner, org } = await createHrTenant()
      const department = await createDepartment(owner, org)

      await disableHrCore(org.id)

      await expectFailure(
        await owner.api.post(departmentBase(org.id), {
          json: {
            code: "TEST-DEPT-STILL-LOCKED",
            nameEn: "Still",
            nameAr: "مازال",
          },
        }),
        403,
        OrgStructureErrorCode.HR_DEPARTMENT_MODULE_DISABLED
      )

      // Reads stay open and see the exact prior rows.
      const fetched = expectOk(
        await owner.api.get<DepartmentDto>(
          `${departmentBase(org.id)}/${department.id}`
        ),
        200
      )
      expect(fetched).toMatchObject({
        id: department.id,
        nameEn: department.nameEn,
        status: "ACTIVE",
      })

      // Re-enable restores the exact prior state: same row, writes work.
      await enableHrCore(org.id)
      const updated = expectOk(
        await owner.api.patch<DepartmentDto>(
          `${departmentBase(org.id)}/${department.id}`,
          { json: { nameEn: "Re-enabled Dept" } }
        ),
        200
      )
      expect(updated.nameEn).toBe("Re-enabled Dept")
    })
  })

  /* ------------------------------------------------------------------ Lifecycle */
  describe("lifecycle", () => {
    it("creates, reads, lists, options, updates, deletes, then 404s — per resource", async () => {
      const { owner, org } = await createHrTenant()
      const id = uniqueId()

      // Department
      const dept = expectOk(
        await owner.api.post<DepartmentDto>(departmentBase(org.id), {
          json: {
            code: `TEST-DEPT-${id}`,
            nameEn: `Dept ${id}`,
            nameAr: "قسم",
          },
        }),
        201
      )
      expect(dept).toMatchObject({
        orgId: org.id,
        status: "ACTIVE",
        code: `TEST-DEPT-${id}`,
      })
      const deptFetched = expectOk(
        await owner.api.get<DepartmentDto>(
          `${departmentBase(org.id)}/${dept.id}`
        ),
        200
      )
      expect(deptFetched.id).toBe(dept.id)
      const deptList = expectOk(
        await owner.api.get<DepartmentOffsetListResponse>(
          departmentBase(org.id),
          { query: { page: 1, pageSize: 20 } }
        ),
        200
      )
      expect(deptList.items.map((d) => d.id)).toContain(dept.id)
      const deptOptions = expectOk(
        await owner.api.get<OptionListResponse>(
          `${departmentBase(org.id)}/options`,
          { query: { limit: 10 } }
        ),
        200
      )
      expect(deptOptions.items.map((o) => o.id)).toContain(dept.id)
      expect(deptOptions.items.find((o) => o.id === dept.id)?.name).toBe(
        `Dept ${id}`
      )
      const deptUpdated = expectOk(
        await owner.api.patch<DepartmentDto>(
          `${departmentBase(org.id)}/${dept.id}`,
          { json: { nameEn: `Dept Updated ${id}` } }
        ),
        200
      )
      expect(deptUpdated.nameEn).toBe(`Dept Updated ${id}`)
      const deptDeleted = expectOk(
        await owner.api.delete<{ id: string }>(
          `${departmentBase(org.id)}/${dept.id}`
        ),
        200
      )
      expect(deptDeleted.id).toBe(dept.id)
      await expectFailure(
        await owner.api.get(`${departmentBase(org.id)}/${dept.id}`),
        404,
        OrgStructureErrorCode.HR_DEPARTMENT_NOT_FOUND
      )

      // Position
      const pos = await createPosition(owner, org)
      const posFetched = expectOk(
        await owner.api.get<PositionDto>(
          `${positionBase(org.id)}/${pos.id}`
        ),
        200
      )
      expect(posFetched).toMatchObject({
        vacancyCount: null,
        headcountExceeded: false,
      })
      const posUpdated = expectOk(
        await owner.api.patch<PositionDto>(
          `${positionBase(org.id)}/${pos.id}`,
          { json: { headcountPlanned: 2 } }
        ),
        200
      )
      expect(posUpdated.vacancyCount).toBe(2)
      const posDeleted = expectOk(
        await owner.api.delete<{ id: string }>(
          `${positionBase(org.id)}/${pos.id}`
        ),
        200
      )
      expect(posDeleted.id).toBe(pos.id)
      await expectFailure(
        await owner.api.get(`${positionBase(org.id)}/${pos.id}`),
        404,
        OrgStructureErrorCode.HR_POSITION_NOT_FOUND
      )

      // Branch
      const branch = await createBranch(owner, org)
      const branchDeleted = expectOk(
        await owner.api.delete<{ id: string }>(
          `${branchBase(org.id)}/${branch.id}`
        ),
        200
      )
      expect(branchDeleted.id).toBe(branch.id)
      await expectFailure(
        await owner.api.get(`${branchBase(org.id)}/${branch.id}`),
        404,
        OrgStructureErrorCode.HR_BRANCH_NOT_FOUND
      )

      // Grade
      const grade = await createGrade(owner, org, {
        salaryBandMin: 1000000,
        salaryBandMax: 2000000,
      })
      expect(grade.salaryBandMin).toBe(1000000)
      const gradeDeleted = expectOk(
        await owner.api.delete<{ id: string }>(
          `${gradeBase(org.id)}/${grade.id}`
        ),
        200
      )
      expect(gradeDeleted.id).toBe(grade.id)
      await expectFailure(
        await owner.api.get(`${gradeBase(org.id)}/${grade.id}`),
        404,
        OrgStructureErrorCode.HR_GRADE_NOT_FOUND
      )
    })

    it("refuses a department parent cycle (SPEC §4 R1, AC2)", async () => {
      const { owner, org } = await createHrTenant()
      const parent = await createDepartment(owner, org)
      const child = await createDepartment(owner, org, {
        parentId: parent.id,
      })

      await expectFailure(
        await owner.api.patch(`${departmentBase(org.id)}/${parent.id}`, {
          json: { parentId: child.id },
        }),
        409,
        OrgStructureErrorCode.HR_DEPARTMENT_CYCLE
      )
    })

    it("refuses to delete a department referenced by an employee (SPEC §4 R2, AC3)", async () => {
      const { owner, org } = await createHrTenant()
      const department = await createDepartment(owner, org)
      await createEmployee(owner, org, { departmentId: department.id })

      await expectFailure(
        await owner.api.delete(`${departmentBase(org.id)}/${department.id}`),
        409,
        OrgStructureErrorCode.HR_DEPARTMENT_REFERENCED
      )

      // INACTIVE is the way out.
      const retired = expectOk(
        await owner.api.patch<DepartmentDto>(
          `${departmentBase(org.id)}/${department.id}`,
          { json: { status: "INACTIVE" } }
        ),
        200
      )
      expect(retired.status).toBe("INACTIVE")
    })

    it("refuses to delete a position held by an employee (SPEC §4 R2, AC3)", async () => {
      const { owner, org } = await createHrTenant()
      const position = await createPosition(owner, org)
      await createEmployee(owner, org, { positionId: position.id })

      await expectFailure(
        await owner.api.delete(`${positionBase(org.id)}/${position.id}`),
        409,
        OrgStructureErrorCode.HR_POSITION_REFERENCED
      )
    })

    it("refuses to delete a grade used by a position (SPEC §4 R2, AC3)", async () => {
      const { owner, org } = await createHrTenant()
      const grade = await createGrade(owner, org)
      await createPosition(owner, org, { gradeId: grade.id })

      await expectFailure(
        await owner.api.delete(`${gradeBase(org.id)}/${grade.id}`),
        409,
        OrgStructureErrorCode.HR_GRADE_REFERENCED
      )
    })

    it("refuses to delete a department with child departments (R2)", async () => {
      const { owner, org } = await createHrTenant()
      const parent = await createDepartment(owner, org)
      await createDepartment(owner, org, { parentId: parent.id })

      await expectFailure(
        await owner.api.delete(`${departmentBase(org.id)}/${parent.id}`),
        409,
        OrgStructureErrorCode.HR_DEPARTMENT_REFERENCED
      )
    })

    it("computes position vacancy from ACTIVE holders over HTTP (R3)", async () => {
      const { owner, org } = await createHrTenant()
      const position = await createPosition(owner, org, {
        headcountPlanned: 2,
      })
      const first = await createEmployee(owner, org, {
        positionId: position.id,
      })
      await activateEmployee(owner, org, first.id)
      const second = await createEmployee(owner, org, {
        positionId: position.id,
      })
      await activateEmployee(owner, org, second.id)
      // A DRAFT holder does not count.
      await createEmployee(owner, org, { positionId: position.id })

      const fetched = expectOk(
        await owner.api.get<PositionDto>(
          `${positionBase(org.id)}/${position.id}`
        ),
        200
      )
      expect(fetched.vacancyCount).toBe(0)
      expect(fetched.headcountExceeded).toBe(false)

      const third = await createEmployee(owner, org, {
        positionId: position.id,
      })
      await activateEmployee(owner, org, third.id)
      const exceeded = expectOk(
        await owner.api.get<PositionDto>(
          `${positionBase(org.id)}/${position.id}`
        ),
        200
      )
      expect(exceeded.vacancyCount).toBe(0)
      expect(exceeded.headcountExceeded).toBe(true)
    })
  })

  /* ------------------------------------------------------------------ Conflicts & Validation */
  describe("conflicts and validation", () => {
    it("returns 404 NOT_FOUND for unknown ids on every id route", async () => {
      const { owner, org } = await createHrTenant()
      const unknown = randomUUID()
      // The patch body must be valid for the resource: request validation
      // ("at least one field") runs before the service's not-found check,
      // so a wrong-field body would 422 instead of 404 (employee
      // precedent: unknown-id patch sends a valid field).
      const cases: [
        string,
        OrgStructureErrorCode,
        Record<string, unknown>,
      ][] = [
        [
          departmentBase(org.id),
          OrgStructureErrorCode.HR_DEPARTMENT_NOT_FOUND,
          { nameEn: "x" },
        ],
        [
          positionBase(org.id),
          OrgStructureErrorCode.HR_POSITION_NOT_FOUND,
          { titleEn: "x" },
        ],
        [
          branchBase(org.id),
          OrgStructureErrorCode.HR_BRANCH_NOT_FOUND,
          { name: "x" },
        ],
        [
          gradeBase(org.id),
          OrgStructureErrorCode.HR_GRADE_NOT_FOUND,
          { name: "x" },
        ],
      ]
      for (const [base, code, patchBody] of cases) {
        await expectFailure(
          await owner.api.get(`${base}/${unknown}`),
          404,
          code
        )
        await expectFailure(
          await owner.api.patch(`${base}/${unknown}`, {
            json: patchBody,
          }),
          404,
          code
        )
        await expectFailure(await owner.api.delete(`${base}/${unknown}`), 404, code)
      }
    })

    it("refuses duplicate codes per resource with 409 (D-ORG-1)", async () => {
      const { owner, org } = await createHrTenant()
      const department = await createDepartment(owner, org)
      await expectFailure(
        await owner.api.post(departmentBase(org.id), {
          json: {
            code: department.code,
            nameEn: "Copy",
            nameAr: "نسخة",
          },
        }),
        409,
        OrgStructureErrorCode.HR_DEPARTMENT_CODE_CONFLICT
      )
      const position = await createPosition(owner, org)
      await expectFailure(
        await owner.api.post(positionBase(org.id), {
          json: {
            code: position.code,
            titleEn: "Copy",
            titleAr: "نسخة",
          },
        }),
        409,
        OrgStructureErrorCode.HR_POSITION_CODE_CONFLICT
      )
      const branch = await createBranch(owner, org)
      await expectFailure(
        await owner.api.post(branchBase(org.id), {
          json: { code: branch.code, name: "Copy" },
        }),
        409,
        OrgStructureErrorCode.HR_BRANCH_CODE_CONFLICT
      )
      const grade = await createGrade(owner, org)
      await expectFailure(
        await owner.api.post(gradeBase(org.id), {
          json: { code: grade.code, name: "Copy", rank: 1 },
        }),
        409,
        OrgStructureErrorCode.HR_GRADE_CODE_CONFLICT
      )
    })

    it("refuses a grade band with min above max with 422 VALIDATION_ERROR at the route", async () => {
      const { owner, org } = await createHrTenant()
      const id = uniqueId()
      await expectFailure(
        await owner.api.post(gradeBase(org.id), {
          json: {
            code: `TEST-GRADE-${id}`,
            name: "Bad band",
            rank: 1,
            salaryBandMin: 9000000,
            salaryBandMax: 5000000,
          },
        }),
        422,
        "VALIDATION_ERROR"
      )
    })

    it("rejects malformed create bodies with 422 VALIDATION_ERROR", async () => {
      const { owner, org } = await createHrTenant()
      await expectFailure(
        await owner.api.post(departmentBase(org.id), {
          json: { nameEn: "Only" },
        }),
        422,
        "VALIDATION_ERROR"
      )
      // A status is not a create field (departments start ACTIVE), so a
      // stray `status` key is stripped by zod — a malformed body needs a
      // field the schema actually validates, e.g. a non-uuid parentId.
      await expectFailure(
        await owner.api.post(departmentBase(org.id), {
          json: {
            code: "TEST-DEPT-BAD",
            nameEn: "Bad",
            nameAr: "سيئ",
            parentId: "not-a-uuid",
          },
        }),
        422,
        "VALIDATION_ERROR"
      )
    })
  })

  /* ------------------------------------------------------------------ Listing */
  describe("listing", () => {
    it("paginates, filters by status/parent/department/grade, and searches", async () => {
      const { owner, org } = await createHrTenant()
      const id = uniqueId()

      const first = await createDepartment(owner, org, {
        nameEn: `Zebra ${id}`,
      })
      const second = await createDepartment(owner, org, {
        nameEn: `Apple ${id}`,
        parentId: first.id,
      })
      await expectOk(
        await owner.api.patch<DepartmentDto>(
          `${departmentBase(org.id)}/${second.id}`,
          { json: { status: "INACTIVE" } }
        ),
        200
      )

      const page1 = expectOk(
        await owner.api.get<DepartmentOffsetListResponse>(
          departmentBase(org.id),
          { query: { page: 1, pageSize: 1 } }
        ),
        200
      )
      expect(page1.total).toBe(2)
      expect(page1.items).toHaveLength(1)

      const inactive = expectOk(
        await owner.api.get<DepartmentOffsetListResponse>(
          departmentBase(org.id),
          { query: { page: 1, pageSize: 20, status: "INACTIVE" } }
        ),
        200
      )
      expect(inactive.total).toBe(1)
      expect(inactive.items[0]?.id).toBe(second.id)

      const byParent = expectOk(
        await owner.api.get<DepartmentOffsetListResponse>(
          departmentBase(org.id),
          { query: { page: 1, pageSize: 20, parentId: first.id } }
        ),
        200
      )
      expect(byParent.total).toBe(1)
      expect(byParent.items[0]?.id).toBe(second.id)

      const searched = expectOk(
        await owner.api.get<DepartmentOffsetListResponse>(
          departmentBase(org.id),
          { query: { page: 1, pageSize: 20, search: `zebra ${id}` } }
        ),
        200
      )
      expect(searched.total).toBe(1)
      expect(searched.items[0]?.id).toBe(first.id)

      const grade = await createGrade(owner, org)
      const pos = await createPosition(owner, org, {
        departmentId: first.id,
        gradeId: grade.id,
      })
      const byDepartment = expectOk(
        await owner.api.get<PositionOffsetListResponse>(positionBase(org.id), {
          query: { page: 1, pageSize: 20, departmentId: first.id },
        }),
        200
      )
      expect(byDepartment.total).toBe(1)
      expect(byDepartment.items[0]?.id).toBe(pos.id)
      const byGrade = expectOk(
        await owner.api.get<PositionOffsetListResponse>(positionBase(org.id), {
          query: { page: 1, pageSize: 20, gradeId: grade.id },
        }),
        200
      )
      expect(byGrade.total).toBe(1)
    })

    it("cursor-paginates options and searches them", async () => {
      const { owner, org } = await createHrTenant()
      const id = uniqueId()

      const first = await createGrade(owner, org, { name: `Opt A ${id}` })
      const second = await createGrade(owner, org, { name: `Opt B ${id}` })

      const page1 = expectOk(
        await owner.api.get<OptionListResponse>(`${gradeBase(org.id)}/options`, {
          query: { limit: 1 },
        }),
        200
      )
      expect(page1.items).toHaveLength(1)
      expect(page1.nextCursor).not.toBeNull()

      const page2 = expectOk(
        await owner.api.get<OptionListResponse>(`${gradeBase(org.id)}/options`, {
          query: { limit: 1, cursor: page1.nextCursor ?? undefined },
        }),
        200
      )
      expect(page2.items).toHaveLength(1)
      expect(page2.items[0]?.id).not.toBe(page1.items[0]?.id)
      expect([first.id, second.id]).toContain(page2.items[0]?.id)

      const searched = expectOk(
        await owner.api.get<OptionListResponse>(`${gradeBase(org.id)}/options`, {
          query: { limit: 10, search: `opt b ${id}` },
        }),
        200
      )
      expect(searched.items.map((o) => o.id)).toEqual([second.id])
    })
  })

  /* ------------------------------------------------------------------ Tenant Isolation */
  describe("tenant isolation", () => {
    it("keeps Org A's records out of Org B's lists, options and gets (H14)", async () => {
      const { owner: ownerA, org: orgA } = await createHrTenant()
      const { owner: ownerB, org: orgB } = await createHrTenant()

      const departmentA = await createDepartment(ownerA, orgA)
      const positionA = await createPosition(ownerA, orgA)

      // Owner B cannot read them (403, not 404: existence is not hidden).
      await expectFailure(
        await ownerB.api.get(
          `${departmentBase(orgA.id)}/${departmentA.id}`
        ),
        403
      )

      const listB = expectOk(
        await ownerB.api.get<DepartmentOffsetListResponse>(
          departmentBase(orgB.id),
          { query: { page: 1, pageSize: 20 } }
        ),
        200
      )
      expect(listB.items.map((d) => d.id)).not.toContain(departmentA.id)

      const optionsB = expectOk(
        await ownerB.api.get<OptionListResponse>(
          `${positionBase(orgB.id)}/options`,
          { query: { limit: 10 } }
        ),
        200
      )
      expect(optionsB.items.map((o) => o.id)).not.toContain(positionA.id)

      const chartB = expectOk(
        await ownerB.api.get<OrgChartResponse>(orgChartBase(orgB.id)),
        200
      )
      expect(chartB.departments).toEqual([])
    })
  })

  /* ------------------------------------------------------------------ Sensitive fields */
  describe("sensitive fields", () => {
    it("never carries salary bands in grade list items (SPEC R3)", async () => {
      const { owner, org } = await createHrTenant()
      await createGrade(owner, org, {
        salaryBandMin: 1000000,
        salaryBandMax: 2000000,
      })

      const list = expectOk(
        await owner.api.get<GradeOffsetListResponse>(gradeBase(org.id), {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(list.total).toBe(1)
      const item = list.items[0] as Record<string, unknown>
      expect(item).not.toHaveProperty("salaryBandMin")
      expect(item).not.toHaveProperty("salaryBandMax")
    })

    it("returns full salary bands to the owner, who holds read_sensitive (D-ORG-10)", async () => {
      const { owner, org } = await createHrTenant()
      const created = await createGrade(owner, org, {
        salaryBandMin: 1234567,
        salaryBandMax: 2345678,
      })

      const fetched = expectOk(
        await owner.api.get<GradeDto>(`${gradeBase(org.id)}/${created.id}`),
        200
      )
      expect(fetched.salaryBandMin).toBe(1234567)
      expect(fetched.salaryBandMax).toBe(2345678)

      // The create response and this detail read each disclosed the
      // band: one sensitive_read row per disclosure (D-SEC-2), with
      // allowlisted metadata and no band values.
      const rows = await db
        .select()
        .from(organizationActivityLogs)
        .where(
          and(
            eq(organizationActivityLogs.orgId, org.id),
            eq(organizationActivityLogs.resourceId, created.id),
            eq(organizationActivityLogs.action, "hr_grade.sensitive_read")
          )
        )
      expect(rows).toHaveLength(2)
      expect(rows.map((r) => r.metadata.surface).sort()).toEqual([
        "create",
        "detail",
      ])
      const detail = rows.find((r) => r.metadata.surface === "detail")
      expect(detail).toMatchObject({
        orgId: org.id,
        resource: "hr_grade",
        resourceId: created.id,
        metadata: { grant: "read_sensitive:hr-grade", surface: "detail" },
      })
      expect(detail?.actorId).not.toBeNull()
      const serialized = JSON.stringify(rows)
      expect(serialized).not.toContain("1234567")
      expect(serialized).not.toContain("2345678")
    })

    it("writes audit rows with no sensitive values (SPEC R3 / H7)", async () => {
      const { owner, org } = await createHrTenant()
      const created = await createGrade(owner, org, {
        salaryBandMin: 1234567,
        salaryBandMax: 2345678,
      })
      await expectOk(
        await owner.api.patch<GradeDto>(`${gradeBase(org.id)}/${created.id}`, {
          json: { status: "INACTIVE" },
        }),
        200
      )

      const rows = await db
        .select()
        .from(organizationActivityLogs)
        .where(
          and(
            eq(organizationActivityLogs.orgId, org.id),
            eq(organizationActivityLogs.resourceId, created.id)
          )
        )
      expect(rows).toHaveLength(4)
      expect(rows.map((r) => r.action).sort()).toEqual([
        "hr_grade.created",
        "hr_grade.sensitive_read",
        "hr_grade.sensitive_read",
        "hr_grade.updated",
      ])
      expect(
        rows
          .filter((r) => r.action === "hr_grade.sensitive_read")
          .map((r) => r.metadata.surface)
          .sort()
      ).toEqual(["create", "update"])
      for (const row of rows.filter(
        (r) => r.action === "hr_grade.sensitive_read"
      )) {
        expect(row.metadata).toEqual({
          grant: "read_sensitive:hr-grade",
          surface: row.metadata.surface,
        })
      }
      const serialized = JSON.stringify(rows)
      expect(serialized).not.toContain("1234567")
      expect(serialized).not.toContain("2345678")
    })

    // NOTE — masked get over HTTP is not exercised here: it needs an org
    // member who holds `read:hr-grade` but NOT `read_sensitive:hr-grade`,
    // and building such a member needs the invitation flow plus a role
    // assignment (`setMemberRoles`) — a fixture #464 owns. Masking
    // itself is fully covered in `__tests__/org-structure.service.spec.ts`
    // with a per-key FakePermissionChecker (band null without the grant,
    // full values with it).
  })

  /* ------------------------------------------------------------------ Org chart */
  describe("org chart", () => {
    it("returns the department tree with manager nesting, no sensitive fields (AC4)", async () => {
      const { owner, org } = await createHrTenant()
      const root = await createDepartment(owner, org)
      const child = await createDepartment(owner, org, { parentId: root.id })
      const position = await createPosition(owner, org, {
        departmentId: root.id,
      })
      const manager = await createEmployee(owner, org, {
        departmentId: root.id,
        positionId: position.id,
      })
      await createEmployee(owner, org, {
        departmentId: root.id,
        positionId: position.id,
        managerId: manager.id,
      })
      await createEmployee(owner, org, { departmentId: child.id })

      const chart = expectOk(
        await owner.api.get<OrgChartResponse>(orgChartBase(org.id)),
        200
      )
      expect(chart.depth).toBe(2)
      expect(chart.depthCap).toBe(10)
      expect(chart.truncated).toBe(false)
      expect(chart.departments).toHaveLength(1)
      const rootNode = chart.departments[0]
      expect(rootNode?.children).toHaveLength(1)
      expect(rootNode?.children[0]?.employees).toHaveLength(1)
      expect(rootNode?.employees).toHaveLength(1)
      expect(rootNode?.employees[0]?.reports).toHaveLength(1)
      const serialized = JSON.stringify(chart)
      expect(serialized).not.toContain("nationalId")
      expect(serialized).not.toContain("birthDate")
      expect(serialized).not.toContain("salaryBand")
    })

    it("shows the head employee on the department node (D-ORG-9 link)", async () => {
      const { owner, org } = await createHrTenant()
      const head = await createEmployee(owner, org)
      const department = await createDepartment(owner, org, {
        headEmployeeId: head.id,
      })

      const chart = expectOk(
        await owner.api.get<OrgChartResponse>(orgChartBase(org.id)),
        200
      )
      expect(chart.departments[0]?.id).toBe(department.id)
      expect(chart.departments[0]?.headEmployee).toMatchObject({
        id: head.id,
        name: expect.stringContaining("Emp"),
      })
    })

    // NOTE — "own" and "direct-reports" over HTTP need scoped role
    // grants (D-HR-22, #464): no scoped grants exist yet, so the
    // default resolver returns "all" for every actor. Both scopes are
    // covered in `__tests__/org-structure.service.spec.ts` with
    // FakeScopeResolver; add HTTP tests here when #464 lands the
    // grants and a member fixture.
  })

  /* ------------------------------------------------------------------ Scope */
  describe("scope", () => {
    it("owner (all scope) sees every record in the org (D-EMP-8)", async () => {
      const { owner, org } = await createHrTenant()
      const first = await createDepartment(owner, org)
      const second = await createDepartment(owner, org)

      const list = expectOk(
        await owner.api.get<DepartmentOffsetListResponse>(
          departmentBase(org.id),
          { query: { page: 1, pageSize: 20 } }
        ),
        200
      )
      expect(list.total).toBe(2)
      expect(list.items.map((d) => d.id).sort()).toEqual(
        [first.id, second.id].sort()
      )
    })

    // NOTE — "own" and "direct-reports" over HTTP need scoped role
    // grants (D-HR-22, #464): no scoped grants exist yet, so the
    // default resolver returns "all" for every actor. Both scopes are
    // covered in `__tests__/org-structure.service.spec.ts` with
    // FakeScopeResolver; add HTTP tests here when #464 lands the
    // grants and a member fixture.
  })
})

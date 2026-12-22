import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { and, eq } from "drizzle-orm"
import type {
  EmployeeDto,
  EmployeeOffsetListResponse,
} from "@avuny/contracts/employee"
import { EmployeeErrorCode } from "@avuny/contracts/employee"
import type { OptionListResponse } from "@avuny/contracts"
import {
  hrEmployeeJobHistory,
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

describe("employee routes (integration)", { timeout: 120_000 }, () => {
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
      "integration test: enable hr_core for employee tests"
    )
  }

  async function disableHrCore(orgId: string): Promise<void> {
    await setHrCoreOverride(
      orgId,
      false,
      "integration test: disable hr_core for employee tests"
    )
  }

  /** Fresh tenant with the `hr_core` module enabled (fresh orgs have it locked). */
  async function createHrTenant(): Promise<{
    owner: TestUser
    org: TestOrganization
  }> {
    const { owner, org } = await createUserWithOrganization(t.app)
    await enableHrCore(org.id)
    return { owner, org }
  }

  function employeeBase(orgId: string): string {
    return `/employee/organizations/${orgId}/hr/employees`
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
          nationalId: `TEST-${id}`,
          birthDate: "1990-05-01",
          hireDate: "2026-01-05",
          ...overrides,
        },
      }),
      201
    )
  }

  /* ------------------------------------------------------------------ Authentication */
  describe("authentication", () => {
    it("rejects every employee route without a token", async () => {
      const base = employeeBase(ZERO_ORG)
      const employeeId = randomUUID()
      expectFailure(await t.anonymous.get(base), 401)
      expectFailure(await t.anonymous.get(`${base}/options`), 401)
      expectFailure(await t.anonymous.post(base, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${base}/${employeeId}`), 401)
      expectFailure(
        await t.anonymous.patch(`${base}/${employeeId}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${base}/${employeeId}`), 401)
      expectFailure(
        await t.anonymous.post(`${base}/${employeeId}/terminate`, {
          json: { reason: "x" },
        }),
        401
      )
    })
  })

  /* ------------------------------------------------------------------ Authorization */
  describe("authorization", () => {
    it("rejects a user outside the organization on every read and write", async () => {
      const { owner, org } = await createHrTenant()
      const outsider = await createUser(t.app)
      const employee = await createEmployee(owner, org)
      const base = employeeBase(org.id)

      // Reads: 403 (the permission check runs before any data is touched).
      expectFailure(await outsider.api.get(base), 403)
      expectFailure(await outsider.api.get(`${base}/options`), 403)
      expectFailure(await outsider.api.get(`${base}/${employee.id}`), 403)

      // Writes: 403, including terminate.
      expectFailure(
        await outsider.api.post(base, {
          json: {
            firstNameEn: "Nope",
            lastNameEn: "Nope",
            firstNameAr: "لا",
            lastNameAr: "لا",
            hireDate: "2026-01-05",
          },
        }),
        403
      )
      expectFailure(
        await outsider.api.patch(`${base}/${employee.id}`, {
          json: { firstNameEn: "Nope" },
        }),
        403
      )
      expectFailure(await outsider.api.delete(`${base}/${employee.id}`), 403)
      expectFailure(
        await outsider.api.post(`${base}/${employee.id}/terminate`, {
          json: { reason: "x" },
        }),
        403
      )
    })
  })

  /* ------------------------------------------------------------------ Entitlement */
  describe("entitlement", () => {
    it("blocks writes while hr_core is disabled but leaves reads open", async () => {
      // Since #1919 a fresh org starts on Pro, which includes hr_core, so the module is disabled
      // explicitly: this test is about the gate, not about what the starting plan happens to grant.
      const { owner, org } = await createHrTenant()
      await disableHrCore(org.id)
      const base = employeeBase(org.id)

      await expectFailure(
        await owner.api.post(base, {
          json: {
            firstNameEn: "Locked",
            lastNameEn: "Out",
            firstNameAr: "مقفل",
            lastNameAr: "خارج",
            hireDate: "2026-01-05",
          },
        }),
        403,
        EmployeeErrorCode.HR_EMPLOYEE_MODULE_DISABLED
      )

      // Reads are NOT gated: data stays readable while disabled.
      const list = expectOk(
        await owner.api.get<EmployeeOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(list.total).toBe(0)
    })

    it("retains data while disabled and restores writes on re-enable (H11)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const base = employeeBase(org.id)

      await disableHrCore(org.id)

      await expectFailure(
        await owner.api.post(base, {
          json: {
            firstNameEn: "Still",
            lastNameEn: "Locked",
            firstNameAr: "مازال",
            lastNameAr: "مقفل",
            hireDate: "2026-01-05",
          },
        }),
        403,
        EmployeeErrorCode.HR_EMPLOYEE_MODULE_DISABLED
      )
      await expectFailure(
        await owner.api.post(`${base}/${employee.id}/terminate`, {
          json: { reason: "x" },
        }),
        403,
        EmployeeErrorCode.HR_EMPLOYEE_MODULE_DISABLED
      )

      // Reads stay open and see the exact prior rows.
      const fetched = expectOk(
        await owner.api.get<EmployeeDto>(`${base}/${employee.id}`),
        200
      )
      expect(fetched).toMatchObject({
        id: employee.id,
        firstNameEn: employee.firstNameEn,
        status: "DRAFT",
      })

      // Re-enable restores the exact prior state: same row, writes work.
      await enableHrCore(org.id)
      const updated = expectOk(
        await owner.api.patch<EmployeeDto>(`${base}/${employee.id}`, {
          json: { firstNameEn: "Ada Re-enabled" },
        }),
        200
      )
      expect(updated.firstNameEn).toBe("Ada Re-enabled")
    })
  })

  /* ------------------------------------------------------------------ Lifecycle */
  describe("lifecycle", () => {
    it("creates, reads, lists, options, updates, deletes, then 404s", async () => {
      const { owner, org } = await createHrTenant()
      const base = employeeBase(org.id)
      const id = uniqueId()

      const created = expectOk(
        await owner.api.post<EmployeeDto>(base, {
          json: {
            firstNameEn: `Ada ${id}`,
            lastNameEn: "Lovelace",
            firstNameAr: "أدا",
            lastNameAr: "لوفلايس",
            nationalId: `TEST-${id}`,
            birthDate: "1990-05-01",
            hireDate: "2026-01-05",
          },
        }),
        201
      )
      expect(created).toMatchObject({
        orgId: org.id,
        status: "DRAFT",
        code: "HR-EMP-000001",
        firstNameEn: `Ada ${id}`,
      })

      const fetched = expectOk(
        await owner.api.get<EmployeeDto>(`${base}/${created.id}`),
        200
      )
      expect(fetched.id).toBe(created.id)

      const list = expectOk(
        await owner.api.get<EmployeeOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(list.items.map((e) => e.id)).toContain(created.id)

      const options = expectOk(
        await owner.api.get<OptionListResponse>(`${base}/options`, {
          query: { limit: 10 },
        }),
        200
      )
      expect(options.items.map((o) => o.id)).toContain(created.id)
      expect(options.items.find((o) => o.id === created.id)?.name).toBe(
        `Ada ${id} Lovelace`
      )

      const updated = expectOk(
        await owner.api.patch<EmployeeDto>(`${base}/${created.id}`, {
          json: { firstNameEn: `Ada Updated ${id}` },
        }),
        200
      )
      expect(updated.firstNameEn).toBe(`Ada Updated ${id}`)

      const deleted = expectOk(
        await owner.api.delete<{ id: string }>(`${base}/${created.id}`),
        200
      )
      expect(deleted.id).toBe(created.id)

      await expectFailure(
        await owner.api.get(`${base}/${created.id}`),
        404,
        EmployeeErrorCode.HR_EMPLOYEE_NOT_FOUND
      )
      const afterDelete = expectOk(
        await owner.api.get<EmployeeOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(afterDelete.items.map((e) => e.id)).not.toContain(created.id)
    })

    it("activates and suspends through update.status (D-EMP-6)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const base = employeeBase(org.id)

      const activated = expectOk(
        await owner.api.patch<EmployeeDto>(`${base}/${employee.id}`, {
          json: { status: "ACTIVE" },
        }),
        200
      )
      expect(activated.status).toBe("ACTIVE")

      const suspended = expectOk(
        await owner.api.patch<EmployeeDto>(`${base}/${employee.id}`, {
          json: { status: "SUSPENDED" },
        }),
        200
      )
      expect(suspended.status).toBe("SUSPENDED")

      const reactivated = expectOk(
        await owner.api.patch<EmployeeDto>(`${base}/${employee.id}`, {
          json: { status: "ACTIVE" },
        }),
        200
      )
      expect(reactivated.status).toBe("ACTIVE")
    })

    it("terminates an ACTIVE employee, keeps history, refuses a second terminate (AC4)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const base = employeeBase(org.id)

      await expectOk(
        await owner.api.patch<EmployeeDto>(`${base}/${employee.id}`, {
          json: { status: "ACTIVE" },
        }),
        200
      )

      const terminated = expectOk(
        await owner.api.post<EmployeeDto>(`${base}/${employee.id}/terminate`, {
          json: { reason: "Role eliminated" },
        }),
        200
      )
      expect(terminated.status).toBe("TERMINATED")
      expect(terminated.terminationDate).not.toBeNull()

      // The reason lives on the job-history row (SPEC R6), not on the
      // employee DTO: hr_employees has no reason column. The
      // activation above wrote one status row too, so find the
      // termination row by its new value.
      const history = await db
        .select()
        .from(hrEmployeeJobHistory)
        .where(eq(hrEmployeeJobHistory.employeeId, employee.id))
      expect(
        history.find((h) => h.newValue === "TERMINATED")
      ).toMatchObject({
        changedField: "status",
        oldValue: "ACTIVE",
        newValue: "TERMINATED",
        reason: "Role eliminated",
      })

      // Terminated rows stay readable.
      const fetched = expectOk(
        await owner.api.get<EmployeeDto>(`${base}/${employee.id}`),
        200
      )
      expect(fetched.status).toBe("TERMINATED")

      // A second terminate is rejected.
      await expectFailure(
        await owner.api.post(`${base}/${employee.id}/terminate`, {
          json: { reason: "Again" },
        }),
        409,
        EmployeeErrorCode.HR_EMPLOYEE_ALREADY_TERMINATED
      )
    })

    it("refuses to terminate a DRAFT employee (D-EMP-6)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)

      await expectFailure(
        await owner.api.post(
          `${employeeBase(org.id)}/${employee.id}/terminate`,
          { json: { reason: "Role eliminated" } }
        ),
        409,
        EmployeeErrorCode.HR_EMPLOYEE_INVALID_TRANSITION
      )
    })

    it("refuses a manager cycle (SPEC R5, AC3)", async () => {
      const { owner, org } = await createHrTenant()
      const base = employeeBase(org.id)

      const manager = await createEmployee(owner, org)
      const report = await createEmployee(owner, org, {
        managerId: manager.id,
      })

      await expectFailure(
        await owner.api.patch(`${base}/${manager.id}`, {
          json: { managerId: report.id },
        }),
        409,
        EmployeeErrorCode.HR_EMPLOYEE_MANAGER_CYCLE
      )
    })

    it("refuses to delete a non-DRAFT employee (SPEC §5)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const base = employeeBase(org.id)

      await expectOk(
        await owner.api.patch<EmployeeDto>(`${base}/${employee.id}`, {
          json: { status: "ACTIVE" },
        }),
        200
      )

      await expectFailure(
        await owner.api.delete(`${base}/${employee.id}`),
        409,
        EmployeeErrorCode.HR_EMPLOYEE_DELETE_NOT_ALLOWED
      )
    })
  })

  /* ------------------------------------------------------------------ Conflicts & Validation */
  describe("conflicts and validation", () => {
    it("returns 404 HR_EMPLOYEE_NOT_FOUND for unknown ids on every id route", async () => {
      const { owner, org } = await createHrTenant()
      const base = employeeBase(org.id)
      const unknown = randomUUID()

      await expectFailure(
        await owner.api.get(`${base}/${unknown}`),
        404,
        EmployeeErrorCode.HR_EMPLOYEE_NOT_FOUND
      )
      await expectFailure(
        await owner.api.patch(`${base}/${unknown}`, {
          json: { firstNameEn: "x" },
        }),
        404,
        EmployeeErrorCode.HR_EMPLOYEE_NOT_FOUND
      )
      await expectFailure(
        await owner.api.delete(`${base}/${unknown}`),
        404,
        EmployeeErrorCode.HR_EMPLOYEE_NOT_FOUND
      )
      await expectFailure(
        await owner.api.post(`${base}/${unknown}/terminate`, {
          json: { reason: "x" },
        }),
        404,
        EmployeeErrorCode.HR_EMPLOYEE_NOT_FOUND
      )
    })

    it("rejects TERMINATED and ON_LEAVE targets in update with 409 (D-EMP-6/D-EMP-7)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const base = employeeBase(org.id)

      await expectFailure(
        await owner.api.patch(`${base}/${employee.id}`, {
          json: { status: "TERMINATED" },
        }),
        409,
        EmployeeErrorCode.HR_EMPLOYEE_INVALID_TRANSITION
      )
      await expectFailure(
        await owner.api.patch(`${base}/${employee.id}`, {
          json: { status: "ON_LEAVE" },
        }),
        409,
        EmployeeErrorCode.HR_EMPLOYEE_INVALID_TRANSITION
      )
    })

    it("rejects malformed create bodies with 422 VALIDATION_ERROR", async () => {
      const { owner, org } = await createHrTenant()
      const base = employeeBase(org.id)

      // Missing required firstNameEn.
      await expectFailure(
        await owner.api.post(base, { json: { lastNameEn: "Only" } }),
        422,
        "VALIDATION_ERROR"
      )
      // Unknown status enum value.
      await expectFailure(
        await owner.api.post(base, {
          json: {
            firstNameEn: "Bad",
            lastNameEn: "Status",
            status: "RETIRED",
          },
        }),
        422,
        "VALIDATION_ERROR"
      )
      // Bad birthDate shape.
      await expectFailure(
        await owner.api.post(base, {
          json: {
            firstNameEn: "Bad",
            lastNameEn: "Date",
            birthDate: "not-a-date",
          },
        }),
        422,
        "VALIDATION_ERROR"
      )
    })

    it("rejects a missing terminate reason with 422 VALIDATION_ERROR", async () => {
      // The route schema requires a non-empty reason, so the schema-level
      // 422 fires before the service-level
      // HR_EMPLOYEE_TERMINATE_REASON_REQUIRED (covered by the service
      // unit tests).
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      await expectOk(
        await owner.api.patch<EmployeeDto>(
          `${employeeBase(org.id)}/${employee.id}`,
          { json: { status: "ACTIVE" } }
        ),
        200
      )
      await expectFailure(
        await owner.api.post(
          `${employeeBase(org.id)}/${employee.id}/terminate`,
          { json: {} }
        ),
        422,
        "VALIDATION_ERROR"
      )
      await expectFailure(
        await owner.api.post(
          `${employeeBase(org.id)}/${employee.id}/terminate`,
          { json: { reason: "   " } }
        ),
        422,
        "VALIDATION_ERROR"
      )
    })
  })

  /* ------------------------------------------------------------------ Listing */
  describe("listing", () => {
    it("paginates, filters by status/department/branch, and searches", async () => {
      const { owner, org } = await createHrTenant()
      const base = employeeBase(org.id)
      const id = uniqueId()

      const first = await createEmployee(owner, org, {
        firstNameEn: `Zebra ${id}`,
        departmentId: randomUUID(),
        branchId: randomUUID(),
      })
      const second = await createEmployee(owner, org, {
        firstNameEn: `Apple ${id}`,
        departmentId: randomUUID(),
        branchId: randomUUID(),
      })
      await expectOk(
        await owner.api.patch<EmployeeDto>(`${base}/${second.id}`, {
          json: { status: "ACTIVE" },
        }),
        200
      )

      const page1 = expectOk(
        await owner.api.get<EmployeeOffsetListResponse>(base, {
          query: { page: 1, pageSize: 1 },
        }),
        200
      )
      expect(page1.total).toBe(2)
      expect(page1.items).toHaveLength(1)

      const active = expectOk(
        await owner.api.get<EmployeeOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, status: "ACTIVE" },
        }),
        200
      )
      expect(active.total).toBe(1)
      expect(active.items[0]?.id).toBe(second.id)

      const byDepartment = expectOk(
        await owner.api.get<EmployeeOffsetListResponse>(base, {
          query: {
            page: 1,
            pageSize: 20,
            departmentId: first.departmentId ?? undefined,
          },
        }),
        200
      )
      expect(byDepartment.total).toBe(1)
      expect(byDepartment.items[0]?.id).toBe(first.id)

      const byBranch = expectOk(
        await owner.api.get<EmployeeOffsetListResponse>(base, {
          query: {
            page: 1,
            pageSize: 20,
            branchId: second.branchId ?? undefined,
          },
        }),
        200
      )
      expect(byBranch.total).toBe(1)
      expect(byBranch.items[0]?.id).toBe(second.id)

      const searched = expectOk(
        await owner.api.get<EmployeeOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, search: `zebra ${id}` },
        }),
        200
      )
      expect(searched.total).toBe(1)
      expect(searched.items[0]?.id).toBe(first.id)

      const byCode = expectOk(
        await owner.api.get<EmployeeOffsetListResponse>(base, {
          query: { page: 1, pageSize: 20, search: second.code },
        }),
        200
      )
      expect(byCode.total).toBe(1)
      expect(byCode.items[0]?.id).toBe(second.id)
    })

    it("cursor-paginates options and searches them", async () => {
      const { owner, org } = await createHrTenant()
      const base = employeeBase(org.id)
      const id = uniqueId()

      const first = await createEmployee(owner, org, {
        firstNameEn: `Opt A ${id}`,
      })
      const second = await createEmployee(owner, org, {
        firstNameEn: `Opt B ${id}`,
      })

      const page1 = expectOk(
        await owner.api.get<OptionListResponse>(`${base}/options`, {
          query: { limit: 1 },
        }),
        200
      )
      expect(page1.items).toHaveLength(1)
      expect(page1.nextCursor).not.toBeNull()

      const page2 = expectOk(
        await owner.api.get<OptionListResponse>(`${base}/options`, {
          query: { limit: 1, cursor: page1.nextCursor ?? undefined },
        }),
        200
      )
      expect(page2.items).toHaveLength(1)
      expect(page2.items[0]?.id).not.toBe(page1.items[0]?.id)
      expect([first.id, second.id]).toContain(page2.items[0]?.id)

      const searched = expectOk(
        await owner.api.get<OptionListResponse>(`${base}/options`, {
          query: { limit: 10, search: `opt b ${id}` },
        }),
        200
      )
      expect(searched.items.map((o) => o.id)).toEqual([second.id])
    })
  })

  /* ------------------------------------------------------------------ Tenant Isolation */
  describe("tenant isolation", () => {
    it("keeps Org A's employee out of Org B's list, options and get (H14)", async () => {
      const { owner: ownerA, org: orgA } = await createHrTenant()
      const { owner: ownerB, org: orgB } = await createHrTenant()

      const employeeA = await createEmployee(ownerA, orgA)

      // Owner B cannot read it (403, not 404: existence is not hidden).
      await expectFailure(
        await ownerB.api.get(`${employeeBase(orgA.id)}/${employeeA.id}`),
        403
      )

      const listB = expectOk(
        await ownerB.api.get<EmployeeOffsetListResponse>(employeeBase(orgB.id), {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(listB.items.map((e) => e.id)).not.toContain(employeeA.id)

      const optionsB = expectOk(
        await ownerB.api.get<OptionListResponse>(
          `${employeeBase(orgB.id)}/options`,
          {
            query: { limit: 10 },
          }
        ),
        200
      )
      expect(optionsB.items.map((o) => o.id)).not.toContain(employeeA.id)
    })
  })

  /* ------------------------------------------------------------------ Sensitive fields */
  describe("sensitive fields", () => {
    it("never carries nationalId or birthDate in list items (SPEC R3)", async () => {
      const { owner, org } = await createHrTenant()
      await createEmployee(owner, org)

      const list = expectOk(
        await owner.api.get<EmployeeOffsetListResponse>(employeeBase(org.id), {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(list.total).toBe(1)
      const item = list.items[0] as Record<string, unknown>
      expect(item).not.toHaveProperty("nationalId")
      expect(item).not.toHaveProperty("birthDate")
    })

    it("returns full sensitive values to the owner, who holds read_sensitive (D-EMP-3)", async () => {
      const { owner, org } = await createHrTenant()
      const id = uniqueId()
      const created = await createEmployee(owner, org, {
        nationalId: `TEST-${id}`,
      })

      const fetched = expectOk(
        await owner.api.get<EmployeeDto>(
          `${employeeBase(org.id)}/${created.id}`
        ),
        200
      )
      expect(fetched.nationalId).toBe(`TEST-${id}`)
      expect(fetched.birthDate).toBe("1990-05-01")
    })

    it("writes audit rows with no sensitive values (SPEC R3 / H7)", async () => {
      const { owner, org } = await createHrTenant()
      const id = uniqueId()
      const created = await createEmployee(owner, org, {
        nationalId: `TEST-${id}`,
      })
      await expectOk(
        await owner.api.patch<EmployeeDto>(
          `${employeeBase(org.id)}/${created.id}`,
          { json: { status: "ACTIVE" } }
        ),
        200
      )
      await expectOk(
        await owner.api.post<EmployeeDto>(
          `${employeeBase(org.id)}/${created.id}/terminate`,
          { json: { reason: "Role eliminated" } }
        ),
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
      expect(rows).toHaveLength(6)
      expect(rows.map((r) => r.action).sort()).toEqual([
        "employee.created",
        "employee.sensitive_read",
        "employee.sensitive_read",
        "employee.sensitive_read",
        "employee.terminated",
        "employee.updated",
      ])
      expect(
        rows
          .filter((r) => r.action === "employee.sensitive_read")
          .map((r) => r.metadata.surface)
          .sort()
      ).toEqual(["create", "terminate", "update"])
      for (const row of rows.filter(
        (r) => r.action === "employee.sensitive_read"
      )) {
        expect(row.metadata).toEqual({
          grant: "read_sensitive:employee",
          surface: row.metadata.surface,
        })
      }
      const serialized = JSON.stringify(rows)
      expect(serialized).not.toContain(`TEST-${id}`)
      expect(serialized).not.toContain("1990-05-01")
    })

    it("audits the owner's unmasked detail read, and not a cross-org 404 (D-SEC-2)", async () => {
      const { owner, org } = await createHrTenant()
      const { owner: ownerB, org: orgB } = await createHrTenant()
      const id = uniqueId()
      const created = await createEmployee(owner, org, {
        nationalId: `TEST-${id}`,
      })

      const fetched = expectOk(
        await owner.api.get<EmployeeDto>(
          `${employeeBase(org.id)}/${created.id}`
        ),
        200
      )
      expect(fetched.nationalId).toBe(`TEST-${id}`)

      // The create response and this detail read each disclosed
      // unmasked values: one sensitive_read row per disclosure.
      const sensitiveRows = async (orgId: string) =>
        db
          .select()
          .from(organizationActivityLogs)
          .where(
            and(
              eq(organizationActivityLogs.orgId, orgId),
              eq(organizationActivityLogs.resourceId, created.id),
              eq(organizationActivityLogs.action, "employee.sensitive_read")
            )
          )
      const rows = await sensitiveRows(org.id)
      expect(rows).toHaveLength(2)
      expect(rows.map((r) => r.metadata.surface).sort()).toEqual([
        "create",
        "detail",
      ])
      const detail = rows.find((r) => r.metadata.surface === "detail")
      expect(detail).toMatchObject({
        orgId: org.id,
        resource: "employee",
        resourceId: created.id,
        metadata: { grant: "read_sensitive:employee", surface: "detail" },
      })
      expect(detail?.actorId).not.toBeNull()
      const serialized = JSON.stringify(rows)
      expect(serialized).not.toContain(`TEST-${id}`)
      expect(serialized).not.toContain("1990-05-01")

      // Cross-org: the employee does not exist in Org B, so the read
      // 404s and writes no sensitive_read row in either organization.
      expectFailure(
        await ownerB.api.get(`${employeeBase(orgB.id)}/${created.id}`),
        404
      )
      expect(await sensitiveRows(orgB.id)).toHaveLength(0)
      expect(await sensitiveRows(org.id)).toHaveLength(2)
    })

    // NOTE — masked get over HTTP is not exercised here: it needs an org
    // member who holds `read:employee` but NOT `read_sensitive:employee`,
    // and building such a member needs the invitation flow plus a role
    // assignment (`setMemberRoles`) — a fixture #464 owns. Masking
    // itself is fully covered in `__tests__/employee.service.spec.ts`
    // with a per-key FakePermissionChecker (masked nationalId,
    // birthDate null, full values with the grant).
  })

  /* ------------------------------------------------------------------ Scope */
  describe("scope", () => {
    it("owner (all scope) sees every employee in the org (D-EMP-8)", async () => {
      const { owner, org } = await createHrTenant()
      const first = await createEmployee(owner, org)
      const second = await createEmployee(owner, org)

      const list = expectOk(
        await owner.api.get<EmployeeOffsetListResponse>(employeeBase(org.id), {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(list.total).toBe(2)
      expect(list.items.map((e) => e.id).sort()).toEqual(
        [first.id, second.id].sort()
      )
    })

    // NOTE — "own" and "direct-reports" over HTTP need scoped role
    // grants (D-HR-22, #464): no scoped grants exist yet, so the
    // default resolver returns "all" for every actor. Both scopes are
    // covered in `__tests__/employee.service.spec.ts` with
    // FakeScopeResolver; add HTTP tests here when #464 lands the
    // grants and a member fixture.
  })
})

import { describe, expect, it } from "vitest"
import { RoleErrorCode } from "@avuny/contracts"
import { EmployeeErrorCode } from "@avuny/contracts/employee"
import type { HrEmployee } from "@avuny/db"
import { createEmployeeService } from "../employee.service.js"
import {
  createFakeEmployeeRepository,
  makeEmployeeRow,
  FakeActivityLog,
  FakeModuleGate,
  FakePartyPort,
  FakePermissionChecker,
  FakeScopeResolver,
} from "../testing.js"

const ACTOR = "actor-1"
const ORG = "org-1"

function setup(initial: HrEmployee[] = [makeEmployeeRow()]) {
  const repository = createFakeEmployeeRepository(initial)
  const permissions = new FakePermissionChecker()
  const activityLog = new FakeActivityLog()
  const modules = new FakeModuleGate({ hr_core: "enabled" })
  const party = new FakePartyPort()
  const scope = new FakeScopeResolver()
  const service = createEmployeeService({
    repository,
    permissions,
    activityLog,
    modules,
    party,
    scope,
  })
  return { service, repository, permissions, activityLog, modules, party, scope }
}

const createInput = {
  firstNameEn: "Grace",
  lastNameEn: "Hopper",
  firstNameAr: "غريس",
  lastNameAr: "هوبر",
  nationalId: "TEST-NATIONAL-ID-0002",
  birthDate: "1906-12-09",
  hireDate: "2026-01-05",
}

describe("employee service", () => {
  /* ---------------------------------------------------------- authorization */

  const requiredCalls = [
    [
      "create",
      (t: ReturnType<typeof setup>) => t.service.create(ACTOR, ORG, createInput),
    ],
    [
      "get",
      (t: ReturnType<typeof setup>) => t.service.get(ACTOR, ORG, "employee-1"),
    ],
    [
      "list",
      (t: ReturnType<typeof setup>) =>
        t.service.list(ACTOR, ORG, {
          page: 1,
          pageSize: 20,
          search: undefined,
        }),
    ],
    [
      "listOptions",
      (t: ReturnType<typeof setup>) =>
        t.service.listOptions(ACTOR, ORG, { limit: 20, search: undefined }),
    ],
    [
      "update",
      (t: ReturnType<typeof setup>) =>
        t.service.update(ACTOR, ORG, "employee-1", { firstNameEn: "New" }),
    ],
    [
      "delete",
      (t: ReturnType<typeof setup>) => t.service.delete(ACTOR, ORG, "employee-1"),
    ],
    [
      "terminate",
      (t: ReturnType<typeof setup>) =>
        t.service.terminate(ACTOR, ORG, "employee-1", { reason: "Role cut" }),
    ],
  ] as const

  it.each(requiredCalls)("denies %s without permission", async (_name, run) => {
    const t = setup()
    t.permissions.setAllow(false)

    const result = await run(t)

    expect(result).toMatchObject({
      success: false,
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
    })
    // Denied calls touch neither the repository nor the audit log.
    expect(t.repository.rows.size).toBe(1)
    expect(t.activityLog.entries).toHaveLength(0)
  })

  it("checks the permission before the module gate (D-EMP-5)", async () => {
    const t = setup()
    t.permissions.setAllow(false)
    t.modules.setState("hr_core", "disabled")

    const result = await t.service.create(ACTOR, ORG, createInput)

    expect(result).toMatchObject({
      success: false,
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
    })
  })

  it("checks the right permission key with the org as resource", async () => {
    const t = setup()
    await t.service.create(ACTOR, ORG, createInput)
    expect(t.permissions.checks[0]).toEqual({
      key: "create:employee",
      orgId: ORG,
      resourceId: ORG,
    })
  })

  it("still allows reads while hr_core is disabled", async () => {
    const t = setup()
    t.modules.setState("hr_core", "disabled")

    const got = await t.service.get(ACTOR, ORG, "employee-1")
    expect(got.success).toBe(true)
    const listed = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
    })
    expect(listed.success).toBe(true)

    const created = await t.service.create(ACTOR, ORG, createInput)
    expect(created).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_MODULE_DISABLED,
    })
  })

  /* ------------------------------------------------------------------ create */

  it("creates a DRAFT employee with a generated code, no Party touched (SPEC R1)", async () => {
    const t = setup([])

    const result = await t.service.create(ACTOR, ORG, createInput)

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data).toMatchObject({
      orgId: ORG,
      status: "DRAFT",
      code: "HR-EMP-000001",
      firstNameEn: "Grace",
      lastNameEn: "Hopper",
    })
    expect(t.party.assertCalls).toHaveLength(0)
    expect(t.activityLog.entries).toEqual([
      expect.objectContaining({
        action: "employee.created",
        resourceId: result.data.id,
        metadata: { code: "HR-EMP-000001" },
      }),
      expect.objectContaining({
        action: "employee.sensitive_read",
        resourceId: result.data.id,
        metadata: { grant: "read_sensitive:employee", surface: "create" },
      }),
    ])
  })

  it("increments the code per org and never reuses a deleted code (SPEC R1)", async () => {
    const t = setup([])

    const first = await t.service.create(ACTOR, ORG, createInput)
    const second = await t.service.create(ACTOR, ORG, {
      ...createInput,
      firstNameEn: "Alan",
      lastNameEn: "Turing",
    })
    expect(first.success && first.data.code).toBe("HR-EMP-000001")
    expect(second.success && second.data.code).toBe("HR-EMP-000002")

    // Delete the first (DRAFT, no history) — its code stays taken.
    if (first.success) {
      const deleted = await t.service.delete(ACTOR, ORG, first.data.id)
      expect(deleted.success).toBe(true)
    }
    const third = await t.service.create(ACTOR, ORG, {
      ...createInput,
      firstNameEn: "Edsger",
      lastNameEn: "Dijkstra",
    })
    expect(third.success && third.data.code).toBe("HR-EMP-000003")

    // A second org starts its own sequence at 000001.
    const otherOrg = await t.service.create(ACTOR, "org-2", createInput)
    expect(otherOrg.success && otherOrg.data.code).toBe("HR-EMP-000001")
  })

  it("rejects an unknown manager with 404 (SPEC R5)", async () => {
    const t = setup([])

    const result = await t.service.create(ACTOR, ORG, {
      ...createInput,
      managerId: "missing-manager",
    })

    expect(result).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_MANAGER_NOT_FOUND,
    })
  })

  it("rejects a member link that is already taken (SPEC R4)", async () => {
    const t = setup([
      makeEmployeeRow({ id: "employee-1", userId: "user-9" }),
    ])

    const result = await t.service.create(ACTOR, ORG, {
      ...createInput,
      userId: "user-9",
    })

    expect(result).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_USER_ALREADY_LINKED,
    })
  })

  it("validates an optional vendor link through the PartyPort (D-HR-2)", async () => {
    const t = setup([])
    t.party.assertResult = { ok: false, reason: "party_inactive" }

    const inactive = await t.service.create(ACTOR, ORG, {
      ...createInput,
      partyId: "party-1",
    })
    expect(inactive).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_PARTY_ROLE_NOT_ACTIVE,
    })
    expect(t.party.assertCalls).toEqual([
      { orgId: ORG, partyId: "party-1" },
    ])

    t.party.assertResult = { ok: false, reason: "party_not_found" }
    const missing = await t.service.create(ACTOR, ORG, {
      ...createInput,
      partyId: "party-1",
    })
    expect(missing).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_PARTY_NOT_FOUND,
    })

    // No party_id: the port is never called.
    t.party.assertResult = { ok: true }
    const okResult = await t.service.create(ACTOR, ORG, createInput)
    expect(okResult.success).toBe(true)
    expect(t.party.assertCalls).toHaveLength(2)
  })

  /* ------------------------------------------------------- sensitive fields */

  it("masks nationalId and withholds birthDate without read_sensitive (D-EMP-3)", async () => {
    const t = setup()
    t.permissions.deny("read_sensitive:employee")

    const result = await t.service.get(ACTOR, ORG, "employee-1")

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.nationalId).not.toBe("TEST-NATIONAL-ID-0001")
    expect(result.data.nationalId?.endsWith("0001")).toBe(true)
    expect(result.data.nationalId?.startsWith("•")).toBe(true)
    expect(result.data.birthDate).toBeNull()
    // Non-sensitive fields are unaffected.
    expect(result.data.hireDate).not.toBeNull()
    expect(result.data.firstNameEn).toBe("Ada")
  })

  it("returns full sensitive values with read_sensitive", async () => {
    const t = setup()

    const result = await t.service.get(ACTOR, ORG, "employee-1")

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.nationalId).toBe("TEST-NATIONAL-ID-0001")
    expect(result.data.birthDate).toBe("1998-01-01")
  })

  it("never puts sensitive values in audit metadata (SPEC R3 / H7)", async () => {
    const t = setup([])
    const created = await t.service.create(ACTOR, ORG, createInput)
    expect(created.success).toBe(true)
    if (created.success) {
      await t.service.update(ACTOR, ORG, created.data.id, {
        nationalId: "TEST-NATIONAL-ID-9999",
      })
    }
    const serialized = JSON.stringify(t.activityLog.entries)
    expect(serialized).not.toContain("TEST-NATIONAL-ID-0002")
    expect(serialized).not.toContain("TEST-NATIONAL-ID-9999")
    expect(serialized).not.toContain("1906-12-09")
  })

  /* ------------------------------------------------- sensitive-read audit */

  it("audits an unmasked detail read exactly once, with allowlisted metadata (D-SEC-2/4)", async () => {
    const t = setup()

    const result = await t.service.get(ACTOR, ORG, "employee-1")

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.nationalId).toBe("TEST-NATIONAL-ID-0001")
    expect(t.activityLog.entries).toEqual([
      {
        orgId: ORG,
        actorId: ACTOR,
        action: "employee.sensitive_read",
        resourceId: "employee-1",
        metadata: { grant: "read_sensitive:employee", surface: "detail" },
      },
    ])
    expect(t.activityLog.calls).toEqual([
      expect.objectContaining({ opts: { required: true } }),
    ])
    const serialized = JSON.stringify(t.activityLog.entries)
    expect(serialized).not.toContain("TEST-NATIONAL-ID-0001")
    expect(serialized).not.toContain("1998-01-01")
  })

  it("writes no sensitive-read entry for a masked detail read", async () => {
    const t = setup()
    t.permissions.deny("read_sensitive:employee")

    const result = await t.service.get(ACTOR, ORG, "employee-1")

    expect(result.success).toBe(true)
    expect(t.activityLog.entries).toHaveLength(0)
  })

  it("writes no sensitive-read entry for an out-of-scope 404 read", async () => {
    const t = setup([
      makeEmployeeRow({ id: "employee-1", userId: "actor-1" }),
      makeEmployeeRow({
        id: "employee-2",
        code: "HR-EMP-000002",
        firstNameEn: "Other",
        lastNameEn: "Person",
      }),
    ])
    t.scope.setScope("own", "employee-1")

    const result = await t.service.get(ACTOR, ORG, "employee-2")

    expect(result).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_NOT_FOUND,
    })
    expect(t.activityLog.entries).toHaveLength(0)
  })

  it("writes no sensitive-read entry for a list read", async () => {
    const t = setup()

    const result = await t.service.list(ACTOR, ORG, { page: 1, pageSize: 20 })

    expect(result.success).toBe(true)
    expect(t.activityLog.entries).toHaveLength(0)
  })

  it("audits create, update and terminate disclosures, state entry first (D-SEC-2)", async () => {
    const t = setup([])

    const created = await t.service.create(ACTOR, ORG, createInput)
    expect(created.success).toBe(true)
    if (!created.success) return
    const updated = await t.service.update(ACTOR, ORG, created.data.id, {
      status: "ACTIVE",
    })
    expect(updated.success).toBe(true)
    const terminated = await t.service.terminate(ACTOR, ORG, created.data.id, {
      reason: "Role eliminated",
    })
    expect(terminated.success).toBe(true)

    expect(t.activityLog.entries.map((e) => e.action)).toEqual([
      "employee.created",
      "employee.sensitive_read",
      "employee.updated",
      "employee.sensitive_read",
      "employee.terminated",
      "employee.sensitive_read",
    ])
    expect(
      t.activityLog.entries
        .filter((e) => e.action === "employee.sensitive_read")
        .map((e) => e.metadata)
    ).toEqual([
      { grant: "read_sensitive:employee", surface: "create" },
      { grant: "read_sensitive:employee", surface: "update" },
      { grant: "read_sensitive:employee", surface: "terminate" },
    ])
    const serialized = JSON.stringify(t.activityLog.entries)
    expect(serialized).not.toContain("TEST-NATIONAL-ID-0002")
    expect(serialized).not.toContain("1906-12-09")
  })

  it("masks a detail read when the required audit write fails (D-SEC-3)", async () => {
    const t = setup()
    t.activityLog.failNext = true

    const result = await t.service.get(ACTOR, ORG, "employee-1")

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.nationalId).not.toBe("TEST-NATIONAL-ID-0001")
    expect(result.data.nationalId?.endsWith("0001")).toBe(true)
    expect(result.data.birthDate).toBeNull()
    expect(t.activityLog.entries).toHaveLength(0)
  })

  it("masks write responses when the audit write fails, but the writes stand (D-SEC-3)", async () => {
    const t = setup([])

    t.activityLog.failNext = true
    const created = await t.service.create(ACTOR, ORG, createInput)
    expect(created.success).toBe(true)
    if (!created.success) return
    expect(created.data.nationalId).not.toBe("TEST-NATIONAL-ID-0002")
    expect(created.data.birthDate).toBeNull()
    expect(t.repository.rows.has(created.data.id)).toBe(true)

    t.activityLog.failNext = true
    const updated = await t.service.update(ACTOR, ORG, created.data.id, {
      status: "ACTIVE",
    })
    expect(updated.success).toBe(true)
    if (!updated.success) return
    expect(updated.data.status).toBe("ACTIVE")
    expect(updated.data.nationalId).not.toBe("TEST-NATIONAL-ID-0002")
    expect(updated.data.birthDate).toBeNull()

    t.activityLog.failNext = true
    const terminated = await t.service.terminate(ACTOR, ORG, created.data.id, {
      reason: "Role eliminated",
    })
    expect(terminated.success).toBe(true)
    if (!terminated.success) return
    expect(terminated.data.status).toBe("TERMINATED")
    expect(terminated.data.nationalId).not.toBe("TEST-NATIONAL-ID-0002")
    expect(terminated.data.birthDate).toBeNull()

    // The state-change entries landed; no sensitive_read entry did.
    expect(t.activityLog.entries.map((e) => e.action)).toEqual([
      "employee.created",
      "employee.updated",
      "employee.terminated",
    ])
  })

  /* ------------------------------------------------------------------ list */

  it("lists org-scoped employees with filters, search and pagination", async () => {
    const t = setup([
      makeEmployeeRow({
        id: "employee-1",
        firstNameEn: "Zebra",
        lastNameEn: "One",
        status: "DRAFT",
        departmentId: "dept-a",
        branchId: "branch-a",
      }),
      makeEmployeeRow({
        id: "employee-2",
        code: "HR-EMP-000002",
        firstNameEn: "Apple",
        lastNameEn: "Two",
        status: "ACTIVE",
        departmentId: "dept-b",
        branchId: "branch-a",
      }),
      makeEmployeeRow({
        id: "employee-3",
        orgId: "org-2",
        firstNameEn: "Other",
        lastNameEn: "Org",
        status: "ACTIVE",
      }),
    ])

    const page1 = await t.service.list(ACTOR, ORG, { page: 1, pageSize: 1 })
    expect(page1.success).toBe(true)
    if (!page1.success) return
    expect(page1.data.total).toBe(2)
    expect(page1.data.items).toHaveLength(1)

    const active = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      status: "ACTIVE",
    })
    expect(active.success && active.data.total).toBe(1)
    expect(active.success && active.data.items[0]?.id).toBe("employee-2")

    const byDept = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      departmentId: "dept-a",
    })
    expect(byDept.success && byDept.data.total).toBe(1)

    const byBranch = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      branchId: "branch-a",
    })
    expect(byBranch.success && byBranch.data.total).toBe(2)

    const searched = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      search: "zebra",
    })
    expect(searched.success && searched.data.total).toBe(1)

    const byCode = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      search: "HR-EMP-000002",
    })
    expect(byCode.success && byCode.data.total).toBe(1)
  })

  it("never carries sensitive fields in list items (SPEC R3)", async () => {
    const t = setup()

    const result = await t.service.list(ACTOR, ORG, { page: 1, pageSize: 20 })

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.items).toHaveLength(1)
    expect(result.data.items[0]).not.toHaveProperty("nationalId")
    expect(result.data.items[0]).not.toHaveProperty("birthDate")
  })

  it("returns cursor-paginated options named First Last", async () => {
    // The options cursor carries a uuid id (EmployeeOptionCursorSchema), so the
    // rows need real uuids or the cursor is rejected and page 2 repeats page 1.
    const t = setup([
      makeEmployeeRow({
        id: "00000000-0000-4000-9000-00000000e001",
        firstNameEn: "Zebra",
        lastNameEn: "One",
      }),
      makeEmployeeRow({
        id: "00000000-0000-4000-9000-00000000e002",
        code: "HR-EMP-000002",
        firstNameEn: "Apple",
        lastNameEn: "Two",
      }),
    ])

    const page1 = await t.service.listOptions(ACTOR, ORG, {
      limit: 1,
      search: undefined,
    })
    expect(page1.success).toBe(true)
    if (!page1.success) return
    expect(page1.data.items).toHaveLength(1)
    expect(page1.data.items[0]?.name).toBe("Apple Two")
    expect(page1.data.nextCursor).not.toBeNull()

    const page2 = await t.service.listOptions(ACTOR, ORG, {
      limit: 1,
      cursor: page1.data.nextCursor ?? undefined,
      search: undefined,
    })
    expect(page2.success && page2.data.items[0]?.name).toBe("Zebra One")
  })

  it("returns 404 for another organization's employee", async () => {
    const t = setup([
      makeEmployeeRow({ id: "employee-1", orgId: "org-2" }),
    ])

    const result = await t.service.get(ACTOR, ORG, "employee-1")
    expect(result).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_NOT_FOUND,
    })
  })

  /* ------------------------------------------------------------------ update */

  it("updates fields, writes one job-history row per tracked change (SPEC R6)", async () => {
    const t = setup([
      makeEmployeeRow({
        id: "employee-1",
        status: "DRAFT",
        departmentId: "dept-a",
        managerId: null,
      }),
      makeEmployeeRow({
        id: "employee-2",
        code: "HR-EMP-000002",
        firstNameEn: "Boss",
        lastNameEn: "Two",
        status: "ACTIVE",
      }),
    ])

    const result = await t.service.update(ACTOR, ORG, "employee-1", {
      status: "ACTIVE",
      departmentId: "dept-b",
      managerId: "employee-2",
      firstNameEn: "Ada Updated",
    })

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.status).toBe("ACTIVE")
    expect(result.data.departmentId).toBe("dept-b")
    expect(result.data.managerId).toBe("employee-2")
    // Three tracked changes (status, department, manager); the name
    // change is not tracked and writes no row.
    expect(t.repository.jobHistory).toHaveLength(3)
    expect(t.repository.jobHistory.map((h) => h.field).sort()).toEqual([
      "departmentId",
      "managerId",
      "status",
    ])
    expect(
      t.repository.jobHistory.find((h) => h.field === "status")
    ).toMatchObject({ previousValue: "DRAFT", newValue: "ACTIVE" })
    expect(t.activityLog.entries).toEqual([
      expect.objectContaining({
        action: "employee.updated",
        resourceId: "employee-1",
        metadata: expect.objectContaining({
          changedFields: expect.arrayContaining([
            "status",
            "departmentId",
            "managerId",
            "firstNameEn",
          ]),
        }),
      }),
      expect.objectContaining({
        action: "employee.sensitive_read",
        resourceId: "employee-1",
        metadata: { grant: "read_sensitive:employee", surface: "update" },
      }),
    ])
  })

  it("writes no job-history row for a same-value patch", async () => {
    const t = setup([makeEmployeeRow({ status: "DRAFT" })])

    const result = await t.service.update(ACTOR, ORG, "employee-1", {
      status: "DRAFT",
      firstNameEn: "Ada",
    })

    expect(result.success).toBe(true)
    expect(t.repository.jobHistory).toHaveLength(0)
  })

  it("activates and suspends through update.status (D-EMP-6)", async () => {
    const t = setup([makeEmployeeRow({ status: "DRAFT" })])

    const activated = await t.service.update(ACTOR, ORG, "employee-1", {
      status: "ACTIVE",
    })
    expect(activated.success && activated.data.status).toBe("ACTIVE")

    const suspended = await t.service.update(ACTOR, ORG, "employee-1", {
      status: "SUSPENDED",
    })
    expect(suspended.success && suspended.data.status).toBe("SUSPENDED")

    const reactivated = await t.service.update(ACTOR, ORG, "employee-1", {
      status: "ACTIVE",
    })
    expect(reactivated.success && reactivated.data.status).toBe("ACTIVE")
  })

  it("refuses disallowed status targets in update (D-EMP-6 / D-EMP-7)", async () => {
    const t = setup([makeEmployeeRow({ status: "DRAFT" })])

    for (const status of ["SUSPENDED", "TERMINATED", "ON_LEAVE"] as const) {
      const result = await t.service.update(ACTOR, ORG, "employee-1", {
        status,
      })
      expect(result).toMatchObject({
        success: false,
        error: EmployeeErrorCode.HR_EMPLOYEE_INVALID_TRANSITION,
      })
    }
    // Still DRAFT after the refusals.
    const got = await t.service.get(ACTOR, ORG, "employee-1")
    expect(got.success && got.data.status).toBe("DRAFT")
  })

  it("refuses a manager cycle (SPEC R5, AC3)", async () => {
    const t = setup([
      makeEmployeeRow({ id: "employee-1", managerId: null }),
      makeEmployeeRow({
        id: "employee-2",
        code: "HR-EMP-000002",
        firstNameEn: "Boss",
        lastNameEn: "Two",
        managerId: "employee-1",
      }),
    ])

    // employee-1 already manages employee-2; making employee-2 manage
    // employee-1 would close the cycle.
    const result = await t.service.update(ACTOR, ORG, "employee-1", {
      managerId: "employee-2",
    })
    expect(result).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_MANAGER_CYCLE,
    })

    // Self-management is a cycle of one.
    const self = await t.service.update(ACTOR, ORG, "employee-1", {
      managerId: "employee-1",
    })
    expect(self).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_MANAGER_CYCLE,
    })

    // A longer chain is fine: a third employee under employee-2.
    const third = await t.service.create(ACTOR, ORG, {
      ...createInput,
      managerId: "employee-2",
    })
    expect(third.success).toBe(true)
  })

  it("rejects an unknown manager on update with 404", async () => {
    const t = setup()

    const result = await t.service.update(ACTOR, ORG, "employee-1", {
      managerId: "missing-manager",
    })
    expect(result).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_MANAGER_NOT_FOUND,
    })
  })

  it("returns 404 when updating a missing employee", async () => {
    const t = setup([])

    const result = await t.service.update(ACTOR, ORG, "employee-1", {
      firstNameEn: "New",
    })
    expect(result).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_NOT_FOUND,
    })
  })

  /* ------------------------------------------------------------------ delete */

  it("soft-deletes a DRAFT employee with no job history", async () => {
    const t = setup()

    const deleted = await t.service.delete(ACTOR, ORG, "employee-1")
    expect(deleted).toMatchObject({ success: true, data: { id: "employee-1" } })

    const got = await t.service.get(ACTOR, ORG, "employee-1")
    expect(got).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_NOT_FOUND,
    })
    const listed = await t.service.list(ACTOR, ORG, { page: 1, pageSize: 20 })
    expect(listed.success && listed.data.total).toBe(0)
    expect(t.activityLog.entries).toEqual([
      expect.objectContaining({
        action: "employee.deleted",
        metadata: { from: "DRAFT" },
      }),
    ])
  })

  it("refuses to delete a DRAFT employee with job history (SPEC §5)", async () => {
    const t = setup([makeEmployeeRow({ id: "employee-1", status: "DRAFT" })])
    await t.service.update(ACTOR, ORG, "employee-1", {
      departmentId: "dept-b",
    })
    // The row is still DRAFT but now has a job-history row.
    const result = await t.service.delete(ACTOR, ORG, "employee-1")
    expect(result).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_DELETE_NOT_ALLOWED,
    })
    expect(t.repository.rows.get("employee-1")?.deletedAt).toBeNull()
  })

  it("refuses to delete a non-DRAFT employee (SPEC §5)", async () => {
    const t = setup([makeEmployeeRow({ status: "ACTIVE" })])

    const result = await t.service.delete(ACTOR, ORG, "employee-1")
    expect(result).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_DELETE_NOT_ALLOWED,
    })
  })

  /* --------------------------------------------------------------- terminate */

  it("terminates an ACTIVE employee, keeps history, audits it (AC4)", async () => {
    const t = setup([makeEmployeeRow({ status: "ACTIVE" })])

    const result = await t.service.terminate(ACTOR, ORG, "employee-1", {
      reason: "Role eliminated",
    })

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.status).toBe("TERMINATED")
    expect(result.data.terminationDate).not.toBeNull()
    // The reason lives on the job-history row, not on the employee
    // DTO (hr_employees has no reason column); asserted below.
    expect(t.repository.jobHistory).toEqual([
      expect.objectContaining({
        field: "status",
        previousValue: "ACTIVE",
        newValue: "TERMINATED",
        reason: "Role eliminated",
      }),
    ])
    expect(t.activityLog.entries).toEqual([
      expect.objectContaining({
        action: "employee.terminated",
        resourceId: "employee-1",
        metadata: { from: "ACTIVE", to: "TERMINATED" },
      }),
      expect.objectContaining({
        action: "employee.sensitive_read",
        resourceId: "employee-1",
        metadata: { grant: "read_sensitive:employee", surface: "terminate" },
      }),
    ])
    // Terminated rows stay readable and listed.
    const got = await t.service.get(ACTOR, ORG, "employee-1")
    expect(got.success && got.data.status).toBe("TERMINATED")
  })

  it("refuses a second terminate (AC4)", async () => {
    const t = setup([makeEmployeeRow({ status: "ACTIVE" })])
    await t.service.terminate(ACTOR, ORG, "employee-1", {
      reason: "Role eliminated",
    })

    const second = await t.service.terminate(ACTOR, ORG, "employee-1", {
      reason: "Again",
    })
    expect(second).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_ALREADY_TERMINATED,
    })
    // Exactly one terminate audit entry.
    expect(
      t.activityLog.entries.filter((e) => e.action === "employee.terminated")
    ).toHaveLength(1)
  })

  it("requires a terminate reason (D-EMP-4)", async () => {
    const t = setup([makeEmployeeRow({ status: "ACTIVE" })])

    for (const reason of ["", "   ", undefined] as const) {
      const result = await t.service.terminate(ACTOR, ORG, "employee-1", {
        reason: reason as unknown as string,
      })
      expect(result).toMatchObject({
        success: false,
        error: EmployeeErrorCode.HR_EMPLOYEE_TERMINATE_REASON_REQUIRED,
      })
    }
  })

  it("refuses to terminate a DRAFT employee (D-EMP-6)", async () => {
    const t = setup([makeEmployeeRow({ status: "DRAFT" })])

    const result = await t.service.terminate(ACTOR, ORG, "employee-1", {
      reason: "Role eliminated",
    })
    expect(result).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_INVALID_TRANSITION,
    })
  })

  /* ------------------------------------------------------------------ scope */

  it("scope own: sees only the actor's own row (D-EMP-8)", async () => {
    const t = setup([
      makeEmployeeRow({ id: "employee-1", userId: "actor-1" }),
      makeEmployeeRow({
        id: "employee-2",
        code: "HR-EMP-000002",
        firstNameEn: "Other",
        lastNameEn: "Person",
      }),
    ])
    t.scope.setScope("own", "employee-1")

    const listed = await t.service.list(ACTOR, ORG, { page: 1, pageSize: 20 })
    expect(listed.success && listed.data.total).toBe(1)
    expect(listed.success && listed.data.items[0]?.id).toBe("employee-1")

    const hidden = await t.service.get(ACTOR, ORG, "employee-2")
    expect(hidden).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_NOT_FOUND,
    })

    const own = await t.service.get(ACTOR, ORG, "employee-1")
    expect(own.success).toBe(true)
  })

  it("scope direct-reports: sees self plus direct reports, nobody else (D-EMP-8)", async () => {
    const t = setup([
      makeEmployeeRow({ id: "employee-1", userId: "actor-1" }),
      makeEmployeeRow({
        id: "employee-2",
        code: "HR-EMP-000002",
        firstNameEn: "Report",
        lastNameEn: "One",
        managerId: "employee-1",
      }),
      makeEmployeeRow({
        id: "employee-3",
        code: "HR-EMP-000003",
        firstNameEn: "Stranger",
        lastNameEn: "Two",
        managerId: null,
      }),
    ])
    t.scope.setScope("direct-reports", "employee-1")

    const listed = await t.service.list(ACTOR, ORG, { page: 1, pageSize: 20 })
    expect(listed.success && listed.data.total).toBe(2)
    expect(listed.success && listed.data.items.map((i) => i.id).sort()).toEqual([
      "employee-1",
      "employee-2",
    ])

    const hidden = await t.service.get(ACTOR, ORG, "employee-3")
    expect(hidden).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_NOT_FOUND,
    })

    const options = await t.service.listOptions(ACTOR, ORG, {
      limit: 20,
      search: undefined,
    })
    expect(options.success && options.data.items.map((i) => i.id).sort()).toEqual([
      "employee-1",
      "employee-2",
    ])
  })

  it("scope own with no linked employee row sees nothing (D-EMP-8)", async () => {
    const t = setup([makeEmployeeRow({ id: "employee-1" })])
    t.scope.setScope("own", null)

    const listed = await t.service.list(ACTOR, ORG, { page: 1, pageSize: 20 })
    expect(listed.success && listed.data.total).toBe(0)

    const hidden = await t.service.get(ACTOR, ORG, "employee-1")
    expect(hidden).toMatchObject({
      success: false,
      error: EmployeeErrorCode.HR_EMPLOYEE_NOT_FOUND,
    })
  })

  it("scope all: sees every employee in the org (D-EMP-8)", async () => {
    const t = setup([
      makeEmployeeRow({ id: "employee-1" }),
      makeEmployeeRow({
        id: "employee-2",
        code: "HR-EMP-000002",
        firstNameEn: "Second",
        lastNameEn: "Person",
      }),
    ])

    const listed = await t.service.list(ACTOR, ORG, { page: 1, pageSize: 20 })
    expect(listed.success && listed.data.total).toBe(2)
  })

  /* -------------------------------------------------------------- canDisable */

  it("canDisable allows when there are no drafts and no dependent modules on (E12)", async () => {
    const t = setup([makeEmployeeRow({ status: "ACTIVE" })])

    const result = await t.service.canDisable(ORG)
    expect(result).toEqual({ allowed: true, blockers: [] })
  })

  it("canDisable blocks on DRAFT employees with count and link (E12)", async () => {
    const t = setup([
      makeEmployeeRow({ id: "employee-1", status: "DRAFT" }),
      makeEmployeeRow({
        id: "employee-2",
        code: "HR-EMP-000002",
        status: "DRAFT",
      }),
      makeEmployeeRow({
        id: "employee-3",
        code: "HR-EMP-000003",
        status: "ACTIVE",
      }),
    ])

    const result = await t.service.canDisable(ORG)
    expect(result.allowed).toBe(false)
    expect(result.blockers).toEqual([
      {
        code: "HR_EMPLOYEE_HAS_DRAFTS",
        what: "2 draft employee(s)",
        howMany: 2,
        link: "/hr/employees?status=DRAFT",
      },
    ])
  })

  it("canDisable blocks when a dependent HR module is enabled (E12)", async () => {
    const t = setup([makeEmployeeRow({ status: "ACTIVE" })])
    t.modules.setState("hr_leave", "enabled")
    t.modules.setState("hr_attendance", "enabled")

    const result = await t.service.canDisable(ORG)
    expect(result.allowed).toBe(false)
    expect(result.blockers).toEqual([
      {
        code: "HR_EMPLOYEE_DEPENDENT_MODULE_ENABLED",
        what: "hr_attendance is enabled",
        howMany: 1,
        link: "/settings/modules",
      },
      {
        code: "HR_EMPLOYEE_DEPENDENT_MODULE_ENABLED",
        what: "hr_leave is enabled",
        howMany: 1,
        link: "/settings/modules",
      },
    ])
  })

  it("canDisable needs no permission (gate machinery calls it)", async () => {
    // No rows: setup()'s default employee is a DRAFT, which is a legitimate
    // blocker and would make this test about drafts rather than permissions.
    const t = setup([])
    t.permissions.setAllow(false)

    const result = await t.service.canDisable(ORG)
    expect(result.allowed).toBe(true)
  })
})

import { describe, expect, it } from "vitest"

import { normalizeEmployee, normalizeEmployeeListItem } from "./employee-api"

const raw = {
  id: "employee-1",
  orgId: "org-1",
  code: "HR-EMP-000001",
  status: "DRAFT",
  firstNameEn: "Jane",
  lastNameEn: "Smith",
  hireDate: "2026-01-05",
  createdAt: "2026-11-29T00:00:00.000Z",
  updatedAt: "2026-11-29T00:00:00.000Z",
} as const

describe("employee-api normalization", () => {
  it("turns missing nullable fields into null", () => {
    expect(normalizeEmployee(raw)).toEqual({
      id: "employee-1",
      orgId: "org-1",
      code: "HR-EMP-000001",
      status: "DRAFT",
      firstNameEn: "Jane",
      lastNameEn: "Smith",
      firstNameAr: null,
      lastNameAr: null,
      email: null,
      phone: null,
      nationalId: null,
      birthDate: null,
      hireDate: "2026-01-05",
      terminationDate: null,
      terminationReason: null,
      departmentId: null,
      positionId: null,
      branchId: null,
      managerId: null,
      userId: null,
      partyId: null,
      createdAt: "2026-11-29T00:00:00.000Z",
      updatedAt: "2026-11-29T00:00:00.000Z",
      deletedAt: null,
    })
  })

  it("keeps present values untouched", () => {
    const employee = normalizeEmployee({
      ...raw,
      firstNameAr: "جين",
      lastNameAr: "سميث",
      email: "jane@example.com",
      phone: "+1 234 567 8900",
      nationalId: "12345678901234",
      birthDate: "1990-05-01",
      departmentId: "dept-1",
      managerId: "employee-2",
      deletedAt: "2026-11-29T01:00:00.000Z",
    })
    expect(employee.firstNameAr).toBe("جين")
    expect(employee.email).toBe("jane@example.com")
    expect(employee.nationalId).toBe("12345678901234")
    expect(employee.birthDate).toBe("1990-05-01")
    expect(employee.departmentId).toBe("dept-1")
    expect(employee.managerId).toBe("employee-2")
    expect(employee.deletedAt).toBe("2026-11-29T01:00:00.000Z")
  })

  it("normalizes a list item without sensitive fields", () => {
    const item = normalizeEmployeeListItem({
      ...raw,
      departmentId: "dept-1",
      branchId: "branch-1",
    })
    expect(item).not.toHaveProperty("nationalId")
    expect(item).not.toHaveProperty("birthDate")
    expect(item.departmentId).toBe("dept-1")
    expect(item.branchId).toBe("branch-1")
  })
})

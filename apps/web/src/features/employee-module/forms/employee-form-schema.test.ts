import { describe, expect, it } from "vitest"

import {
  CreateEmployeeFormSchema,
  UpdateEmployeeFormSchema,
  getCreateEmployeeDefaults,
  getUpdateEmployeeDefaults,
  toCreateEmployeeInput,
  toUpdateEmployeeInput,
} from "./employee-form-schema"

const MANAGER = "22222222-2222-4222-8222-222222222222"
const DEPARTMENT = "33333333-3333-4333-8333-333333333333"

describe("CreateEmployeeFormSchema", () => {
  it("accepts a full employee and keeps every value", () => {
    const parsed = CreateEmployeeFormSchema.safeParse({
      firstNameEn: "Jane",
      lastNameEn: "Smith",
      firstNameAr: "جين",
      lastNameAr: "سميث",
      email: "jane@example.com",
      phone: "+1 234 567 8900",
      nationalId: "12345678901234",
      birthDate: "1990-05-01",
      hireDate: "2026-01-05",
      departmentId: DEPARTMENT,
      positionId: "",
      branchId: "",
      managerId: MANAGER,
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data).toEqual({
        firstNameEn: "Jane",
        lastNameEn: "Smith",
        firstNameAr: "جين",
        lastNameAr: "سميث",
        email: "jane@example.com",
        phone: "+1 234 567 8900",
        nationalId: "12345678901234",
        birthDate: "1990-05-01",
        hireDate: "2026-01-05",
        departmentId: DEPARTMENT,
        positionId: null,
        branchId: null,
        managerId: MANAGER,
      })
    }
  })

  it("turns blank optional fields into null", () => {
    const parsed = CreateEmployeeFormSchema.safeParse({
      firstNameEn: "Jane",
      lastNameEn: "Smith",
      firstNameAr: "",
      lastNameAr: "   ",
      email: "   ",
      phone: "",
      nationalId: "",
      birthDate: "",
      hireDate: "",
      departmentId: "",
      positionId: "",
      branchId: "",
      managerId: "",
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.firstNameAr).toBeNull()
      expect(parsed.data.lastNameAr).toBeNull()
      expect(parsed.data.email).toBeNull()
      expect(parsed.data.phone).toBeNull()
      expect(parsed.data.nationalId).toBeNull()
      expect(parsed.data.birthDate).toBeNull()
      expect(parsed.data.hireDate).toBeNull()
      expect(parsed.data.departmentId).toBeNull()
      expect(parsed.data.managerId).toBeNull()
      expect(toCreateEmployeeInput(parsed.data).firstNameEn).toBe("Jane")
    }
  })

  it("rejects a blank first or last name", () => {
    expect(
      CreateEmployeeFormSchema.safeParse({
        ...getCreateEmployeeDefaults(),
        firstNameEn: "",
        lastNameEn: "Smith",
      }).success,
    ).toBe(false)
    expect(
      CreateEmployeeFormSchema.safeParse({
        ...getCreateEmployeeDefaults(),
        firstNameEn: "Jane",
        lastNameEn: "",
      }).success,
    ).toBe(false)
  })

  it("rejects an invalid email, a phone with too few digits and a bad date", () => {
    const base = {
      ...getCreateEmployeeDefaults(),
      firstNameEn: "Jane",
      lastNameEn: "Smith",
    }
    expect(
      CreateEmployeeFormSchema.safeParse({ ...base, email: "not-an-email" })
        .success,
    ).toBe(false)
    expect(
      CreateEmployeeFormSchema.safeParse({ ...base, phone: "12" }).success,
    ).toBe(false)
    expect(
      CreateEmployeeFormSchema.safeParse({ ...base, birthDate: "01/05/1990" })
        .success,
    ).toBe(false)
  })

  it("rejects a non-uuid id link", () => {
    expect(
      CreateEmployeeFormSchema.safeParse({
        ...getCreateEmployeeDefaults(),
        firstNameEn: "Jane",
        lastNameEn: "Smith",
        managerId: "not-a-uuid",
      }).success,
    ).toBe(false)
  })
})

describe("UpdateEmployeeFormSchema", () => {
  it("accepts a status change to ACTIVE or SUSPENDED, never TERMINATED", () => {
    const base = {
      firstNameEn: "Jane",
      lastNameEn: "Smith",
      firstNameAr: "",
      lastNameAr: "",
      email: "",
      phone: "",
      nationalId: "",
      birthDate: "",
      hireDate: "",
      departmentId: "",
      positionId: "",
      branchId: "",
      managerId: "",
    }
    expect(
      UpdateEmployeeFormSchema.safeParse({ ...base, status: "ACTIVE" }).success,
    ).toBe(true)
    expect(
      UpdateEmployeeFormSchema.safeParse({ ...base, status: "SUSPENDED" })
        .success,
    ).toBe(true)
    expect(
      UpdateEmployeeFormSchema.safeParse({ ...base, status: "TERMINATED" })
        .success,
    ).toBe(false)
    expect(
      UpdateEmployeeFormSchema.safeParse({ ...base, status: "ON_LEAVE" })
        .success,
    ).toBe(false)
    expect(
      UpdateEmployeeFormSchema.safeParse({ ...base, status: "DRAFT" }).success,
    ).toBe(false)
  })

  it("turns a blank status into undefined (unchanged)", () => {
    const parsed = UpdateEmployeeFormSchema.safeParse({
      firstNameEn: "Jane",
      lastNameEn: "Smith",
      firstNameAr: "",
      lastNameAr: "",
      email: "",
      phone: "",
      nationalId: "",
      birthDate: "",
      hireDate: "",
      departmentId: "",
      positionId: "",
      branchId: "",
      managerId: "",
      status: "",
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.status).toBeUndefined()
      expect(toUpdateEmployeeInput(parsed.data).status).toBeUndefined()
    }
  })
})

describe("employee form defaults", () => {
  it("starts blank on create", () => {
    expect(getCreateEmployeeDefaults()).toEqual({
      firstNameEn: "",
      lastNameEn: "",
      firstNameAr: "",
      lastNameAr: "",
      email: "",
      phone: "",
      nationalId: "",
      birthDate: "",
      hireDate: "",
      departmentId: "",
      positionId: "",
      branchId: "",
      managerId: "",
    })
  })

  it("prefills the update form from the employee, without a status for DRAFT", () => {
    const defaults = getUpdateEmployeeDefaults({
      id: "employee-1",
      orgId: "org-1",
      code: "HR-EMP-000001",
      status: "DRAFT",
      firstNameEn: "Jane",
      lastNameEn: "Smith",
      firstNameAr: null,
      lastNameAr: null,
      email: null,
      phone: "+1 234 567 8900",
      nationalId: null,
      birthDate: null,
      hireDate: "2026-01-05",
      terminationDate: null,
      terminationReason: null,
      departmentId: DEPARTMENT,
      positionId: null,
      branchId: null,
      managerId: MANAGER,
      userId: null,
      partyId: null,
      createdAt: "2026-11-29T00:00:00.000Z",
      updatedAt: "2026-11-29T00:00:00.000Z",
      deletedAt: null,
    })
    expect(defaults).toEqual({
      firstNameEn: "Jane",
      lastNameEn: "Smith",
      firstNameAr: "",
      lastNameAr: "",
      email: "",
      phone: "+1 234 567 8900",
      nationalId: "",
      birthDate: "",
      hireDate: "2026-01-05",
      departmentId: DEPARTMENT,
      positionId: "",
      branchId: "",
      managerId: MANAGER,
      status: "",
    })
  })

  it("prefills the status for an ACTIVE employee", () => {
    const defaults = getUpdateEmployeeDefaults({
      id: "employee-1",
      orgId: "org-1",
      code: "HR-EMP-000001",
      status: "ACTIVE",
      firstNameEn: "Jane",
      lastNameEn: "Smith",
      firstNameAr: null,
      lastNameAr: null,
      email: null,
      phone: null,
      nationalId: null,
      birthDate: null,
      hireDate: null,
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
    expect(defaults.status).toBe("ACTIVE")
  })
})

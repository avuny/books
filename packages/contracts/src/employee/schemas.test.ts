import { describe, expect, it } from "vitest"
import {
  CreateEmployeeSchema,
  EmployeeDtoSchema,
  EmployeeListItemDtoSchema,
  EmployeeOffsetListQuerySchema,
  EmployeeOptionsSchema,
  TerminateEmployeeResponseSchema,
  TerminateEmployeeSchema,
  UpdateEmployeeSchema,
} from "./schemas.js"

const departmentId = "11111111-1111-4111-8111-111111111111"
const branchId = "22222222-2222-4222-8222-222222222222"
const employeeId = "33333333-3333-4333-8333-333333333333"

const createInput = {
  firstNameEn: "Sara",
      lastNameEn: "Ahmed",
  firstNameAr: "سارة",
      lastNameAr: "أحمد",
  hireDate: "2026-01-15",
}

describe("employee schemas", () => {
  it("create requires names and a hire date, nothing else (SPEC §3)", () => {
    const parsed = CreateEmployeeSchema.parse(createInput)
    expect(parsed.nationalId).toBeUndefined()
    expect(parsed.birthDate).toBeUndefined()
    expect(parsed.departmentId).toBeUndefined()
    expect(parsed.partyId).toBeUndefined()
    expect(
      CreateEmployeeSchema.safeParse({ firstNameAr: "سارة",
      lastNameAr: "أحمد", hireDate: "2026-01-15" })
        .success,
    ).toBe(false)
    expect(
      CreateEmployeeSchema.safeParse({ firstNameEn: "Sara",
      lastNameEn: "Ahmed", firstNameAr: "سارة", lastNameAr: "أحمد" })
        .success,
    ).toBe(false)
  })

  it("create accepts optional links and sensitive fields, and rejects a bad date", () => {
    const parsed = CreateEmployeeSchema.parse({
      ...createInput,
      nationalId: "29001011234567",
      birthDate: "1990-01-01",
      departmentId,
      branchId,
      managerId: employeeId,
      userId: "44444444-4444-4444-8444-444444444444",
      partyId: "55555555-5555-4555-8555-555555555555",
    })
    expect(parsed.departmentId).toBe(departmentId)
    expect(parsed.birthDate).toBe("1990-01-01")
    expect(
      CreateEmployeeSchema.safeParse({ ...createInput, hireDate: "2026-13-01" })
        .success,
    ).toBe(false)
    expect(
      CreateEmployeeSchema.safeParse({ ...createInput, hireDate: "15/01/2026" })
        .success,
    ).toBe(false)
  })

  it("create has no code and no status: both are server-set (SPEC §4 R1)", () => {
    const parsed = CreateEmployeeSchema.parse({
      ...createInput,
      code: "HR-EMP-000001",
      status: "ACTIVE",
    } as unknown as Record<string, unknown>)
    expect("code" in parsed).toBe(false)
    expect("status" in parsed).toBe(false)
  })

  it("create rejects a termination date (SPEC §4 R2)", () => {
    expect(
      CreateEmployeeSchema.safeParse({
        ...createInput,
        terminationDate: "2026-06-01",
      }).success,
    ).toBe(false)
    expect(
      CreateEmployeeSchema.parse({ ...createInput, terminationDate: null })
        .terminationDate,
    ).toBeNull()
  })

  it("update accepts a partial patch and rejects an empty one", () => {
    expect(UpdateEmployeeSchema.parse({ firstNameEn: "Sara" }).firstNameEn).toBe(
      "Sara Ali",
    )
    expect(UpdateEmployeeSchema.safeParse({}).success).toBe(false)
    expect(UpdateEmployeeSchema.parse({ nationalId: null }).nationalId).toBeNull()
    expect(UpdateEmployeeSchema.parse({ managerId: null }).managerId).toBeNull()
  })

  it("update status accepts the full enum; the service rejects disallowed targets with 409 (D-EMP-6 as amended)", () => {
    for (const status of [
      "DRAFT",
      "ACTIVE",
      "ON_LEAVE",
      "SUSPENDED",
      "TERMINATED",
    ]) {
      expect(UpdateEmployeeSchema.parse({ status }).status).toBe(status)
    }
    // A non-enum value is still rejected at the schema.
    expect(UpdateEmployeeSchema.safeParse({ status: "ARCHIVED" }).success).toBe(
      false,
    )
  })

  it("terminate requires a non-empty reason (D-EMP-4)", () => {
    expect(TerminateEmployeeSchema.parse({ reason: "Redundancy" }).reason).toBe(
      "Redundancy",
    )
    expect(TerminateEmployeeSchema.safeParse({ reason: "   " }).success).toBe(
      false,
    )
    expect(TerminateEmployeeSchema.safeParse({}).success).toBe(false)
  })

  it("list query defaults to page 1 / 20 and accepts status, department and branch filters", () => {
    const parsed = EmployeeOffsetListQuerySchema.parse({})
    expect(parsed.page).toBe(1)
    expect(parsed.pageSize).toBe(20)
    // `search` is a genuinely optional key: callers may omit it
    // (a `.transform()` after `.optional()` would make it required
    // in the inferred type).
    expect(parsed.search).toBeUndefined()
    const filtered = EmployeeOffsetListQuerySchema.parse({
      status: "ACTIVE",
      departmentId,
      branchId,
      search: "sara",
    })
    expect(filtered.status).toBe("ACTIVE")
    expect(filtered.departmentId).toBe(departmentId)
    expect(filtered.branchId).toBe(branchId)
    expect(
      EmployeeOffsetListQuerySchema.safeParse({ status: "ARCHIVED" }).success,
    ).toBe(false)
    expect(
      EmployeeOffsetListQuerySchema.safeParse({ pageSize: 101 }).success,
    ).toBe(false)
  })

  it("options query defaults the limit to 20 and caps it at 50", () => {
    expect(EmployeeOptionsSchema.parse({}).limit).toBe(20)
    expect(EmployeeOptionsSchema.safeParse({ limit: 51 }).success).toBe(false)
  })

  it("DTO round-trips a full employee and rejects a bad status", () => {
    const dto = {
      id: employeeId,
      orgId: "66666666-6666-4666-8666-666666666666",
      code: "HR-EMP-000001",
      status: "ACTIVE",
      firstNameEn: "Sara",
      lastNameEn: "Ahmed",
      firstNameAr: "سارة",
      lastNameAr: "أحمد",
      nationalId: "29001011234567",
      birthDate: "1990-01-01",
      hireDate: "2026-01-15",
      terminationDate: null,
      departmentId,
      positionId: null,
      managerId: null,
      branchId,
      userId: null,
      partyId: null,
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "2026-01-15T10:00:00.000Z",
      deletedAt: null,
    }
    expect(EmployeeDtoSchema.parse(dto)).toEqual(dto)
    expect(
      EmployeeDtoSchema.safeParse({ ...dto, status: "ARCHIVED" }).success,
    ).toBe(false)
  })

  it("list items omit sensitive fields entirely (H7)", () => {
    const dto = {
      id: employeeId,
      orgId: "66666666-6666-4666-8666-666666666666",
      code: "HR-EMP-000001",
      status: "ACTIVE",
      firstNameEn: "Sara",
      lastNameEn: "Ahmed",
      firstNameAr: "سارة",
      lastNameAr: "أحمد",
      nationalId: "29001011234567",
      birthDate: "1990-01-01",
      hireDate: "2026-01-15",
      terminationDate: null,
      departmentId,
      positionId: null,
      managerId: null,
      branchId,
      userId: null,
      partyId: null,
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "2026-01-15T10:00:00.000Z",
      deletedAt: null,
    }
    const item = EmployeeListItemDtoSchema.parse(dto)
    expect("nationalId" in item).toBe(false)
    expect("birthDate" in item).toBe(false)
    expect(item.code).toBe("HR-EMP-000001")
  })

  it("terminate response carries the terminated employee DTO", () => {
    const dto = {
      id: employeeId,
      orgId: "66666666-6666-4666-8666-666666666666",
      code: "HR-EMP-000001",
      status: "TERMINATED",
      firstNameEn: "Sara",
      lastNameEn: "Ahmed",
      firstNameAr: "سارة",
      lastNameAr: "أحمد",
      nationalId: null,
      birthDate: null,
      hireDate: "2026-01-15",
      terminationDate: "2026-06-01",
      departmentId,
      positionId: null,
      managerId: null,
      branchId,
      userId: null,
      partyId: null,
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "2026-06-01T10:00:00.000Z",
      deletedAt: null,
    }
    expect(TerminateEmployeeResponseSchema.parse({ employee: dto })).toEqual({
      employee: dto,
    })
  })
})

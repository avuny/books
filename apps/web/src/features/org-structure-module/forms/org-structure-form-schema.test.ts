import { describe, expect, it } from "vitest"

import { orgStructureTranslationsEn } from "@avuny/contracts/org-structure"

import {
  createBranchFormSchema,
  createDepartmentFormSchema,
  createGradeFormSchema,
  createPositionFormSchema,
  updateDepartmentFormSchema,
  updatePositionFormSchema,
  getCreateDepartmentDefaults,
  getCreateGradeDefaults,
  getCreatePositionDefaults,
  getUpdateDepartmentDefaults,
  toCreateDepartmentInput,
  toCreateGradeInput,
  toCreatePositionInput,
  toUpdateDepartmentInput,
} from "./org-structure-form-schema"

const validation = orgStructureTranslationsEn.validation
const branchCreateSchema = createBranchFormSchema(validation)
const departmentCreateSchema = createDepartmentFormSchema(validation)
const gradeCreateSchema = createGradeFormSchema(validation)
const positionCreateSchema = createPositionFormSchema(validation)
const departmentUpdateSchema = updateDepartmentFormSchema(validation)
const positionUpdateSchema = updatePositionFormSchema(validation)

const PARENT = "33333333-3333-4333-8333-333333333333"
const HEAD = "22222222-2222-4222-8222-222222222222"
const DEPARTMENT = "44444444-4444-4444-8444-444444444444"
const GRADE = "55555555-5555-4555-8555-555555555555"

describe("createDepartmentFormSchema", () => {
  it("accepts a full department and keeps every value", () => {
    const parsed = departmentCreateSchema.safeParse({
      code: "FIN",
      nameEn: "Finance",
      nameAr: "المالية",
      parentId: PARENT,
      headEmployeeId: HEAD,
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data).toEqual({
        code: "FIN",
        nameEn: "Finance",
        nameAr: "المالية",
        parentId: PARENT,
        headEmployeeId: HEAD,
      })
    }
  })

  it("turns blank optional links into null", () => {
    const parsed = departmentCreateSchema.safeParse({
      code: "FIN",
      nameEn: "Finance",
      nameAr: "المالية",
      parentId: "",
      headEmployeeId: "",
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.parentId).toBeNull()
      expect(parsed.data.headEmployeeId).toBeNull()
    }
  })

  it("refuses a non-uuid parent", () => {
    expect(
      departmentCreateSchema.safeParse({
        code: "FIN",
        nameEn: "Finance",
        nameAr: "المالية",
        parentId: "not-a-uuid",
        headEmployeeId: "",
      }).success
    ).toBe(false)
  })

  it("sends the Arabic name as a translation map beside the legacy field (#2077)", () => {
    const parsed = departmentCreateSchema.safeParse({
      ...getCreateDepartmentDefaults(),
      code: "FIN",
      nameEn: "Finance",
      nameAr: "المالية",
    })
    expect(parsed.success).toBe(true)
    if (!parsed.success) return
    // Both, and equal: the API refuses a nameAr that disagrees with nameTranslations.ar.
    expect(toCreateDepartmentInput(parsed.data)).toMatchObject({
      nameAr: "المالية",
      nameTranslations: { ar: "المالية" },
    })
    const update = departmentUpdateSchema.safeParse({
      ...getCreateDepartmentDefaults(),
      code: "FIN",
      nameEn: "Finance",
      nameAr: "المالية",
      status: "INACTIVE",
    })
    expect(update.success).toBe(true)
    if (!update.success) return
    expect(toUpdateDepartmentInput(update.data)).toMatchObject({
      nameAr: "المالية",
      nameTranslations: { ar: "المالية" },
      status: "INACTIVE",
    })
  })

  it("sends no map when the Arabic name is only whitespace", () => {
    // The form schema rejects an empty nameAr, but the mapper must not invent a map from padding.
    const values = {
      ...getCreateDepartmentDefaults(),
      code: "OPS",
      nameEn: "Operations",
      nameAr: "   ",
    }
    expect(toCreateDepartmentInput(values as never)).not.toHaveProperty(
      "nameTranslations"
    )
  })

  it("strips the status on create and keeps it on update", () => {
    const values = {
      ...getCreateDepartmentDefaults(),
      code: "FIN",
      nameEn: "Finance",
      nameAr: "المالية",
      parentId: "",
      headEmployeeId: "",
      status: "INACTIVE",
    }
    const parsed = departmentUpdateSchema.safeParse(values)
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(toCreateDepartmentInput(parsed.data)).not.toHaveProperty("status")
      expect(toUpdateDepartmentInput(parsed.data).status).toBe("INACTIVE")
      expect(
        getUpdateDepartmentDefaults({
          id: "dept-1",
          orgId: "org-1",
          code: "FIN",
          nameEn: "Finance",
          nameAr: "المالية",
          nameTranslations: {},
          parentId: null,
          headEmployeeId: null,
          status: "INACTIVE",
          createdAt: "2026-11-29T00:00:00.000Z",
          updatedAt: "2026-11-29T00:00:00.000Z",
          deletedAt: null,
        }).status
      ).toBe("INACTIVE")
    }
  })
})

describe("createPositionFormSchema", () => {
  it("accepts a full position with a numeric headcount from text", () => {
    const parsed = positionCreateSchema.safeParse({
      ...getCreatePositionDefaults(),
      code: "ACC",
      titleEn: "Accountant",
      titleAr: "محاسب",
      departmentId: DEPARTMENT,
      gradeId: GRADE,
      headcountPlanned: "3",
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.headcountPlanned).toBe(3)
      expect(
        toCreatePositionInput({ ...parsed.data, status: undefined })
          .departmentId
      ).toBe(DEPARTMENT)
    }
  })

  it("turns a blank department and headcount into null (backend: nullish)", () => {
    const parsed = positionCreateSchema.safeParse({
      ...getCreatePositionDefaults(),
      code: "ACC",
      titleEn: "Accountant",
      titleAr: "محاسب",
      departmentId: "",
      gradeId: "",
      headcountPlanned: "",
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.departmentId).toBeNull()
      expect(parsed.data.headcountPlanned).toBeNull()
    }
  })

  it("keeps the status on update", () => {
    const parsed = positionUpdateSchema.safeParse({
      ...getCreatePositionDefaults(),
      code: "ACC",
      titleEn: "Accountant",
      titleAr: "محاسب",
      departmentId: DEPARTMENT,
      gradeId: "",
      headcountPlanned: "2",
      status: "INACTIVE",
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) expect(parsed.data.status).toBe("INACTIVE")
  })
})

describe("createBranchFormSchema", () => {
  it("turns a blank address into null", () => {
    const parsed = branchCreateSchema.safeParse({
      code: "CAI",
      name: "Cairo",
      address: "",
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) expect(parsed.data.address).toBeNull()
  })
})

describe("createGradeFormSchema", () => {
  it("accepts a band and turns blanks into null", () => {
    const parsed = gradeCreateSchema.safeParse({
      ...getCreateGradeDefaults(),
      code: "G1",
      name: "G1",
      rank: "1",
      salaryBandMin: "100000",
      salaryBandMax: "200000",
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.salaryBandMin).toBe(100000)
      expect(parsed.data.salaryBandMax).toBe(200000)
      expect(
        toCreateGradeInput({ ...parsed.data, status: undefined }).rank
      ).toBe(1)
    }
  })

  it("refuses a band whose max is below its min", () => {
    expect(
      gradeCreateSchema.safeParse({
        ...getCreateGradeDefaults(),
        code: "G1",
        name: "G1",
        rank: "1",
        salaryBandMin: "200000",
        salaryBandMax: "100000",
      }).success
    ).toBe(false)
  })

  it("accepts a one-sided band", () => {
    const parsed = gradeCreateSchema.safeParse({
      ...getCreateGradeDefaults(),
      code: "G1",
      name: "G1",
      rank: "1",
      salaryBandMin: "",
      salaryBandMax: "200000",
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.salaryBandMin).toBeNull()
      expect(parsed.data.salaryBandMax).toBe(200000)
    }
  })
})

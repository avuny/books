import { describe, expect, it } from "vitest"
import {
  BranchDtoSchema,
  BranchListItemDtoSchema,
  BranchOffsetListQuerySchema,
  CreateBranchSchema,
  CreateDepartmentSchema,
  CreateGradeSchema,
  CreatePositionSchema,
  DepartmentDtoSchema,
  DepartmentOffsetListQuerySchema,
  GradeDtoSchema,
  GradeListItemDtoSchema,
  OrgChartResponseSchema,
  PositionDtoSchema,
  PositionOffsetListQuerySchema,
  UpdateDepartmentSchema,
  UpdateGradeSchema,
  UpdatePositionSchema,
} from "./schemas.js"

const departmentId = "11111111-1111-4111-8111-111111111111"
const positionId = "22222222-2222-4222-8222-222222222222"
const branchId = "33333333-3333-4333-8333-333333333333"
const gradeId = "44444444-4444-4444-8444-444444444444"
const employeeId = "55555555-5555-4555-8555-555555555555"

describe("org-structure schemas", () => {
  it("department create requires code and both names, nothing else (SPEC §3)", () => {
    const parsed = CreateDepartmentSchema.parse({
      code: "ENG",
      nameEn: "Engineering",
      nameAr: "الهندسة",
    })
    expect(parsed.parentId).toBeUndefined()
    expect(parsed.headEmployeeId).toBeUndefined()
    expect(
      CreateDepartmentSchema.safeParse({ code: "ENG", nameEn: "Engineering" })
        .success,
    ).toBe(false)
    expect(
      CreateDepartmentSchema.safeParse({
        nameEn: "Engineering",
        nameAr: "الهندسة",
      }).success,
    ).toBe(false)
  })

  it("department create has no status: it is server-set to ACTIVE", () => {
    const parsed = CreateDepartmentSchema.parse({
      code: "ENG",
      nameEn: "Engineering",
      nameAr: "الهندسة",
      status: "INACTIVE",
    } as unknown as Record<string, unknown>)
    expect("status" in parsed).toBe(false)
  })

  it("department create accepts optional parent and head links", () => {
    const parsed = CreateDepartmentSchema.parse({
      code: "ENG-FE",
      nameEn: "Frontend",
      nameAr: "الواجهات",
      parentId: departmentId,
      headEmployeeId: employeeId,
    })
    expect(parsed.parentId).toBe(departmentId)
    expect(parsed.headEmployeeId).toBe(employeeId)
  })

  it("department update accepts a partial patch and rejects an empty one", () => {
    expect(UpdateDepartmentSchema.parse({ nameEn: "Eng" }).nameEn).toBe("Eng")
    expect(UpdateDepartmentSchema.safeParse({}).success).toBe(false)
    expect(UpdateDepartmentSchema.parse({ parentId: null }).parentId).toBeNull()
    expect(
      UpdateDepartmentSchema.parse({ headEmployeeId: null }).headEmployeeId,
    ).toBeNull()
    expect(UpdateDepartmentSchema.parse({ status: "INACTIVE" }).status).toBe(
      "INACTIVE",
    )
    expect(
      UpdateDepartmentSchema.safeParse({ status: "DRAFT" }).success,
    ).toBe(false)
  })

  it("position create requires code and both titles; headcount is optional", () => {
    const parsed = CreatePositionSchema.parse({
      code: "SEN-ENG",
      titleEn: "Senior Engineer",
      titleAr: "مهندس أول",
    })
    expect(parsed.departmentId).toBeUndefined()
    expect(parsed.headcountPlanned).toBeUndefined()
    expect(
      CreatePositionSchema.safeParse({
        code: "SEN-ENG",
        titleEn: "Senior Engineer",
        titleAr: "مهندس أول",
        headcountPlanned: -1,
      }).success,
    ).toBe(false)
  })

  it("position update accepts clearing the department and grade links", () => {
    expect(UpdatePositionSchema.parse({ departmentId: null }).departmentId).toBeNull()
    expect(UpdatePositionSchema.parse({ gradeId: null }).gradeId).toBeNull()
    expect(
      UpdatePositionSchema.parse({ headcountPlanned: null }).headcountPlanned,
    ).toBeNull()
  })

  it("branch create requires code and name; address is optional", () => {
    const parsed = CreateBranchSchema.parse({
      code: "CAI-01",
      name: "Cairo branch",
    })
    expect(parsed.address).toBeUndefined()
    expect(
      CreateBranchSchema.safeParse({ code: "CAI-01" }).success,
    ).toBe(false)
  })

  it("grade create requires code, name and rank; the band is optional and ordered", () => {
    const parsed = CreateGradeSchema.parse({
      code: "G7",
      name: "Senior",
      rank: 7,
      salaryBandMin: 5000000,
      salaryBandMax: 9000000,
    })
    expect(parsed.salaryBandMin).toBe(5000000)
    expect(
      CreateGradeSchema.safeParse({
        code: "G7",
        name: "Senior",
        rank: 7,
        salaryBandMin: 9000000,
        salaryBandMax: 5000000,
      }).success,
    ).toBe(false)
    expect(
      CreateGradeSchema.safeParse({
        code: "G7",
        name: "Senior",
        rank: 0,
      }).success,
    ).toBe(false)
    expect(
      CreateGradeSchema.safeParse({
        code: "G7",
        name: "Senior",
        rank: 7,
        salaryBandMin: -1,
      }).success,
    ).toBe(false)
  })

  it("grade update accepts clearing the band and rejects an empty patch", () => {
    expect(UpdateGradeSchema.parse({ salaryBandMin: null }).salaryBandMin).toBeNull()
    expect(UpdateGradeSchema.safeParse({}).success).toBe(false)
  })

  it("list queries default to page 1 / 20 and accept status and filters", () => {
    const dept = DepartmentOffsetListQuerySchema.parse({})
    expect(dept.page).toBe(1)
    expect(dept.pageSize).toBe(20)
    expect(dept.search).toBeUndefined()
    const filtered = DepartmentOffsetListQuerySchema.parse({
      status: "INACTIVE",
      parentId: departmentId,
      search: "eng",
    })
    expect(filtered.status).toBe("INACTIVE")
    expect(filtered.parentId).toBe(departmentId)
    expect(
      DepartmentOffsetListQuerySchema.safeParse({ status: "DRAFT" }).success,
    ).toBe(false)
    expect(
      PositionOffsetListQuerySchema.parse({
        departmentId,
        gradeId,
      }),
    ).toMatchObject({ departmentId, gradeId })
    expect(
      BranchOffsetListQuerySchema.safeParse({ pageSize: 101 }).success,
    ).toBe(false)
  })

  it("department DTO round-trips and rejects a bad status", () => {
    const dto = {
      id: departmentId,
      orgId: "66666666-6666-4666-8666-666666666666",
      code: "ENG",
      status: "ACTIVE",
      nameEn: "Engineering",
      nameAr: "الهندسة",
      nameTranslations: { ar: "الهندسة" },
      parentId: null,
      headEmployeeId: null,
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "2026-01-15T10:00:00.000Z",
      deletedAt: null,
    }
    expect(DepartmentDtoSchema.parse(dto)).toEqual(dto)
    expect(
      DepartmentDtoSchema.safeParse({ ...dto, status: "DRAFT" }).success,
    ).toBe(false)
  })

  it("position DTO carries vacancy count and the headcount flag", () => {
    const dto = {
      id: positionId,
      orgId: "66666666-6666-4666-8666-666666666666",
      code: "SEN-ENG",
      status: "ACTIVE",
      titleEn: "Senior Engineer",
      titleAr: "مهندس أول",
      departmentId,
      gradeId,
      headcountPlanned: 2,
      vacancyCount: 1,
      headcountExceeded: false,
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "2026-01-15T10:00:00.000Z",
      deletedAt: null,
    }
    expect(PositionDtoSchema.parse(dto)).toEqual(dto)
    expect(
      PositionDtoSchema.parse({ ...dto, headcountPlanned: null })
        .vacancyCount,
    ).toBe(1)
  })

  it("branch DTO round-trips with a nullable address", () => {
    const dto = {
      id: branchId,
      orgId: "66666666-6666-4666-8666-666666666666",
      code: "CAI-01",
      status: "ACTIVE",
      name: "Cairo branch",
      address: null,
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "2026-01-15T10:00:00.000Z",
      deletedAt: null,
    }
    expect(BranchDtoSchema.parse(dto)).toEqual(dto)
    expect(BranchListItemDtoSchema.parse(dto)).toEqual(dto)
  })

  it("grade list items omit the salary band entirely (H7)", () => {
    const dto = {
      id: gradeId,
      orgId: "66666666-6666-4666-8666-666666666666",
      code: "G7",
      status: "ACTIVE",
      name: "Senior",
      rank: 7,
      salaryBandMin: 5000000,
      salaryBandMax: 9000000,
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "2026-01-15T10:00:00.000Z",
      deletedAt: null,
    }
    expect(GradeDtoSchema.parse(dto)).toEqual(dto)
    const item = GradeListItemDtoSchema.parse(dto)
    expect("salaryBandMin" in item).toBe(false)
    expect("salaryBandMax" in item).toBe(false)
    expect(item.rank).toBe(7)
  })

  it("org chart response carries the cap and the truncated flag (SPEC §4 R4)", () => {
    const chart = {
      departments: [
        {
          id: departmentId,
          code: "ENG",
          nameEn: "Engineering",
          nameAr: "الهندسة",
          headEmployee: {
            id: employeeId,
            name: "Sara Ahmed",
          },
          children: [],
          employees: [
            {
              id: employeeId,
              code: "HR-EMP-000001",
              name: "Sara Ahmed",
              positionId,
              positionTitle: "Senior Engineer",
              managerId: null,
              reports: [],
            },
          ],
        },
      ],
      unassignedEmployees: [],
      depth: 1,
      depthCap: 10,
      truncated: false,
    }
    expect(OrgChartResponseSchema.parse(chart)).toEqual(chart)
    expect(
      OrgChartResponseSchema.safeParse({ ...chart, depthCap: 5 }).success,
    ).toBe(false)
  })
})

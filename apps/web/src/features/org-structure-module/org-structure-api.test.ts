import { describe, expect, it } from "vitest"

import {
  normalizeBranch,
  normalizeDepartment,
  normalizeGrade,
  normalizeGradeListItem,
  normalizeOrgChart,
  normalizePosition,
  normalizePositionListItem,
} from "./org-structure-api"

const base = {
  id: "dept-1",
  orgId: "org-1",
  code: "HR-DEPT-000001",
  status: "ACTIVE",
  createdAt: "2026-11-29T00:00:00.000Z",
  updatedAt: "2026-11-29T00:00:00.000Z",
} as const

describe("org-structure-api normalization", () => {
  it("turns missing nullable department fields into null", () => {
    expect(
      normalizeDepartment({ ...base, nameEn: "Finance" }),
    ).toEqual({
      id: "dept-1",
      orgId: "org-1",
      code: "HR-DEPT-000001",
      nameEn: "Finance",
      nameAr: "",
      nameTranslations: {},
      parentId: null,
      headEmployeeId: null,
      status: "ACTIVE",
      createdAt: "2026-11-29T00:00:00.000Z",
      updatedAt: "2026-11-29T00:00:00.000Z",
      deletedAt: null,
    })
  })

  it("keeps present department values untouched", () => {
    const department = normalizeDepartment({
      ...base,
      nameEn: "Finance",
      nameAr: "المالية",
      parentId: "dept-0",
      headEmployeeId: "employee-1",
      deletedAt: "2026-11-29T01:00:00.000Z",
    })
    expect(department.nameAr).toBe("المالية")
    expect(department.parentId).toBe("dept-0")
    expect(department.headEmployeeId).toBe("employee-1")
    expect(department.deletedAt).toBe("2026-11-29T01:00:00.000Z")
  })

  it("normalizes a position: nullable links, vacancy from the server", () => {
    const position = normalizePositionListItem({
      id: "pos-1",
      orgId: "org-1",
      code: "HR-POS-000001",
      titleEn: "Accountant",
      departmentId: "dept-1",
      headcountPlanned: 3,
      vacancyCount: 2,
      headcountExceeded: false,
      status: "ACTIVE",
      createdAt: "2026-11-29T00:00:00.000Z",
      updatedAt: "2026-11-29T00:00:00.000Z",
    })
    expect(position.titleAr).toBe("")
    expect(position.gradeId).toBeNull()
    expect(position.vacancyCount).toBe(2)
    expect(position.headcountExceeded).toBe(false)
    expect(
      normalizePosition({
        ...position,
        titleAr: "محاسب",
        gradeId: "grade-1",
      }).titleAr,
    ).toBe("محاسب")
  })

  it("turns a missing position headcount and vacancy into null", () => {
    const position = normalizePosition({
      id: "pos-1",
      orgId: "org-1",
      code: "HR-POS-000001",
      titleEn: "Accountant",
      titleAr: "محاسب",
      status: "ACTIVE",
      createdAt: "2026-11-29T00:00:00.000Z",
      updatedAt: "2026-11-29T00:00:00.000Z",
    })
    expect(position.departmentId).toBeNull()
    expect(position.headcountPlanned).toBeNull()
    expect(position.vacancyCount).toBeNull()
    expect(position.headcountExceeded).toBe(false)
  })

  it("normalizes a branch with a null address by default", () => {
    expect(
      normalizeBranch({ ...base, name: "Cairo", id: "branch-1" }),
    ).toEqual({
      id: "branch-1",
      orgId: "org-1",
      code: "HR-DEPT-000001",
      name: "Cairo",
      address: null,
      status: "ACTIVE",
      createdAt: "2026-11-29T00:00:00.000Z",
      updatedAt: "2026-11-29T00:00:00.000Z",
      deletedAt: null,
    })
  })

  it("keeps the grade salary band on the single read", () => {
    const grade = normalizeGrade({
      ...base,
      id: "grade-1",
      name: "G1",
      rank: 1,
      salaryBandMin: 100000,
      salaryBandMax: 200000,
    })
    expect(grade.salaryBandMin).toBe(100000)
    expect(grade.salaryBandMax).toBe(200000)
  })

  it("never carries salary keys on a grade list item", () => {
    const item = normalizeGradeListItem({
      ...base,
      id: "grade-1",
      name: "G1",
      rank: 1,
    })
    expect(item).not.toHaveProperty("salaryBandMin")
    expect(item).not.toHaveProperty("salaryBandMax")
    expect(item.rank).toBe(1)
  })

  it("normalizes the org chart tree recursively", () => {
    const chart = normalizeOrgChart({
      departments: [
        {
          id: "dept-1",
          code: "FIN",
          nameEn: "Finance",
          nameAr: "المالية",
          headEmployee: { id: "emp-0", name: "Sara Head" },
          children: [
            {
              id: "dept-2",
              code: "ACC",
              nameEn: "Accounting",
              nameAr: "المحاسبة",
              headEmployee: null,
              children: [],
              employees: [],
            },
          ],
          employees: [
            {
              id: "emp-1",
              code: "EMP-1",
              name: "Sara",
              positionId: "pos-1",
              positionTitle: "Accountant",
              managerId: null,
              reports: [
                {
                  id: "emp-2",
                  code: "EMP-2",
                  name: "Omar",
                  positionId: null,
                  positionTitle: null,
                  managerId: "emp-1",
                  reports: [],
                },
              ],
            },
          ],
        },
      ],
      unassignedEmployees: [
        {
          id: "emp-3",
          code: "EMP-3",
          name: "Lina",
          positionId: null,
          positionTitle: null,
          managerId: null,
          reports: [],
        },
      ],
      depth: 2,
      depthCap: 10,
      truncated: true,
    })
    expect(chart.depth).toBe(2)
    expect(chart.depthCap).toBe(10)
    expect(chart.truncated).toBe(true)
    expect(chart.departments[0]?.nameEn).toBe("Finance")
    expect(chart.departments[0]?.headEmployee?.name).toBe("Sara Head")
    expect(chart.departments[0]?.children[0]?.code).toBe("ACC")
    expect(chart.departments[0]?.employees[0]?.name).toBe("Sara")
    expect(chart.departments[0]?.employees[0]?.positionTitle).toBe(
      "Accountant",
    )
    expect(chart.departments[0]?.employees[0]?.reports[0]?.name).toBe("Omar")
    expect(chart.unassignedEmployees[0]?.name).toBe("Lina")
  })
})

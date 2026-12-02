import { describe, expect, it } from "vitest"
import {
  isDepartmentDeletable,
  isGradeDeletable,
  isPositionDeletable,
  isValidSalaryBand,
  vacancyForPosition,
  wouldCreateDepartmentCycle,
} from "../org-structure.rules.js"

describe("org-structure rules", () => {
  it("SPEC §4 R1: a parent chain that reaches the department itself is a cycle", async () => {
    // A (root) <- B <- C; reparenting A under C cycles.
    const parents: Record<string, string | null> = {
      deptB: "deptA",
      deptC: "deptB",
      deptA: null,
    }
    const findParent = async (id: string) => parents[id] ?? null
    expect(await wouldCreateDepartmentCycle("deptA", "deptC", findParent)).toBe(
      true
    )
    // Reparenting C under A is fine.
    expect(await wouldCreateDepartmentCycle("deptC", "deptA", findParent)).toBe(
      false
    )
    // A department cannot be its own parent.
    expect(await wouldCreateDepartmentCycle("deptA", "deptA", findParent)).toBe(
      true
    )
    // A dangling parent link ends the walk: not a cycle.
    expect(
      await wouldCreateDepartmentCycle("deptA", "dept-gone", async () => null)
    ).toBe(false)
  })

  it("SPEC §4 R1: a chain deeper than 100 is a cycle (already corrupt)", async () => {
    // A chain that never ends and never reaches the department.
    const findParent = async (id: string) => `next-${id}`
    expect(
      await wouldCreateDepartmentCycle("deptA", "deptB", findParent)
    ).toBe(true)
  })

  it("SPEC §4 R3: vacancy is plan minus ACTIVE holders, floored at 0", () => {
    expect(vacancyForPosition(5, 2)).toEqual({
      vacancyCount: 3,
      headcountExceeded: false,
    })
    expect(vacancyForPosition(2, 2)).toEqual({
      vacancyCount: 0,
      headcountExceeded: false,
    })
    // Exceeding the plan warns, never blocks.
    expect(vacancyForPosition(2, 5)).toEqual({
      vacancyCount: 0,
      headcountExceeded: true,
    })
    expect(vacancyForPosition(null, 5)).toEqual({
      vacancyCount: null,
      headcountExceeded: false,
    })
  })

  it("SPEC §4 R2: a department is deletable only when nothing references it", () => {
    expect(
      isDepartmentDeletable({
        employeeCount: 0,
        positionCount: 0,
        childDepartmentCount: 0,
      })
    ).toBe(true)
    expect(
      isDepartmentDeletable({
        employeeCount: 1,
        positionCount: 0,
        childDepartmentCount: 0,
      })
    ).toBe(false)
    expect(
      isDepartmentDeletable({
        employeeCount: 0,
        positionCount: 1,
        childDepartmentCount: 0,
      })
    ).toBe(false)
    expect(
      isDepartmentDeletable({
        employeeCount: 0,
        positionCount: 0,
        childDepartmentCount: 1,
      })
    ).toBe(false)
  })

  it("SPEC §4 R2: a position is deletable only when no employee holds it", () => {
    expect(isPositionDeletable({ employeeCount: 0 })).toBe(true)
    expect(isPositionDeletable({ employeeCount: 1 })).toBe(false)
  })

  it("SPEC §4 R2: a grade is deletable only when no position uses it", () => {
    expect(isGradeDeletable({ positionCount: 0 })).toBe(true)
    expect(isGradeDeletable({ positionCount: 1 })).toBe(false)
  })

  it("a salary band is valid when min is absent, max is absent, or min <= max", () => {
    expect(isValidSalaryBand(null, null)).toBe(true)
    expect(isValidSalaryBand(5000000, null)).toBe(true)
    expect(isValidSalaryBand(null, 9000000)).toBe(true)
    expect(isValidSalaryBand(5000000, 9000000)).toBe(true)
    expect(isValidSalaryBand(5000000, 5000000)).toBe(true)
    expect(isValidSalaryBand(9000000, 5000000)).toBe(false)
  })
})

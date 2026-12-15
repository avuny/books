import { describe, expect, it } from "vitest"
import {
  BRANCH_AUDIT_EVENTS,
  DEPARTMENT_AUDIT_EVENTS,
  GRADE_AUDIT_EVENTS,
  ORG_CHART_MAX_DEPTH,
  ORG_STRUCTURE_STATUSES,
  POSITION_AUDIT_EVENTS,
} from "./constants.js"
import { OrgStructureErrorCode } from "./errors.js"

describe("org-structure constants (CT-ENUM)", () => {
  it("defines the org-structure status lifecycle: ACTIVE / INACTIVE only", () => {
    expect(ORG_STRUCTURE_STATUSES).toEqual(["ACTIVE", "INACTIVE"])
  })

  it("defines the org chart depth cap (SPEC §4 R4)", () => {
    expect(ORG_CHART_MAX_DEPTH).toBe(10)
  })

  it("defines org-structure error codes where keys equal values", () => {
    expect(Object.keys(OrgStructureErrorCode).length).toBe(21)
    for (const [key, value] of Object.entries(OrgStructureErrorCode)) {
      expect(key).toBe(value)
    }
    expect(OrgStructureErrorCode.HR_DEPARTMENT_NOT_FOUND).toBe(
      "HR_DEPARTMENT_NOT_FOUND",
    )
    expect(OrgStructureErrorCode.HR_DEPARTMENT_CYCLE).toBe(
      "HR_DEPARTMENT_CYCLE",
    )
    expect(OrgStructureErrorCode.HR_DEPARTMENT_REFERENCED).toBe(
      "HR_DEPARTMENT_REFERENCED",
    )
    expect(OrgStructureErrorCode.HR_DEPARTMENT_CODE_CONFLICT).toBe(
      "HR_DEPARTMENT_CODE_CONFLICT",
    )
    expect(OrgStructureErrorCode.HR_DEPARTMENT_MODULE_DISABLED).toBe(
      "HR_DEPARTMENT_MODULE_DISABLED",
    )
    expect(OrgStructureErrorCode.HR_POSITION_NOT_FOUND).toBe(
      "HR_POSITION_NOT_FOUND",
    )
    expect(OrgStructureErrorCode.HR_POSITION_REFERENCED).toBe(
      "HR_POSITION_REFERENCED",
    )
    expect(OrgStructureErrorCode.HR_BRANCH_NOT_FOUND).toBe(
      "HR_BRANCH_NOT_FOUND",
    )
    expect(OrgStructureErrorCode.HR_GRADE_NOT_FOUND).toBe(
      "HR_GRADE_NOT_FOUND",
    )
    expect(OrgStructureErrorCode.HR_GRADE_REFERENCED).toBe(
      "HR_GRADE_REFERENCED",
    )
    expect(OrgStructureErrorCode.HR_GRADE_INVALID_BAND).toBe(
      "HR_GRADE_INVALID_BAND",
    )
  })

  it("defines one audit event per lifecycle action per resource (SPEC §6, H13)", () => {
    expect(DEPARTMENT_AUDIT_EVENTS).toEqual({
      CREATED: "hr_department.created",
      UPDATED: "hr_department.updated",
      DELETED: "hr_department.deleted",
    })
    expect(POSITION_AUDIT_EVENTS).toEqual({
      CREATED: "hr_position.created",
      UPDATED: "hr_position.updated",
      DELETED: "hr_position.deleted",
    })
    expect(BRANCH_AUDIT_EVENTS).toEqual({
      CREATED: "hr_branch.created",
      UPDATED: "hr_branch.updated",
      DELETED: "hr_branch.deleted",
    })
    expect(GRADE_AUDIT_EVENTS).toEqual({
      CREATED: "hr_grade.created",
      UPDATED: "hr_grade.updated",
      DELETED: "hr_grade.deleted",
      SENSITIVE_READ: "hr_grade.sensitive_read",
    })
  })
})

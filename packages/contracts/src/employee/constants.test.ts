import { describe, expect, it } from "vitest"
import { EMPLOYEE_AUDIT_EVENTS, EMPLOYEE_STATUSES } from "./constants.js"
import { EmployeeErrorCode } from "./errors.js"

describe("employee constants (CT-ENUM)", () => {
  it("defines the employee status lifecycle", () => {
    expect(EMPLOYEE_STATUSES).toEqual([
      "DRAFT",
      "ACTIVE",
      "ON_LEAVE",
      "SUSPENDED",
      "TERMINATED",
    ])
  })

  it("defines employee error codes where keys equal values", () => {
    expect(Object.keys(EmployeeErrorCode).length).toBe(11)
    for (const [key, value] of Object.entries(EmployeeErrorCode)) {
      expect(key).toBe(value)
    }
    expect(EmployeeErrorCode.HR_EMPLOYEE_NOT_FOUND).toBe(
      "HR_EMPLOYEE_NOT_FOUND",
    )
    expect(EmployeeErrorCode.HR_EMPLOYEE_PARTY_NOT_FOUND).toBe(
      "HR_EMPLOYEE_PARTY_NOT_FOUND",
    )
    expect(EmployeeErrorCode.HR_EMPLOYEE_INVALID_TRANSITION).toBe(
      "HR_EMPLOYEE_INVALID_TRANSITION",
    )
    expect(EmployeeErrorCode.HR_EMPLOYEE_ALREADY_TERMINATED).toBe(
      "HR_EMPLOYEE_ALREADY_TERMINATED",
    )
    expect(EmployeeErrorCode.HR_EMPLOYEE_DELETE_NOT_ALLOWED).toBe(
      "HR_EMPLOYEE_DELETE_NOT_ALLOWED",
    )
    expect(EmployeeErrorCode.HR_EMPLOYEE_MANAGER_CYCLE).toBe(
      "HR_EMPLOYEE_MANAGER_CYCLE",
    )
    expect(EmployeeErrorCode.HR_EMPLOYEE_MANAGER_NOT_FOUND).toBe(
      "HR_EMPLOYEE_MANAGER_NOT_FOUND",
    )
    expect(EmployeeErrorCode.HR_EMPLOYEE_PARTY_ROLE_NOT_ACTIVE).toBe(
      "HR_EMPLOYEE_PARTY_ROLE_NOT_ACTIVE",
    )
    expect(EmployeeErrorCode.HR_EMPLOYEE_TERMINATE_REASON_REQUIRED).toBe(
      "HR_EMPLOYEE_TERMINATE_REASON_REQUIRED",
    )
    expect(EmployeeErrorCode.HR_EMPLOYEE_MODULE_DISABLED).toBe(
      "HR_EMPLOYEE_MODULE_DISABLED",
    )
    expect(EmployeeErrorCode.HR_EMPLOYEE_USER_ALREADY_LINKED).toBe(
      "HR_EMPLOYEE_USER_ALREADY_LINKED",
    )
  })

  it("defines one audit event per lifecycle action (SPEC §6, H13)", () => {
    expect(EMPLOYEE_AUDIT_EVENTS).toEqual({
      CREATED: "employee.created",
      UPDATED: "employee.updated",
      DELETED: "employee.deleted",
      TERMINATED: "employee.terminated",
      SENSITIVE_READ: "employee.sensitive_read",
    })
  })
})

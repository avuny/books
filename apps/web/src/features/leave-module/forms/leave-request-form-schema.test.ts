import { describe, expect, it } from "vitest"

import { leaveTranslationsEn } from "@avuny/contracts/leave"

import {
  createLeaveRequestFormSchema,
  getCreateLeaveRequestDefaults,
  toCreateLeaveRequestInput,
  toUpdateLeaveRequestInput,
} from "./leave-request-form-schema"

const CreateLeaveRequestFormSchema = createLeaveRequestFormSchema(
  leaveTranslationsEn.validation
)

const TYPE_ID = "11111111-1111-4111-8111-111111111111"
const EMPLOYEE_ID = "22222222-2222-4222-8222-222222222222"

const valid = {
  ...getCreateLeaveRequestDefaults(),
  leaveTypeId: TYPE_ID,
  employeeId: EMPLOYEE_ID,
  startDate: "2026-12-07",
  endDate: "2026-12-08",
  reason: "Family trip",
}

describe("leave request form schema", () => {
  it("rejects an end date before the start date", () => {
    const result = CreateLeaveRequestFormSchema.safeParse({
      ...valid,
      startDate: "2026-12-08",
      endDate: "2026-12-07",
    })
    expect(result.success).toBe(false)
  })

  it("accepts a same-day half-day request", () => {
    const result = CreateLeaveRequestFormSchema.safeParse({
      ...valid,
      startDate: "2026-12-07",
      endDate: "2026-12-07",
      startHalfDay: "half",
    })
    expect(result.success).toBe(true)
  })

  it("rejects a half-day flag on a multi-day request", () => {
    const result = CreateLeaveRequestFormSchema.safeParse({
      ...valid,
      startHalfDay: "half",
    })
    expect(result.success).toBe(false)
  })

  it("rejects two half days on one day", () => {
    const result = CreateLeaveRequestFormSchema.safeParse({
      ...valid,
      startDate: "2026-12-07",
      endDate: "2026-12-07",
      startHalfDay: "half",
      endHalfDay: "half",
    })
    expect(result.success).toBe(false)
  })

  it("rejects a missing employee and a blank reason", () => {
    expect(
      CreateLeaveRequestFormSchema.safeParse({ ...valid, employeeId: "" })
        .success
    ).toBe(false)
    expect(
      CreateLeaveRequestFormSchema.safeParse({ ...valid, reason: "" }).success
    ).toBe(false)
  })

  it("maps half-day selects to booleans", () => {
    expect(
      toCreateLeaveRequestInput({
        leaveTypeId: TYPE_ID,
        employeeId: EMPLOYEE_ID,
        startDate: "2026-12-07",
        endDate: "2026-12-07",
        startHalfDay: "half",
        endHalfDay: "full",
        reason: "Family trip",
      })
    ).toEqual({
      employeeId: EMPLOYEE_ID,
      leaveTypeId: TYPE_ID,
      startDate: "2026-12-07",
      endDate: "2026-12-07",
      startHalfDay: true,
      endHalfDay: false,
      reason: "Family trip",
    })
  })

  it("keeps a reason on update", () => {
    expect(
      toUpdateLeaveRequestInput({
        leaveTypeId: TYPE_ID,
        employeeId: EMPLOYEE_ID,
        startDate: "2026-12-07",
        endDate: "2026-12-08",
        startHalfDay: "full",
        endHalfDay: "full",
        reason: "Family trip",
      })
    ).toMatchObject({ reason: "Family trip", startHalfDay: false })
  })
})

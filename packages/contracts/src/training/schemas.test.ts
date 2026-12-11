import { describe, expect, it } from "vitest"
import {
  CreateCertificationSchema,
  CreateCourseSchema,
  CreateEnrollmentSchema,
  CreateTrainingSessionSchema,
  RunCertificationRemindersSchema,
  UpdateCertificationSchema,
  UpdateCourseSchema,
  UpdateEnrollmentSchema,
  UpdateTrainingSessionSchema,
} from "./schemas.js"

const COURSE_ID = "00000000-0000-4000-8000-000000000001"
const EMPLOYEE_ID = "00000000-0000-4000-8000-000000000002"
const SESSION_ID = "00000000-0000-4000-8000-000000000003"

describe("training schemas", () => {
  it("accepts a minimal course", () => {
    const parsed = CreateCourseSchema.parse({
      code: "SAFETY-101",
      nameEn: "Workplace safety",
      nameAr: "سلامة مكان العمل",
      durationMinutes: 120,
    })
    expect(parsed.code).toBe("SAFETY-101")
    expect(parsed.mandatory).toBeUndefined()
    expect(parsed.validityMonths).toBeUndefined()
  })

  it("rejects a course with a non-positive duration", () => {
    expect(() =>
      CreateCourseSchema.parse({
        code: "SAFETY-101",
        nameEn: "Workplace safety",
        nameAr: "سلامة مكان العمل",
        durationMinutes: 0,
      })
    ).toThrow()
  })

  it("rejects a course update that sends no field", () => {
    expect(() => UpdateCourseSchema.parse({})).toThrow()
  })

  it("accepts a session with capacity and instants", () => {
    const parsed = CreateTrainingSessionSchema.parse({
      courseId: COURSE_ID,
      startsAt: "2026-12-15T09:00:00+02:00",
      endsAt: "2026-12-15T11:00:00+02:00",
      capacity: 20,
    })
    expect(parsed.capacity).toBe(20)
    expect(parsed.titleEn).toBeUndefined()
  })

  it("rejects a session ending before it starts", () => {
    expect(() =>
      CreateTrainingSessionSchema.parse({
        courseId: COURSE_ID,
        startsAt: "2026-12-15T11:00:00+02:00",
        endsAt: "2026-12-15T09:00:00+02:00",
        capacity: 20,
      })
    ).toThrow()
  })

  it("rejects a session update that sends no field", () => {
    expect(() => UpdateTrainingSessionSchema.parse({})).toThrow()
  })

  it("accepts an enrollment", () => {
    expect(
      CreateEnrollmentSchema.parse({
        sessionId: SESSION_ID,
        employeeId: EMPLOYEE_ID,
      })
    ).toMatchObject({ sessionId: SESSION_ID, employeeId: EMPLOYEE_ID })
  })

  it("rejects a result for a non-attended enrollment", () => {
    expect(() =>
      UpdateEnrollmentSchema.parse({ status: "ABSENT", result: "PASSED" })
    ).toThrow()
  })

  it("accepts a course-linked certification without a name", () => {
    const parsed = CreateCertificationSchema.parse({
      employeeId: EMPLOYEE_ID,
      courseId: COURSE_ID,
      issuedOn: "2026-12-01",
    })
    expect(parsed.expiresOn).toBeUndefined()
  })

  it("rejects a certification with neither course nor name", () => {
    expect(() =>
      CreateCertificationSchema.parse({
        employeeId: EMPLOYEE_ID,
        issuedOn: "2026-12-01",
      })
    ).toThrow()
  })

  it("rejects a certification expiring before it was issued", () => {
    expect(() =>
      CreateCertificationSchema.parse({
        employeeId: EMPLOYEE_ID,
        nameEn: "First aid",
        issuedOn: "2026-12-01",
        expiresOn: "2026-11-01",
      })
    ).toThrow()
  })

  it("rejects a certification update that sends no field", () => {
    expect(() => UpdateCertificationSchema.parse({})).toThrow()
  })

  it("accepts an empty reminder-run body", () => {
    expect(RunCertificationRemindersSchema.parse({})).toEqual({})
  })
})

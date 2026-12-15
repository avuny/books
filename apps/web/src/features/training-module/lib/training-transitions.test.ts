
import { describe, expect, it } from "vitest"

import {
  allowedCourseStatusTargets,
  allowedEnrollmentStatusTargets,
  allowedSessionStatusTargets,
  canCancelEnrollment,
  canCancelSession,
  canDeleteCertification,
  canDeleteCourse,
  canDeleteEnrollment,
  canDeleteSession,
  canEditCertification,
  canEditCourse,
  canEditEnrollment,
  canEditSession,
  canEnrollInSession,
  canRecordEnrollmentResult,
  canRevokeCertification,
} from "./training-transitions.js"

describe("training transitions", () => {
  it("courses edit in both statuses and archive/un-archive via PATCH", () => {
    expect(canEditCourse("ACTIVE")).toBe(true)
    expect(canEditCourse("ARCHIVED")).toBe(true)
    expect(allowedCourseStatusTargets("ACTIVE")).toEqual(["ARCHIVED"])
    expect(allowedCourseStatusTargets("ARCHIVED")).toEqual(["ACTIVE"])
  })

  it("course delete hides while sessions or certifications reference it", () => {
    expect(
      canDeleteCourse({ sessionCount: 0, certificationCount: 0 }),
    ).toBe(true)
    expect(
      canDeleteCourse({ sessionCount: 1, certificationCount: 0 }),
    ).toBe(false)
    expect(
      canDeleteCourse({ sessionCount: 0, certificationCount: 2 }),
    ).toBe(false)
  })

  it("sessions edit/cancel while DRAFT or SCHEDULED, delete only empty DRAFT", () => {
    expect(canEditSession("DRAFT")).toBe(true)
    expect(canEditSession("SCHEDULED")).toBe(true)
    expect(canEditSession("COMPLETED")).toBe(false)
    expect(canEditSession("CANCELLED")).toBe(false)
    expect(canCancelSession("SCHEDULED")).toBe(true)
    expect(canCancelSession("COMPLETED")).toBe(false)
    expect(canDeleteSession({ status: "DRAFT", enrolledCount: 0 })).toBe(
      true,
    )
    expect(canDeleteSession({ status: "DRAFT", enrolledCount: 1 })).toBe(
      false,
    )
    expect(
      canDeleteSession({ status: "SCHEDULED", enrolledCount: 0 }),
    ).toBe(false)
    // CANCELLED is reached through the cancel dialog, never the select.
    expect(allowedSessionStatusTargets("DRAFT")).toEqual(["SCHEDULED"])
    expect(allowedSessionStatusTargets("SCHEDULED")).toEqual(["COMPLETED"])
    expect(allowedSessionStatusTargets("COMPLETED")).toEqual([])
    expect(allowedSessionStatusTargets("CANCELLED")).toEqual([])
  })

  it("enrolling is offered only on a SCHEDULED session", () => {
    expect(canEnrollInSession("SCHEDULED")).toBe(true)
    expect(canEnrollInSession("DRAFT")).toBe(false)
    expect(canEnrollInSession("COMPLETED")).toBe(false)
    expect(canEnrollInSession("CANCELLED")).toBe(false)
  })

  it("enrollments cancel only while ENROLLED; result only while ATTENDED", () => {
    expect(canEditEnrollment("ENROLLED")).toBe(true)
    expect(canEditEnrollment("ATTENDED")).toBe(true)
    expect(canEditEnrollment("CANCELLED")).toBe(false)
    expect(canCancelEnrollment("ENROLLED")).toBe(true)
    expect(canCancelEnrollment("ATTENDED")).toBe(false)
    expect(canRecordEnrollmentResult("ATTENDED")).toBe(true)
    expect(canRecordEnrollmentResult("ENROLLED")).toBe(false)
    expect(canDeleteEnrollment("CANCELLED")).toBe(true)
    // CANCELLED is reached through the cancel dialog, never the select.
    expect(allowedEnrollmentStatusTargets("ENROLLED")).toEqual([
      "ATTENDED",
      "ABSENT",
    ])
    expect(allowedEnrollmentStatusTargets("ATTENDED")).toEqual(["ABSENT"])
    expect(allowedEnrollmentStatusTargets("ABSENT")).toEqual(["ATTENDED"])
    expect(allowedEnrollmentStatusTargets("CANCELLED")).toEqual([])
  })

  it("revoked certifications are read-only; delete stays offered", () => {
    expect(canEditCertification("VALID")).toBe(true)
    expect(canEditCertification("EXPIRED")).toBe(true)
    expect(canEditCertification("REVOKED")).toBe(false)
    expect(canRevokeCertification("EXPIRING")).toBe(true)
    expect(canRevokeCertification("REVOKED")).toBe(false)
    expect(canDeleteCertification("REVOKED")).toBe(true)
    expect(canDeleteCertification("VALID")).toBe(true)
  })
})

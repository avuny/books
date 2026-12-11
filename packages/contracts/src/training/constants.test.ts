import { describe, expect, it } from "vitest"
import {
  CERTIFICATION_REMINDER_STATUSES,
  CERTIFICATION_VALIDITIES,
  COURSE_STATUSES,
  ENROLLMENT_RESULTS,
  ENROLLMENT_SEAT_CONSUMING_STATUSES,
  ENROLLMENT_STATUSES,
  TRAINING_AUDIT_EVENTS,
  TRAINING_REMINDER_DEFAULT_LEAD_DAYS,
  TRAINING_SESSION_STATUSES,
} from "./constants.js"

describe("training constants", () => {
  it("course statuses cover active and archived", () => {
    expect(COURSE_STATUSES).toEqual(["ACTIVE", "ARCHIVED"])
  })

  it("session statuses cover draft to cancelled", () => {
    expect(TRAINING_SESSION_STATUSES).toEqual([
      "DRAFT",
      "SCHEDULED",
      "COMPLETED",
      "CANCELLED",
    ])
  })

  it("enrollment statuses and results cover attendance", () => {
    expect(ENROLLMENT_STATUSES).toEqual([
      "ENROLLED",
      "ATTENDED",
      "ABSENT",
      "CANCELLED",
    ])
    expect(ENROLLMENT_RESULTS).toEqual(["PASSED", "FAILED"])
    expect(ENROLLMENT_SEAT_CONSUMING_STATUSES).toEqual([
      "ENROLLED",
      "ATTENDED",
    ])
  })

  it("certification validity is derived, never stored", () => {
    expect(CERTIFICATION_VALIDITIES).toEqual([
      "REVOKED",
      "EXPIRED",
      "EXPIRING",
      "VALID",
      "NO_EXPIRY",
    ])
    expect(CERTIFICATION_REMINDER_STATUSES).toEqual([
      "PENDING",
      "SENT",
      "CANCELLED",
    ])
  })

  it("reminder lead days are the unset default", () => {
    expect(TRAINING_REMINDER_DEFAULT_LEAD_DAYS).toEqual([30, 7])
  })

  it("audit events are namespaced per resource", () => {
    expect(TRAINING_AUDIT_EVENTS.COURSE_CREATED).toBe("hr_course.created")
    expect(TRAINING_AUDIT_EVENTS.SESSION_CANCELLED).toBe(
      "hr_training_session.cancelled"
    )
    expect(TRAINING_AUDIT_EVENTS.ENROLLMENT_CANCELLED).toBe(
      "hr_enrollment.cancelled"
    )
    expect(TRAINING_AUDIT_EVENTS.CERTIFICATION_REVOKED).toBe(
      "hr_certification.revoked"
    )
    expect(TRAINING_AUDIT_EVENTS.CERTIFICATION_REMINDER_CREATED).toBe(
      "hr_certification.reminder_created"
    )
  })
})

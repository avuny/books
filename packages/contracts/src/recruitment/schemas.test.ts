import { describe, expect, it } from "vitest"
import {
  ApplicantDtoSchema,
  ApplicationDtoSchema,
  CreateApplicantSchema,
  CreateApplicationSchema,
  SubmitInterviewFeedbackSchema,
  CreateInterviewSchema,
  CreateJobOpeningSchema,
  CreateOfferSchema,
  InterviewDtoSchema,
  JobOpeningDtoSchema,
  JobOpeningOffsetListQuerySchema,
  MoveApplicationSchema,
  OfferDtoSchema,
  RecordOfferOutcomeSchema,
  UpdateApplicantSchema,
  UpdateJobOpeningSchema,
  UpdateOfferSchema,
} from "./schemas.js"

const positionId = "11111111-1111-4111-8111-111111111111"
const applicantId = "22222222-2222-4222-8222-222222222222"
const openingId = "33333333-3333-4333-8333-333333333333"
const applicationId = "44444444-4444-4444-8444-444444444444"
const interviewId = "55555555-5555-4555-8555-555555555555"
const orgId = "66666666-6666-4666-8666-666666666666"
const userId = "77777777-7777-4777-8777-777777777777"

describe("recruitment schemas", () => {
  it("create job opening requires a position and nothing else (D-REC-18)", () => {
    const parsed = CreateJobOpeningSchema.parse({ positionId })
    expect(parsed.headcount).toBeUndefined()
    expect(parsed.descriptionEn).toBeUndefined()
    expect(CreateJobOpeningSchema.safeParse({}).success).toBe(false)
    expect(
      CreateJobOpeningSchema.safeParse({ positionId, headcount: 0 }).success
    ).toBe(false)
  })

  it("update job opening has no status field: status changes only through lifecycle endpoints", () => {
    const parsed = UpdateJobOpeningSchema.parse({
      headcount: 3,
      status: "OPEN",
    } as unknown as Record<string, unknown>)
    expect("status" in parsed).toBe(false)
    expect(parsed.headcount).toBe(3)
    expect(UpdateJobOpeningSchema.safeParse({}).success).toBe(false)
    expect(UpdateJobOpeningSchema.parse({ headcount: null }).headcount).toBeNull()
  })

  it("create applicant requires a full name, nothing else (D-REC-19)", () => {
    const parsed = CreateApplicantSchema.parse({ fullName: "Jane Smith" })
    expect(parsed.email).toBeUndefined()
    expect(parsed.phone).toBeUndefined()
    expect(parsed.source).toBeUndefined()
    expect(CreateApplicantSchema.safeParse({}).success).toBe(false)
    expect(
      CreateApplicantSchema.safeParse({
        fullName: "Jane Smith",
        email: "not-an-email",
      }).success
    ).toBe(false)
    expect(
      CreateApplicantSchema.safeParse({
        fullName: "Jane Smith",
        source: "SMOKE_SIGNAL",
      }).success
    ).toBe(false)
  })

  it("create applicant trims and lowercases the email", () => {
    const parsed = CreateApplicantSchema.parse({
      fullName: "Jane Smith",
      email: "  Jane@Example.COM ",
    })
    expect(parsed.email).toBe("jane@example.com")
  })

  it("update applicant accepts a partial patch and rejects an empty one", () => {
    expect(UpdateApplicantSchema.parse({ fullName: "Jan Smith" }).fullName).toBe(
      "Jan Smith"
    )
    expect(UpdateApplicantSchema.safeParse({}).success).toBe(false)
    expect(UpdateApplicantSchema.parse({ email: null }).email).toBeNull()
  })

  it("create application requires consent (D-REC-26)", () => {
    const parsed = CreateApplicationSchema.parse({
      applicantId,
      openingId,
      consentGiven: true,
    })
    expect(parsed.consentGiven).toBe(true)
    expect(
      CreateApplicationSchema.safeParse({
        applicantId,
        openingId,
        consentGiven: false,
      }).success
    ).toBe(true)
    expect(
      CreateApplicationSchema.safeParse({ applicantId, openingId }).success
    ).toBe(false)
  })

  it("move application accepts a stage and an optional reason", () => {
    expect(
      MoveApplicationSchema.parse({ stage: "SCREENING" }).stage
    ).toBe("SCREENING")
    expect(
      MoveApplicationSchema.parse({ stage: "REJECTED", reason: "No fit" })
        .reason
    ).toBe("No fit")
    expect(
      MoveApplicationSchema.safeParse({ stage: "DONE" }).success
    ).toBe(false)
  })

  it("create interview requires a scheduled time and at least one interviewer", () => {
    const parsed = CreateInterviewSchema.parse({
      scheduledAt: "2026-12-15T10:00:00.000Z",
      interviewerIds: [userId],
    })
    expect(parsed.interviewerIds).toEqual([userId])
    expect(
      CreateInterviewSchema.safeParse({
        scheduledAt: "2026-12-15T10:00:00.000Z",
        interviewerIds: [],
      }).success
    ).toBe(false)
    expect(
      CreateInterviewSchema.safeParse({
        scheduledAt: "not-a-date",
        interviewerIds: [userId],
      }).success
    ).toBe(false)
  })

  it("create feedback accepts a score 1-5 and notes (D-REC-22)", () => {
    expect(
      SubmitInterviewFeedbackSchema.parse({ score: 4, notes: "Strong" }).score
    ).toBe(4)
    expect(SubmitInterviewFeedbackSchema.parse({}).score).toBeUndefined()
    expect(
      SubmitInterviewFeedbackSchema.safeParse({ score: 6 }).success
    ).toBe(false)
    expect(
      SubmitInterviewFeedbackSchema.safeParse({ score: 0 }).success
    ).toBe(false)
  })

  it("create offer accepts terms and rejects a bad currency code", () => {
    const parsed = CreateOfferSchema.parse({
      salaryAmount: 500000,
      salaryCurrency: "EGP",
      startDate: "2027-01-01",
    })
    expect(parsed.salaryAmount).toBe(500000)
    expect(parsed.salaryCurrency).toBe("EGP")
    expect(
      CreateOfferSchema.safeParse({ salaryCurrency: "egp" }).success
    ).toBe(false)
    expect(
      CreateOfferSchema.safeParse({ salaryAmount: -1 }).success
    ).toBe(false)
    expect(
      CreateOfferSchema.safeParse({ startDate: "01/01/2027" }).success
    ).toBe(false)
    expect(
      CreateOfferSchema.safeParse({ startDate: "2027-02-30" }).success
    ).toBe(false)
  })

  it("update offer accepts a partial patch and rejects an empty one", () => {
    expect(
      UpdateOfferSchema.parse({ termsNote: "Updated" }).termsNote
    ).toBe("Updated")
    expect(UpdateOfferSchema.safeParse({}).success).toBe(false)
  })

  it("record outcome accepts ACCEPTED, DECLINED and EXPIRED (D-REC-24)", () => {
    expect(
      RecordOfferOutcomeSchema.parse({ outcome: "ACCEPTED" }).outcome
    ).toBe("ACCEPTED")
    expect(
      RecordOfferOutcomeSchema.parse({ outcome: "EXPIRED" }).outcome
    ).toBe("EXPIRED")
    expect(
      RecordOfferOutcomeSchema.safeParse({ outcome: "SENT" }).success
    ).toBe(false)
  })

  it("list query defaults to page 1 / 20 and accepts status filters", () => {
    const parsed = JobOpeningOffsetListQuerySchema.parse({})
    expect(parsed.page).toBe(1)
    expect(parsed.pageSize).toBe(20)
    expect(
      JobOpeningOffsetListQuerySchema.parse({ status: "OPEN" }).status
    ).toBe("OPEN")
    expect(
      JobOpeningOffsetListQuerySchema.safeParse({ status: "DONE" }).success
    ).toBe(false)
    expect(
      JobOpeningOffsetListQuerySchema.safeParse({ pageSize: 101 }).success
    ).toBe(false)
  })

  it("opening DTO round-trips and carries derived counts (D-REC-16)", () => {
    const dto = {
      id: openingId,
      orgId,
      positionId,
      status: "OPEN",
      headcount: 2,
      descriptionEn: "Backend engineer",
      descriptionAr: null,
      hiredCount: 1,
      remainingCount: 1,
      createdBy: userId,
      createdAt: "2026-12-09T10:00:00.000Z",
      updatedAt: "2026-12-09T10:00:00.000Z",
      deletedAt: null,
    }
    expect(JobOpeningDtoSchema.parse(dto)).toEqual(dto)
    expect(
      JobOpeningDtoSchema.safeParse({ ...dto, status: "ARCHIVED" }).success
    ).toBe(false)
  })

  it("applicant DTO round-trips a withdrawn applicant with nulled personal fields", () => {
    const dto = {
      id: applicantId,
      orgId,
      fullName: null,
      email: null,
      phone: null,
      source: "REFERRAL",
      consentGiven: true,
      consentGivenAt: "2026-12-09T10:00:00.000Z",
      status: "WITHDRAWN",
      createdBy: userId,
      createdAt: "2026-12-09T09:00:00.000Z",
      updatedAt: "2026-12-09T10:00:00.000Z",
      deletedAt: null,
    }
    expect(ApplicantDtoSchema.parse(dto)).toEqual(dto)
  })

  it("application DTO round-trips a hired application with employee id", () => {
    const dto = {
      id: applicationId,
      orgId,
      applicantId,
      openingId,
      stage: "HIRED",
      rejectionReason: null,
      employeeId: "88888888-8888-4888-8888-888888888888",
      createdBy: userId,
      createdAt: "2026-12-09T09:00:00.000Z",
      updatedAt: "2026-12-09T10:00:00.000Z",
      deletedAt: null,
    }
    expect(ApplicationDtoSchema.parse(dto)).toEqual(dto)
    expect(
      ApplicationDtoSchema.safeParse({ ...dto, stage: "DONE" }).success
    ).toBe(false)
  })

  it("offer DTO round-trips and rejects a bad status", () => {
    const dto = {
      id: "99999999-9999-4999-8999-999999999999",
      orgId,
      applicationId,
      status: "SENT",
      salaryAmount: 500000,
      salaryCurrency: "EGP",
      startDate: "2027-01-01",
      termsNote: "Annual leave 21 days",
      expiresAt: "2026-12-20T00:00:00.000Z",
      createdBy: userId,
      decidedBy: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      decidedAt: "2026-12-09T10:00:00.000Z",
      createdAt: "2026-12-09T09:00:00.000Z",
      updatedAt: "2026-12-09T10:00:00.000Z",
      deletedAt: null,
    }
    expect(OfferDtoSchema.parse(dto)).toEqual(dto)
    expect(
      OfferDtoSchema.safeParse({ ...dto, status: "PENDING" }).success
    ).toBe(false)
    expect(
      OfferDtoSchema.parse({ ...dto, salaryAmount: null }).salaryAmount
    ).toBeNull()
  })

  it("interview DTO round-trips with interviewer ids", () => {
    const dto = {
      id: interviewId,
      orgId,
      applicationId,
      scheduledAt: "2026-12-15T10:00:00.000Z",
      interviewerIds: [userId],
      createdBy: userId,
      createdAt: "2026-12-09T09:00:00.000Z",
      updatedAt: "2026-12-09T09:00:00.000Z",
      deletedAt: null,
    }
    expect(InterviewDtoSchema.parse(dto)).toEqual(dto)
  })
})

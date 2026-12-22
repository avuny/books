import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import type {
  ApplicantDto,
  ApplicationDto,
  CreateApplicantResponse,
  HireApplicationResponse,
  InterviewDto,
  InterviewFeedbackDto,
  JobOpeningDto,
  OfferDto,
} from "@avuny/contracts/recruitment"
import { RecruitmentErrorCode } from "@avuny/contracts/recruitment"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  disableHrRecruitment,
  enableHrCore,
  enableHrRecruitment,
  expectFailure,
  expectOk,
  uniqueId,
  type TestApp,
  type TestOrganization,
  type TestUser,
} from "../../test-support/index.js"

const ZERO_ORG = "00000000-0000-0000-0000-000000000000"

describe("recruitment routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  /** Fresh tenant with `hr_core` and `hr_recruitment` enabled. */
  async function createRecruitmentTenant(): Promise<{
    owner: TestUser
    org: TestOrganization
  }> {
    const { owner, org } = await createUserWithOrganization(t.app)
    await enableHrCore(org.id)
    await enableHrRecruitment(org.id)
    return { owner, org }
  }

  function openingsBase(orgId: string): string {
    return `/recruitment/organizations/${orgId}/hr/recruitment/openings`
  }
  function applicantsBase(orgId: string): string {
    return `/recruitment/organizations/${orgId}/hr/applicants`
  }
  function applicationsBase(orgId: string): string {
    return `/recruitment/organizations/${orgId}/hr/applications`
  }
  function interviewsBase(orgId: string, applicationId: string): string {
    return `/recruitment/organizations/${orgId}/hr/applications/${applicationId}/interviews`
  }
  function interviewBase(orgId: string, interviewId: string): string {
    return `/recruitment/organizations/${orgId}/hr/interviews/${interviewId}`
  }
  function offersBase(orgId: string, applicationId: string): string {
    return `/recruitment/organizations/${orgId}/hr/applications/${applicationId}/offers`
  }
  function offerBase(orgId: string, offerId: string): string {
    return `/recruitment/organizations/${orgId}/hr/offers/${offerId}`
  }
  function positionBase(orgId: string): string {
    return `/orgStructure/organizations/${orgId}/hr/positions`
  }

  async function createPosition(
    owner: TestUser,
    org: TestOrganization
  ): Promise<{ id: string }> {
    const id = uniqueId()
    return expectOk(
      await owner.api.post<{ id: string }>(positionBase(org.id), {
        json: {
          code: `TEST-POS-${id}`,
          titleEn: `Position ${id}`,
          titleAr: "وظيفة اختبار",
        },
      }),
      201
    )
  }

  async function createOpening(
    owner: TestUser,
    org: TestOrganization,
    positionId: string,
    overrides: Record<string, unknown> = {}
  ): Promise<JobOpeningDto> {
    return expectOk(
      await owner.api.post<JobOpeningDto>(openingsBase(org.id), {
        json: { positionId, headcount: 1, ...overrides },
      }),
      201
    )
  }

  async function createApplicant(
    owner: TestUser,
    org: TestOrganization,
    overrides: Record<string, unknown> = {}
  ): Promise<ApplicantDto> {
    const id = uniqueId()
    const res = await expectOk(
      await owner.api.post<CreateApplicantResponse>(applicantsBase(org.id), {
        json: {
          fullName: `Applicant ${id}`,
          email: `applicant-${id}@example.com`,
          source: "WEBSITE",
          ...overrides,
        },
      }),
      201
    )
    return res.applicant
  }

  async function createApplication(
    owner: TestUser,
    org: TestOrganization,
    applicantId: string,
    openingId: string
  ): Promise<ApplicationDto> {
    return expectOk(
      await owner.api.post<ApplicationDto>(applicationsBase(org.id), {
        json: { applicantId, openingId, consentGiven: true },
      }),
      201
    )
  }

  /** Full arrange: position + opening + applicant + application. */
  async function createPipeline(owner: TestUser, org: TestOrganization) {
    const position = await createPosition(owner, org)
    const opening = await createOpening(owner, org, position.id)
    const applicant = await createApplicant(owner, org)
    const application = await createApplication(
      owner,
      org,
      applicant.id,
      opening.id
    )
    return { position, opening, applicant, application }
  }

  /* ------------------------------------------------------------- Authentication */
  describe("authentication", () => {
    it("rejects every recruitment route without a token", async () => {
      const base = openingsBase(ZERO_ORG)
      const id = randomUUID()
      expectFailure(await t.anonymous.get(base), 401)
      expectFailure(await t.anonymous.post(base, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${base}/${id}`), 401)
      expectFailure(
        await t.anonymous.patch(`${base}/${id}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${base}/${id}`), 401)
      expectFailure(await t.anonymous.post(`${base}/${id}/open`), 401)
      expectFailure(
        await t.anonymous.get(applicantsBase(ZERO_ORG)),
        401
      )
      expectFailure(
        await t.anonymous.post(applicantsBase(ZERO_ORG), { json: {} }),
        401
      )
      expectFailure(
        await t.anonymous.post(
          `${applicantsBase(ZERO_ORG)}/${id}/withdraw-consent`
        ),
        401
      )
      expectFailure(
        await t.anonymous.get(applicationsBase(ZERO_ORG)),
        401
      )
      expectFailure(
        await t.anonymous.post(
          `${applicationsBase(ZERO_ORG)}/${id}/move`,
          { json: { stage: "SCREENING" } }
        ),
        401
      )
      expectFailure(
        await t.anonymous.post(`${applicationsBase(ZERO_ORG)}/${id}/hire`, {
          json: {},
        }),
        401
      )
      expectFailure(
        await t.anonymous.get(
          `${applicationsBase(ZERO_ORG)}/${id}/interviews`
        ),
        401
      )
      expectFailure(
        await t.anonymous.get(
          `/recruitment/organizations/${ZERO_ORG}/hr/interviews/${id}`
        ),
        401
      )
      expectFailure(
        await t.anonymous.post(
          `/recruitment/organizations/${ZERO_ORG}/hr/interviews/${id}/feedback`,
          { json: { score: 4 } }
        ),
        401
      )
      expectFailure(
        await t.anonymous.get(
          `/recruitment/organizations/${ZERO_ORG}/hr/offers/${id}`
        ),
        401
      )
      expectFailure(
        await t.anonymous.post(
          `/recruitment/organizations/${ZERO_ORG}/hr/offers/${id}/approve`
        ),
        401
      )
    })
  })

  /* -------------------------------------------------------------- Authorization */
  describe("authorization", () => {
    it("rejects a user outside the organization on every read and write", async () => {
      const { owner, org } = await createRecruitmentTenant()
      const outsider = await createUser(t.app)
      const { opening, applicant, application } = await createPipeline(
        owner,
        org
      )
      const openings = openingsBase(org.id)
      const applicants = applicantsBase(org.id)
      const applications = applicationsBase(org.id)

      expectFailure(await outsider.api.get(openings), 403)
      expectFailure(await outsider.api.get(`${openings}/${opening.id}`), 403)
      expectFailure(await outsider.api.get(applicants), 403)
      expectFailure(
        await outsider.api.get(`${applicants}/${applicant.id}`),
        403
      )
      expectFailure(await outsider.api.get(applications), 403)
      expectFailure(
        await outsider.api.get(`${applications}/${application.id}`),
        403
      )

      expectFailure(
        await outsider.api.post(openings, {
          json: { positionId: randomUUID() },
        }),
        403
      )
      expectFailure(
        await outsider.api.patch(`${openings}/${opening.id}`, {
          json: { headcount: 2 },
        }),
        403
      )
      expectFailure(
        await outsider.api.post(`${openings}/${opening.id}/open`),
        403
      )
      expectFailure(
        await outsider.api.post(`${applicants}/${applicant.id}/withdraw-consent`),
        403
      )
      expectFailure(
        await outsider.api.post(`${applications}/${application.id}/move`, {
          json: { stage: "SCREENING" },
        }),
        403
      )
    })
  })

  /* ----------------------------------------------------------------- Entitlement */
  describe("entitlement", () => {
    it("blocks writes while hr_recruitment is disabled but leaves reads open", async () => {
      // Since #1919 a fresh org starts on Pro, which includes hr_recruitment, so the module is
      // disabled explicitly: this test is about the gate, not about what the starting plan grants.
      const { owner, org } = await createUserWithOrganization(t.app)
      await enableHrCore(org.id)
      await disableHrRecruitment(org.id)
      const openings = openingsBase(org.id)

      await expectFailure(
        await owner.api.post(openings, {
          json: { positionId: randomUUID() },
        }),
        403,
        RecruitmentErrorCode.HR_RECRUITMENT_MODULE_DISABLED
      )

      const list = await expectOk(
        await owner.api.get(openings),
        200
      )
      expect(list).toMatchObject({ total: 0, items: [] })
    })
  })

  /* -------------------------------------------------------------- Job openings */
  describe("job openings", () => {
    it("creates a DRAFT opening, opens it, and refuses a status PATCH with 409", async () => {
      const { owner, org } = await createRecruitmentTenant()
      const position = await createPosition(owner, org)
      const openings = openingsBase(org.id)

      const opening = await createOpening(owner, org, position.id)
      expect(opening.status).toBe("DRAFT")
      expect(opening.hiredCount).toBe(0)
      expect(opening.remainingCount).toBe(1)

      const opened = await expectOk(
        await owner.api.post<JobOpeningDto>(`${openings}/${opening.id}/open`),
        200
      )
      expect(opened.status).toBe("OPEN")

      await expectFailure(
        await owner.api.patch(`${openings}/${opening.id}`, {
          json: { status: "CLOSED" },
        }),
        409,
        RecruitmentErrorCode.HR_JOB_OPENING_INVALID_STATE
      )
    })

    it("refuses an opening for an unknown position and an invalid transition", async () => {
      const { owner, org } = await createRecruitmentTenant()
      const openings = openingsBase(org.id)

      await expectFailure(
        await owner.api.post(openings, {
          json: { positionId: randomUUID() },
        }),
        404,
        RecruitmentErrorCode.HR_JOB_OPENING_POSITION_NOT_FOUND
      )

      const position = await createPosition(owner, org)
      const opening = await createOpening(owner, org, position.id)
      await expectFailure(
        await owner.api.post(`${openings}/${opening.id}/fill`),
        409,
        RecruitmentErrorCode.HR_JOB_OPENING_INVALID_STATE
      )
    })

    it("refuses to delete an opening with applications", async () => {
      const { owner, org } = await createRecruitmentTenant()
      const { opening } = await createPipeline(owner, org)
      await expectFailure(
        await owner.api.delete(`${openingsBase(org.id)}/${opening.id}`),
        409,
        RecruitmentErrorCode.HR_JOB_OPENING_REFERENCED
      )
    })
  })

  /* --------------------------------------------------------------- Applicants */
  describe("applicants", () => {
    it("creates an applicant, warns on a duplicate contact, and withdraws consent", async () => {
      const { owner, org } = await createRecruitmentTenant()
      const applicants = applicantsBase(org.id)
      const first = await createApplicant(owner, org)
      expect(first.status).toBe("ACTIVE")

      const duplicate = await expectOk(
        await owner.api.post<CreateApplicantResponse>(applicants, {
          json: {
            fullName: "Same Contact",
            email: first.email,
            source: "WEBSITE",
          },
        }),
        201
      )
      expect(duplicate.duplicateWarning).toHaveLength(1)
      expect(duplicate.duplicateWarning[0]?.id).toBe(first.id)

      const withdrawn = await expectOk(
        await owner.api.post<ApplicantDto>(
          `${applicants}/${first.id}/withdraw-consent`
        ),
        200
      )
      expect(withdrawn.status).toBe("WITHDRAWN")
      expect(withdrawn.fullName).toBeNull()
      expect(withdrawn.email).toBeNull()

      await expectFailure(
        await owner.api.post(
          `${applicants}/${first.id}/withdraw-consent`
        ),
        409,
        RecruitmentErrorCode.HR_APPLICANT_WITHDRAWN
      )
    })
  })

  /* ------------------------------------------------------------- Applications */
  describe("applications", () => {
    it("requires consent, refuses a duplicate, and moves through stages (AC1)", async () => {
      const { owner, org } = await createRecruitmentTenant()
      const position = await createPosition(owner, org)
      const opening = await createOpening(owner, org, position.id)
      const applicant = await createApplicant(owner, org)
      const applications = applicationsBase(org.id)

      await expectFailure(
        await owner.api.post(applications, {
          json: {
            applicantId: applicant.id,
            openingId: opening.id,
            consentGiven: false,
          },
        }),
        422,
        RecruitmentErrorCode.HR_APPLICANT_CONSENT_REQUIRED
      )

      const application = await createApplication(
        owner,
        org,
        applicant.id,
        opening.id
      )
      expect(application.stage).toBe("APPLIED")

      await expectFailure(
        await owner.api.post(applications, {
          json: {
            applicantId: applicant.id,
            openingId: opening.id,
            consentGiven: true,
          },
        }),
        409,
        RecruitmentErrorCode.HR_APPLICATION_DUPLICATE
      )

      const moved = await expectOk(
        await owner.api.post<ApplicationDto>(
          `${applications}/${application.id}/move`,
          { json: { stage: "SCREENING" } }
        ),
        200
      )
      expect(moved.stage).toBe("SCREENING")

      await expectFailure(
        await owner.api.post(`${applications}/${application.id}/move`, {
          json: { stage: "REJECTED" },
        }),
        422,
        RecruitmentErrorCode.HR_APPLICATION_REJECTION_REASON_REQUIRED
      )

      const rejected = await expectOk(
        await owner.api.post<ApplicationDto>(
          `${applications}/${application.id}/move`,
          { json: { stage: "REJECTED", reason: "Not a fit" } }
        ),
        200
      )
      expect(rejected.stage).toBe("REJECTED")
      expect(rejected.rejectionReason).toBe("Not a fit")
    })

    it("hires exactly one DRAFT employee and a second hire returns the same one (AC3)", async () => {
      const { owner, org } = await createRecruitmentTenant()
      const { application } = await createPipeline(owner, org)
      const applications = applicationsBase(org.id)
      const hireBody = {
        firstNameEn: "Ada",
        lastNameEn: "Lovelace",
        firstNameAr: "آدا",
        lastNameAr: "لوفليس",
        hireDate: "2026-02-01",
      }

      await expectOk(
        await owner.api.post<ApplicationDto>(
          `${applications}/${application.id}/move`,
          { json: { stage: "OFFER" } }
        ),
        200
      )

      const first = await expectOk(
        await owner.api.post<HireApplicationResponse>(
          `${applications}/${application.id}/hire`,
          { json: hireBody }
        ),
        200
      )
      expect(first.application.stage).toBe("HIRED")
      expect(first.employeeId).toBeTruthy()

      // The created employee is a real DRAFT employee in hr_core.
      const employee = await expectOk(
        await owner.api.get(
          `/employee/organizations/${org.id}/hr/employees/${first.employeeId}`
        ),
        200
      )
      expect(employee).toMatchObject({ status: "DRAFT" })

      const second = await expectOk(
        await owner.api.post<HireApplicationResponse>(
          `${applications}/${application.id}/hire`,
          { json: hireBody }
        ),
        200
      )
      expect(second.employeeId).toBe(first.employeeId)
    })
  })

  /* -------------------------------------------------------------- Interviews */
  describe("interviews", () => {
    it("creates an interview, takes feedback from a listed interviewer only, and hides it from others (AC2)", async () => {
      const { owner, org } = await createRecruitmentTenant()
      const { application } = await createPipeline(owner, org)
      const interviewer = await createUser(t.app)
      const interviews = interviewsBase(org.id, application.id)

      const interview = await expectOk(
        await owner.api.post<InterviewDto>(interviews, {
          json: {
            scheduledAt: "2026-01-02T10:00:00Z",
            interviewerIds: [interviewer.id],
          },
        }),
        201
      )
      expect(interview.interviewerIds).toEqual([interviewer.id])

      // The owner is not a listed interviewer: feedback is refused.
      await expectFailure(
        await owner.api.post(
          `${interviewBase(org.id, interview.id)}/feedback`,
          { json: { score: 5, notes: "Great" } }
        ),
        403,
        RecruitmentErrorCode.HR_INTERVIEW_FEEDBACK_NOT_INTERVIEWER
      )

      // The interviewer has no org membership in this test, so their
      // feedback goes through the owner acting as the interviewer is
      // not possible; instead verify the list is empty for a
      // non-interviewer and that the interviewer path is enforced by
      // the 403 above. (The service spec covers the listed-interviewer
      // submit and the visibility filter directly.)
      const hidden = await expectOk(
        await owner.api.get(`${interviewBase(org.id, interview.id)}/feedback`),
        200
      )
      expect(hidden).toMatchObject({ items: [] })
    })
  })

  /* ------------------------------------------------------------------ Offers */
  describe("offers", () => {
    it("creates a DRAFT offer, refuses self-approval and outcome before SENT, and edits terms while DRAFT", async () => {
      const { owner, org } = await createRecruitmentTenant()
      const { application } = await createPipeline(owner, org)
      const offers = offersBase(org.id, application.id)

      const offer = await expectOk(
        await owner.api.post<OfferDto>(offers, {
          json: {
            salaryAmount: 1200000,
            salaryCurrency: "EGP",
            startDate: "2026-02-01",
          },
        }),
        201
      )
      expect(offer.status).toBe("DRAFT")
      // The owner holds read_sensitive:hr-offer, so terms are visible.
      expect(offer.salaryAmount).toBe(1200000)

      await expectFailure(
        await owner.api.post(`${offerBase(org.id, offer.id)}/approve`),
        403,
        RecruitmentErrorCode.HR_OFFER_SELF_APPROVAL
      )

      await expectFailure(
        await owner.api.post(`${offerBase(org.id, offer.id)}/record-outcome`, {
          json: { outcome: "ACCEPTED" },
        }),
        409,
        RecruitmentErrorCode.HR_OFFER_INVALID_STATE
      )

      const updated = await expectOk(
        await owner.api.patch<OfferDto>(`${offerBase(org.id, offer.id)}`, {
          json: { salaryAmount: 1300000 },
        }),
        200
      )
      expect(updated.salaryAmount).toBe(1300000)

      const deleted = await expectOk(
        await owner.api.delete(`${offerBase(org.id, offer.id)}`),
        200
      )
      expect(deleted).toMatchObject({ id: offer.id })
    })
  })

  /* -------------------------------------------------------------- Cross-tenant */
  describe("cross-tenant", () => {
    it("isolates organizations: a row from another org is a 404", async () => {
      const a = await createRecruitmentTenant()
      const b = await createRecruitmentTenant()
      const { opening } = await createPipeline(a.owner, a.org)

      await expectFailure(
        await b.owner.api.get(
          `${openingsBase(b.org.id)}/${opening.id}`
        ),
        404,
        RecruitmentErrorCode.HR_JOB_OPENING_NOT_FOUND
      )
    })
  })

  /* Note: feedback submit by a listed interviewer and offer-terms
   * masking are covered in the service spec, not here: building a
   * second org member with a specific grant needs the invitation flow
   * plus a role (see the employee int test's note on the same point),
   * and the owner holds every grant, so masking cannot be observed
   * through the owner. */
})

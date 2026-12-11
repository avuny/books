import { describe, expect, it } from "vitest"
import { RoleErrorCode } from "@avuny/contracts"
import { RecruitmentErrorCode } from "@avuny/contracts/recruitment"
import { createJobOpeningService } from "../opening.service.js"
import { createApplicantService } from "../applicant.service.js"
import { createApplicationService } from "../application.service.js"
import { createInterviewService } from "../interview.service.js"
import { createOfferService } from "../offer.service.js"
import { canDisableRecruitment } from "../recruitment.can-disable.js"
import {
  createFakeRecruitmentDeps,
  makeApplicantRow,
  makeApplicationRow,
  makeInterviewRow,
  makeJobOpeningRow,
  makeOfferRow,
  type FakeRecruitmentDeps,
} from "../testing.js"

const ACTOR = "user-1"
const OTHER = "user-2"
const ORG = "org-1"

function setup(
  initial: Parameters<typeof createFakeRecruitmentDeps>[0] = {}
): FakeRecruitmentDeps & {
  openings: ReturnType<typeof createJobOpeningService>
  applicants: ReturnType<typeof createApplicantService>
  applications: ReturnType<typeof createApplicationService>
  interviews: ReturnType<typeof createInterviewService>
  offers: ReturnType<typeof createOfferService>
} {
  const fakes = createFakeRecruitmentDeps(initial)
  fakes.permissions.setAllow(true)
  return {
    ...fakes,
    openings: createJobOpeningService(fakes.deps),
    applicants: createApplicantService(fakes.deps),
    applications: createApplicationService(fakes.deps),
    interviews: createInterviewService(fakes.deps),
    offers: createOfferService(fakes.deps),
  }
}

const pageQuery = { page: 1, pageSize: 20, search: undefined }

describe("recruitment service", () => {
  /* ---------------------------------------------------------- authorization */

  it("denies every write without permission", async () => {
    const t = setup({
      jobOpenings: [makeJobOpeningRow()],
      applicants: [makeApplicantRow()],
      applications: [makeApplicationRow()],
      interviews: [makeInterviewRow()],
      offers: [makeOfferRow()],
    })
    t.permissions.setAllow(false)

    const results = await Promise.all([
      t.openings.create(ACTOR, ORG, { positionId: "position-1" }),
      t.openings.update(ACTOR, ORG, "opening-1", { headcount: 2 }),
      t.openings.open(ACTOR, ORG, "opening-1"),
      t.openings.remove(ACTOR, ORG, "opening-1"),
      t.applicants.create(ACTOR, ORG, {
        fullName: "Grace Hopper",
      }),
      t.applicants.withdrawConsent(ACTOR, ORG, "applicant-1"),
      t.applicants.remove(ACTOR, ORG, "applicant-1"),
      t.applications.create(ACTOR, ORG, {
        applicantId: "applicant-1",
        openingId: "opening-1",
        consentGiven: true,
      }),
      t.applications.move(ACTOR, ORG, "application-1", {
        stage: "SCREENING",
      }),
      t.applications.hire(ACTOR, ORG, "application-1", {
        firstNameEn: "Ada",
        lastNameEn: "Lovelace",
        firstNameAr: "آدا",
        lastNameAr: "لوفليس",
        hireDate: "2026-02-01",
      }),
      t.applications.remove(ACTOR, ORG, "application-1"),
      t.interviews.create(ACTOR, ORG, "application-1", {
        scheduledAt: "2026-01-02T10:00:00Z",
        interviewerIds: [OTHER],
      }),
      t.interviews.remove(ACTOR, ORG, "interview-1"),
      t.interviews.submitFeedback(ACTOR, ORG, "interview-1", { score: 4 }),
      t.offers.create(ACTOR, ORG, "application-1", {}),
      t.offers.approve(ACTOR, ORG, "offer-1"),
      t.offers.remove(ACTOR, ORG, "offer-1"),
    ])

    for (const result of results) {
      expect(result).toMatchObject({
        success: false,
        error: RoleErrorCode.ROLE_PERMISSION_DENIED,
      })
    }
    // Denied calls touch neither the repository nor the audit log.
    expect(t.activityLog.entries).toEqual([])
  })

  it("checks the permission before the module gate", async () => {
    const t = setup()
    t.permissions.setAllow(false)
    t.modules.setState("hr_recruitment", "disabled")

    const result = await t.openings.create(ACTOR, ORG, {
      positionId: "position-1",
    })

    expect(result).toMatchObject({
      success: false,
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
    })
  })

  it("checks the right permission key with the org as resource", async () => {
    const t = setup()
    await t.openings.create(ACTOR, ORG, { positionId: "position-1" })
    expect(t.permissions.checks[0]).toEqual({
      key: "create:hr-job-opening",
      orgId: ORG,
      resourceId: ORG,
    })
  })

  /* ---------------------------------------------------------- module gate */

  it("refuses writes when hr_recruitment is disabled, reads stay open", async () => {
    const t = setup({ jobOpenings: [makeJobOpeningRow()] })
    t.modules.setState("hr_recruitment", "disabled")

    const write = await t.openings.create(ACTOR, ORG, {
      positionId: "position-1",
    })
    expect(write).toMatchObject({
      success: false,
      error: RecruitmentErrorCode.HR_RECRUITMENT_MODULE_DISABLED,
    })

    const read = await t.openings.get(ACTOR, ORG, "opening-1")
    expect(read.success).toBe(true)
  })

  /* ---------------------------------------------------------- job openings */

  it("creates an opening as DRAFT and refuses an unknown position", async () => {
    const t = setup()
    const created = await t.openings.create(ACTOR, ORG, {
      positionId: "position-1",
      headcount: 2,
    })
    expect(created.success).toBe(true)
    if (created.success) {
      expect(created.data.status).toBe("DRAFT")
      expect(created.data.hiredCount).toBe(0)
      expect(created.data.remainingCount).toBe(2)
    }

    const unknown = await t.openings.create(ACTOR, ORG, {
      positionId: "position-missing",
    })
    expect(unknown).toMatchObject({
      success: false,
      error: RecruitmentErrorCode.HR_JOB_OPENING_POSITION_NOT_FOUND,
    })
  })

  it("moves an opening through its lifecycle and refuses invalid moves", async () => {
    const t = setup({ jobOpenings: [makeJobOpeningRow()] })

    const opened = await t.openings.open(ACTOR, ORG, "opening-1")
    expect(opened.success).toBe(true)
    if (opened.success) expect(opened.data.status).toBe("OPEN")

    const held = await t.openings.hold(ACTOR, ORG, "opening-1")
    expect(held.success).toBe(true)
    if (held.success) expect(held.data.status).toBe("ON_HOLD")

    const reopened = await t.openings.open(ACTOR, ORG, "opening-1")
    expect(reopened.success).toBe(true)

    const filled = await t.openings.fill(ACTOR, ORG, "opening-1")
    expect(filled.success).toBe(true)

    const closed = await t.openings.close(ACTOR, ORG, "opening-1")
    expect(closed).toMatchObject({
      success: false,
      error: RecruitmentErrorCode.HR_JOB_OPENING_INVALID_STATE,
    })
  })

  it("refuses to delete an opening with applications", async () => {
    const t = setup({
      jobOpenings: [makeJobOpeningRow()],
      applications: [makeApplicationRow()],
    })
    const result = await t.openings.remove(ACTOR, ORG, "opening-1")
    expect(result).toMatchObject({
      success: false,
      error: RecruitmentErrorCode.HR_JOB_OPENING_REFERENCED,
    })
  })

  it("derives hiredCount and remainingCount on the opening DTO", async () => {
    const t = setup({
      jobOpenings: [makeJobOpeningRow({ headcount: 2 })],
      applications: [
        makeApplicationRow({ id: "application-1", stage: "HIRED" }),
        makeApplicationRow({ id: "application-2", stage: "OFFER" }),
      ],
    })
    const result = await t.openings.get(ACTOR, ORG, "opening-1")
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.hiredCount).toBe(1)
      expect(result.data.remainingCount).toBe(1)
    }
  })

  /* ------------------------------------------------------------ applicants */

  it("creates an applicant even when a duplicate exists (warning, not refusal)", async () => {
    const t = setup({ applicants: [makeApplicantRow()] })
    const result = await t.applicants.create(ACTOR, ORG, {
      fullName: "Ada Lovelace",
      email: "ada@example.com",
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.applicant.status).toBe("ACTIVE")
      expect(result.data.applicant.id).not.toBe("applicant-1")
      expect(result.data.duplicateWarning).toHaveLength(1)
      expect(result.data.duplicateWarning[0]?.id).toBe("applicant-1")
    }
  })

  it("withdraws consent, nulls personal fields, and refuses a second withdrawal", async () => {
    const t = setup({ applicants: [makeApplicantRow()] })

    const withdrawn = await t.applicants.withdrawConsent(
      ACTOR,
      ORG,
      "applicant-1"
    )
    expect(withdrawn.success).toBe(true)
    if (withdrawn.success) {
      expect(withdrawn.data.status).toBe("WITHDRAWN")
      expect(withdrawn.data.fullName).toBeNull()
      expect(withdrawn.data.email).toBeNull()
      expect(withdrawn.data.phone).toBeNull()
    }

    const again = await t.applicants.withdrawConsent(ACTOR, ORG, "applicant-1")
    expect(again).toMatchObject({
      success: false,
      error:
        RecruitmentErrorCode.HR_APPLICANT_WITHDRAWN,
    })
  })

  it("refuses to delete an applicant with applications", async () => {
    const t = setup({
      applicants: [makeApplicantRow()],
      applications: [makeApplicationRow()],
    })
    const result = await t.applicants.remove(ACTOR, ORG, "applicant-1")
    expect(result).toMatchObject({
      success: false,
      error: RecruitmentErrorCode.HR_APPLICANT_REFERENCED,
    })
  })

  /* ---------------------------------------------------------- applications */

  it("requires consent to create an application", async () => {
    const t = setup({
      applicants: [makeApplicantRow({ consentGiven: false })],
      jobOpenings: [makeJobOpeningRow()],
    })
    const result = await t.applications.create(ACTOR, ORG, {
      applicantId: "applicant-1",
      openingId: "opening-1",
      consentGiven: false,
    })
    expect(result).toMatchObject({
      success: false,
      error: RecruitmentErrorCode.HR_APPLICANT_CONSENT_REQUIRED,
    })
  })

  it("refuses a second active application for the same applicant and opening", async () => {
    const t = setup({
      applicants: [makeApplicantRow()],
      jobOpenings: [makeJobOpeningRow()],
      applications: [makeApplicationRow()],
    })
    const result = await t.applications.create(ACTOR, ORG, {
      applicantId: "applicant-1",
      openingId: "opening-1",
      consentGiven: true,
    })
    expect(result).toMatchObject({
      success: false,
      error: RecruitmentErrorCode.HR_APPLICATION_DUPLICATE,
    })
  })

  it("moves through stages, requires a reason for rejection, and REJECTED is terminal", async () => {
    const t = setup({ applications: [makeApplicationRow()] })

    const moved = await t.applications.move(ACTOR, ORG, "application-1", {
      stage: "SCREENING",
    })
    expect(moved.success).toBe(true)
    if (moved.success) expect(moved.data.stage).toBe("SCREENING")

    const skip = await t.applications.move(ACTOR, ORG, "application-1", {
      stage: "HIRED",
    })
    expect(skip).toMatchObject({
      success: false,
      error: RecruitmentErrorCode.HR_APPLICATION_INVALID_STAGE,
    })

    const noReason = await t.applications.move(ACTOR, ORG, "application-1", {
      stage: "REJECTED",
    })
    expect(noReason).toMatchObject({
      success: false,
      error:
        RecruitmentErrorCode.HR_APPLICATION_REJECTION_REASON_REQUIRED,
    })

    const rejected = await t.applications.move(ACTOR, ORG, "application-1", {
      stage: "REJECTED",
      reason: "Not a fit",
    })
    expect(rejected.success).toBe(true)
    if (rejected.success) {
      expect(rejected.data.stage).toBe("REJECTED")
      expect(rejected.data.rejectionReason).toBe("Not a fit")
    }

    const after = await t.applications.move(ACTOR, ORG, "application-1", {
      stage: "SCREENING",
    })
    expect(after).toMatchObject({
      success: false,
      error: RecruitmentErrorCode.HR_APPLICATION_INVALID_STAGE,
    })
  })

  it("hires exactly one DRAFT employee and a second hire returns the same one (AC3)", async () => {
    const t = setup({
      applications: [makeApplicationRow({ stage: "OFFER" })],
    })
    const hireInput = {
      firstNameEn: "Ada",
      lastNameEn: "Lovelace",
      firstNameAr: "آدا",
      lastNameAr: "لوفليس",
      hireDate: "2026-02-01",
    }

    const first = await t.applications.hire(
      ACTOR,
      ORG,
      "application-1",
      hireInput
    )
    expect(first.success).toBe(true)
    if (first.success) {
      expect(first.data.application.stage).toBe("HIRED")
      expect(first.data.employeeId).toBe("employee-1")
      expect(first.data.application.employeeId).toBe("employee-1")
    }
    expect(t.employee.created).toHaveLength(1)
    expect(t.employee.created[0]?.status).toBe("DRAFT")

    const second = await t.applications.hire(
      ACTOR,
      ORG,
      "application-1",
      hireInput
    )
    expect(second.success).toBe(true)
    if (second.success) {
      expect(second.data.application.stage).toBe("HIRED")
      expect(second.data.employeeId).toBe("employee-1")
    }
    expect(t.employee.created).toHaveLength(1)
  })

  it("refuses to hire from a stage other than OFFER", async () => {
    const t = setup({ applications: [makeApplicationRow()] })
    const result = await t.applications.hire(ACTOR, ORG, "application-1", {
      firstNameEn: "Ada",
      lastNameEn: "Lovelace",
      firstNameAr: "آدا",
      lastNameAr: "لوفليس",
      hireDate: "2026-02-01",
    })
    expect(result).toMatchObject({
      success: false,
      error: RecruitmentErrorCode.HR_APPLICATION_INVALID_STAGE,
    })
    expect(t.employee.created).toHaveLength(0)
  })

  it("fails the hire when the employee cannot be created", async () => {
    const t = setup({
      applications: [makeApplicationRow({ stage: "OFFER" })],
    })
    t.employee.failCreate = true
    const result = await t.applications.hire(ACTOR, ORG, "application-1", {
      firstNameEn: "Ada",
      lastNameEn: "Lovelace",
      firstNameAr: "آدا",
      lastNameAr: "لوفليس",
      hireDate: "2026-02-01",
    })
    expect(result).toMatchObject({
      success: false,
      error:
        RecruitmentErrorCode.HR_APPLICATION_HIRE_FAILED,
    })
    const row = await t.applications.get(ACTOR, ORG, "application-1")
    if (row.success) expect(row.data.stage).toBe("OFFER")
  })

  it("refuses to delete a hired application", async () => {
    const t = setup({
      applications: [makeApplicationRow({ stage: "HIRED", employeeId: "employee-1" })],
    })
    const result = await t.applications.remove(ACTOR, ORG, "application-1")
    expect(result).toMatchObject({
      success: false,
      error: RecruitmentErrorCode.HR_APPLICATION_ALREADY_HIRED,
    })
  })

  /* ------------------------------------------------------------ interviews */

  it("refuses feedback from a non-interviewer and duplicate feedback", async () => {
    const t = setup({ interviews: [makeInterviewRow()] })

    const outsider = await t.interviews.submitFeedback(ACTOR, ORG, "interview-1", {
      score: 5,
    })
    expect(outsider).toMatchObject({
      success: false,
      error:
        RecruitmentErrorCode.HR_INTERVIEW_FEEDBACK_NOT_INTERVIEWER,
    })

    const first = await t.interviews.submitFeedback(OTHER, ORG, "interview-1", {
      score: 4,
      notes: "Strong",
    })
    expect(first.success).toBe(true)

    const duplicate = await t.interviews.submitFeedback(OTHER, ORG, "interview-1", {
      score: 2,
    })
    expect(duplicate).toMatchObject({
      success: false,
      error: RecruitmentErrorCode.HR_INTERVIEW_FEEDBACK_ALREADY_GIVEN,
    })
  })

  it("hides feedback from non-interviewers and shows it to interviewers (AC2)", async () => {
    const t = setup({
      interviews: [makeInterviewRow()],
      feedback: [
        {
          id: "feedback-1",
          orgId: ORG,
          interviewId: "interview-1",
          interviewerId: OTHER,
          score: 4,
          notes: "Strong candidate",
          createdAt: new Date("2026-01-01T00:00:00Z"),
          updatedAt: new Date("2026-01-01T00:00:00Z"),
        },
      ],
    })

    const hidden = await t.interviews.listFeedback(ACTOR, ORG, "interview-1")
    expect(hidden.success).toBe(true)
    if (hidden.success) expect(hidden.data.items).toEqual([])

    const visible = await t.interviews.listFeedback(OTHER, ORG, "interview-1")
    expect(visible.success).toBe(true)
    if (visible.success) {
      expect(visible.data.items).toHaveLength(1)
      expect(visible.data.items[0]?.notes).toBe("Strong candidate")
    }
  })

  it("refuses to delete an interview with feedback", async () => {
    const t = setup({
      interviews: [makeInterviewRow()],
      feedback: [
        {
          id: "feedback-1",
          orgId: ORG,
          interviewId: "interview-1",
          interviewerId: OTHER,
          score: 4,
          notes: "Strong candidate",
          createdAt: new Date("2026-01-01T00:00:00Z"),
          updatedAt: new Date("2026-01-01T00:00:00Z"),
        },
      ],
    })
    const result = await t.interviews.remove(ACTOR, ORG, "interview-1")
    expect(result).toMatchObject({
      success: false,
      error: RecruitmentErrorCode.HR_INTERVIEW_REFERENCED,
    })
  })

  /* ---------------------------------------------------------------- offers */

  it("refuses self-approval (H12) and approves for another actor", async () => {
    const t = setup({ offers: [makeOfferRow({ createdBy: ACTOR })] })

    const self = await t.offers.approve(ACTOR, ORG, "offer-1")
    expect(self).toMatchObject({
      success: false,
      error: RecruitmentErrorCode.HR_OFFER_SELF_APPROVAL,
    })

    const approved = await t.offers.approve(OTHER, ORG, "offer-1")
    expect(approved.success).toBe(true)
    if (approved.success) expect(approved.data.status).toBe("SENT")
  })

  it("records an outcome only from SENT and refuses term edits after approval", async () => {
    const t = setup({ offers: [makeOfferRow({ createdBy: ACTOR })] })

    const early = await t.offers.recordOutcome(ACTOR, ORG, "offer-1", {
      outcome: "ACCEPTED",
    })
    expect(early).toMatchObject({
      success: false,
      error: RecruitmentErrorCode.HR_OFFER_INVALID_STATE,
    })

    await t.offers.approve(OTHER, ORG, "offer-1")

    const edit = await t.offers.update(ACTOR, ORG, "offer-1", {
      salaryAmount: 999999,
    })
    expect(edit).toMatchObject({
      success: false,
      error: RecruitmentErrorCode.HR_OFFER_INVALID_STATE,
    })

    const outcome = await t.offers.recordOutcome(ACTOR, ORG, "offer-1", {
      outcome: "ACCEPTED",
    })
    expect(outcome.success).toBe(true)
    if (outcome.success) {
      expect(outcome.data.status).toBe("ACCEPTED")
      expect(outcome.data.decidedBy).toBe(ACTOR)
    }
  })

  it("masks offer terms without read_sensitive and shows them with it", async () => {
    const t = setup({ offers: [makeOfferRow()] })

    const masked = await t.offers.get(ACTOR, ORG, "offer-1")
    expect(masked.success).toBe(true)
    if (masked.success) {
      expect(masked.data.salaryAmount).toBeNull()
      expect(masked.data.salaryCurrency).toBeNull()
      expect(masked.data.startDate).toBeNull()
    }

    t.permissions.allow("read_sensitive:hr-offer")
    const visible = await t.offers.get(ACTOR, ORG, "offer-1")
    expect(visible.success).toBe(true)
    if (visible.success) {
      expect(visible.data.salaryAmount).toBe(1200000)
      expect(visible.data.salaryCurrency).toBe("EGP")
      expect(visible.data.startDate).toBe("2026-02-01")
    }
  })

  it("never carries offer terms in list rows", async () => {
    const t = setup({
      offers: [makeOfferRow()],
      applications: [makeApplicationRow()],
    })
    t.permissions.allow("read_sensitive:hr-offer")
    const result = await t.offers.list(ACTOR, ORG, "application-1", pageQuery)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.items).toHaveLength(1)
      const item = result.data.items[0]
      expect(item).not.toHaveProperty("salaryAmount")
      expect(item).not.toHaveProperty("salaryCurrency")
      expect(item).not.toHaveProperty("startDate")
      expect(item).not.toHaveProperty("termsNote")
    }
  })

  it("audits every unmasked offer disclosure, once per surface (#464)", async () => {
    const t = setup({
      offers: [makeOfferRow({ createdBy: ACTOR })],
      applications: [makeApplicationRow()],
    })
    t.permissions.allow("read_sensitive:hr-offer")

    const created = await t.offers.create(ACTOR, ORG, "application-1", {
      salaryAmount: 1200000,
      salaryCurrency: "EGP",
    })
    expect(created.success).toBe(true)
    await t.offers.get(ACTOR, ORG, "offer-1")
    await t.offers.update(ACTOR, ORG, "offer-1", { salaryAmount: 1300000 })
    await t.offers.approve(OTHER, ORG, "offer-1")
    await t.offers.recordOutcome(ACTOR, ORG, "offer-1", {
      outcome: "ACCEPTED",
    })
    // List rows carry no terms and a 404 discloses nothing: no entry.
    await t.offers.list(ACTOR, ORG, "application-1", pageQuery)
    await t.offers.get(ACTOR, ORG, "offer-missing")

    const sensitive = t.activityLog.entries.filter(
      (e) => e.action === "hr_offer.sensitive_read"
    )
    expect(sensitive.map((e) => e.metadata)).toEqual([
      { grant: "read_sensitive:hr-offer", surface: "create" },
      { grant: "read_sensitive:hr-offer", surface: "detail" },
      { grant: "read_sensitive:hr-offer", surface: "update" },
      { grant: "read_sensitive:hr-offer", surface: "approve" },
      { grant: "read_sensitive:hr-offer", surface: "record_outcome" },
    ])
    expect(sensitive.slice(1).every((e) => e.resourceId === "offer-1")).toBe(
      true
    )
    // Metadata allowlist (D-SEC-4): no term value ever travels.
    expect(JSON.stringify(t.activityLog.entries)).not.toContain("1200000")
    expect(JSON.stringify(t.activityLog.entries)).not.toContain("1300000")
    expect(
      t.activityLog.calls
        .filter((c) => c.entry.action === "hr_offer.sensitive_read")
        .every((c) => c.opts?.required === true)
    ).toBe(true)
    // State entry first, sensitive entry second, on writes.
    const actions = t.activityLog.entries.map((e) => e.action)
    expect(actions.indexOf("hr_offer.created")).toBeLessThan(
      actions.indexOf("hr_offer.sensitive_read")
    )
  })

  it("writes no sensitive-read entry for a masked offer read (#464)", async () => {
    const t = setup({ offers: [makeOfferRow()] })
    const masked = await t.offers.get(ACTOR, ORG, "offer-1")
    expect(masked.success).toBe(true)
    expect(t.activityLog.entries).toEqual([])
  })

  it("masks offer terms when the sensitive-read entry fails, write stands (#464)", async () => {
    const t = setup({
      offers: [makeOfferRow()],
      applications: [makeApplicationRow()],
    })
    t.permissions.allow("read_sensitive:hr-offer")
    t.activityLog.failNext = true
    const read = await t.offers.get(ACTOR, ORG, "offer-1")
    expect(read.success).toBe(true)
    if (read.success) expect(read.data.salaryAmount).toBeNull()

    t.activityLog.failNext = true
    const created = await t.offers.create(ACTOR, ORG, "application-1", {
      salaryAmount: 1200000,
    })
    expect(created.success).toBe(true)
    if (created.success) expect(created.data.salaryAmount).toBeNull()
    expect(
      t.activityLog.entries.some((e) => e.action === "hr_offer.created")
    ).toBe(true)
    expect(
      t.activityLog.entries.some(
        (e) => e.action === "hr_offer.sensitive_read"
      )
    ).toBe(false)
  })

  /* ------------------------------------------------------------ canDisable */

  it("blocks disabling with draft openings or pending offers", async () => {
    const blocked = createFakeRecruitmentDeps({
      jobOpenings: [makeJobOpeningRow({ status: "DRAFT" })],
      offers: [makeOfferRow({ status: "SENT" })],
    })
    const result = await canDisableRecruitment(blocked.deps, ORG)
    expect(result.allowed).toBe(false)
    expect(result.blockers.map((b) => b.code)).toEqual([
      "HR_RECRUITMENT_HAS_DRAFT_OPENINGS",
      "HR_RECRUITMENT_HAS_PENDING_OFFERS",
    ])

    const clear = createFakeRecruitmentDeps({
      jobOpenings: [makeJobOpeningRow({ status: "CLOSED" })],
      offers: [makeOfferRow({ status: "ACCEPTED" })],
    })
    const allowed = await canDisableRecruitment(clear.deps, ORG)
    expect(allowed).toEqual({ allowed: true, blockers: [] })
  })

  /* ------------------------------------------------------ retention batch */

  it("anonymises withdrawn applicants and keeps rows and counts (AC4)", async () => {
    const t = setup({
      applicants: [
        makeApplicantRow({
          id: "applicant-1",
          status: "WITHDRAWN",
          fullName: "Ada Lovelace",
          email: "ada@example.com",
        }),
        makeApplicantRow({ id: "applicant-2", status: "ACTIVE" }),
      ],
    })
    const { anonymized } = await t.applicants.runRetentionBatch(ORG, null, 100)
    expect(anonymized).toBe(1)

    const withdrawn = await t.applicants.get(ACTOR, ORG, "applicant-1")
    expect(withdrawn.success).toBe(true)
    if (withdrawn.success) {
      expect(withdrawn.data.fullName).toBeNull()
      expect(withdrawn.data.email).toBeNull()
    }

    const list = await t.applicants.list(ACTOR, ORG, pageQuery)
    if (list.success) expect(list.data.total).toBe(2)

    // Idempotent: a re-run finds nothing to do.
    const again = await t.applicants.runRetentionBatch(ORG, null, 100)
    expect(again.anonymized).toBe(0)
  })

  /* --------------------------------------------------------------- audit */

  it("writes an audit row per lifecycle move", async () => {
    const t = setup({
      applications: [makeApplicationRow()],
    })
    await t.applications.move(ACTOR, ORG, "application-1", {
      stage: "SCREENING",
    })
    expect(t.activityLog.entries).toHaveLength(1)
    expect(t.activityLog.entries[0]).toMatchObject({
      action: "hr_application.updated",
      resourceId: "application-1",
    })
  })
})

import type {
  HrApplicant,
  HrApplication,
  HrInterview,
  HrInterviewFeedback,
  HrJobOpening,
  HrOffer,
} from "@avuny/db"
import type {
  ApplicantDto,
  ApplicantListItemDto,
  ApplicantSource,
  ApplicantStatus,
  ApplicationDto,
  ApplicationListItemDto,
  ApplicationStage,
  InterviewDto,
  InterviewFeedbackDto,
  InterviewListItemDto,
  JobOpeningDto,
  JobOpeningListItemDto,
  JobOpeningStatus,
  OfferDto,
  OfferListItemDto,
  OfferStatus,
} from "@avuny/contracts/recruitment"

const iso = (d: Date | null): string | null =>
  d ? d.toISOString() : null

/* ---------- job openings ---------- */

export function toJobOpeningDto(
  row: HrJobOpening,
  hiredCount: number
): JobOpeningDto {
  return {
    id: row.id,
    orgId: row.orgId,
    positionId: row.positionId,
    // DB stores status as text + CHECKs built from the contracts
    // constants (SPEC §3), so the row type is string; the CHECKs are
    // the guarantee that the values are valid JobOpeningStatus.
    status: row.status as JobOpeningStatus,
    headcount: row.headcount,
    descriptionEn: row.descriptionEn,
    descriptionAr: row.descriptionAr,
    // Derived (D-REC-16): computed by the service from a repository
    // count, never stored.
    hiredCount,
    remainingCount: row.headcount === null ? null : row.headcount - hiredCount,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: iso(row.deletedAt),
  }
}

export function toJobOpeningListItemDto(
  row: HrJobOpening,
  hiredCount: number
): JobOpeningListItemDto {
  return toJobOpeningDto(row, hiredCount)
}

/* ---------- applicants ---------- */

export function toApplicantDto(row: HrApplicant): ApplicantDto {
  return {
    id: row.id,
    orgId: row.orgId,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    source: row.source as ApplicantSource | null,
    consentGiven: row.consentGiven,
    consentGivenAt: iso(row.consentGivenAt),
    status: row.status as ApplicantStatus,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: iso(row.deletedAt),
  }
}

export function toApplicantListItemDto(row: HrApplicant): ApplicantListItemDto {
  return toApplicantDto(row)
}

/* ---------- applications ---------- */

export function toApplicationDto(row: HrApplication): ApplicationDto {
  return {
    id: row.id,
    orgId: row.orgId,
    applicantId: row.applicantId,
    openingId: row.openingId,
    stage: row.stage as ApplicationStage,
    rejectionReason: row.rejectionReason,
    employeeId: row.employeeId,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: iso(row.deletedAt),
  }
}

export function toApplicationListItemDto(
  row: HrApplication
): ApplicationListItemDto {
  return toApplicationDto(row)
}

/* ---------- interviews ---------- */

export function toInterviewDto(row: HrInterview): InterviewDto {
  return {
    id: row.id,
    orgId: row.orgId,
    applicationId: row.applicationId,
    scheduledAt: row.scheduledAt.toISOString(),
    interviewerIds: row.interviewers,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: iso(row.deletedAt),
  }
}

export function toInterviewListItemDto(row: HrInterview): InterviewListItemDto {
  return toInterviewDto(row)
}

/* ---------- interview feedback ---------- */

export function toInterviewFeedbackDto(
  row: HrInterviewFeedback
): InterviewFeedbackDto {
  return {
    id: row.id,
    orgId: row.orgId,
    interviewId: row.interviewId,
    interviewerId: row.interviewerId,
    score: row.score,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: null,
  }
}

/* ---------- offers ---------- */

/**
 * Offer DTO. Proposed terms are sensitive (D-REC-4): `includeTerms`
 * is true only when the caller holds `read_sensitive:hr-offer`; the
 * service decides, the mapper only renders. List rows never carry
 * terms: the list mapper calls this with `includeTerms: false`.
 */
export function toOfferDto(row: HrOffer, includeTerms: boolean): OfferDto {
  return {
    id: row.id,
    orgId: row.orgId,
    applicationId: row.applicationId,
    status: row.status as OfferStatus,
    salaryAmount: includeTerms ? row.salaryAmount : null,
    salaryCurrency: includeTerms ? row.salaryCurrency : null,
    startDate: includeTerms ? row.startDate : null,
    termsNote: includeTerms ? row.termsNote : null,
    expiresAt: iso(row.expiresAt),
    createdBy: row.createdBy,
    decidedBy: row.decidedBy,
    decidedAt: iso(row.decidedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: iso(row.deletedAt),
  }
}

/** List rows NEVER carry proposed terms (D-REC-4). */
export function toOfferListItemDto(row: HrOffer): OfferListItemDto {
  const { salaryAmount: _a, salaryCurrency: _b, startDate: _c, termsNote: _d, ...dto } =
    toOfferDto(row, true)
  return dto
}

import type {
  ApplicantDto,
  ApplicantDuplicateMatch,
  ApplicantListItemDto,
  ApplicantSource,
  ApplicantStatus,
  ApplicationDto,
  ApplicationListItemDto,
  ApplicationStage,
  CreateApplicantInput,
  CreateApplicantResponse,
  CreateApplicationInput,
  CreateInterviewInput,
  CreateJobOpeningInput,
  CreateOfferInput,
  DeleteApplicantResponse,
  DeleteApplicationResponse,
  DeleteInterviewResponse,
  DeleteJobOpeningResponse,
  DeleteOfferResponse,
  HireApplicationInput,
  HireApplicationResponse,
  InterviewDto,
  InterviewFeedbackDto,
  InterviewFeedbackListResponse,
  InterviewListItemDto,
  JobOpeningDto,
  JobOpeningListItemDto,
  JobOpeningStatus,
  MoveApplicationInput,
  OfferDto,
  OfferListItemDto,
  OfferOutcome,
  OfferStatus,
  RecordOfferOutcomeInput,
  SubmitInterviewFeedbackInput,
  UpdateApplicantInput,
  UpdateInterviewInput,
  UpdateJobOpeningInput,
  UpdateOfferInput,
} from "@avuny/contracts/recruitment"
import {
  APPLICANT_SOURCES,
  APPLICANT_STATUSES,
  APPLICATION_STAGES,
  JOB_OPENING_STATUSES,
  OFFER_OUTCOMES,
  OFFER_STATUSES,
} from "@avuny/contracts/recruitment"

export type {
  ApplicantDto,
  ApplicantDuplicateMatch,
  ApplicantListItemDto,
  ApplicantSource,
  ApplicantStatus,
  ApplicationDto,
  ApplicationListItemDto,
  ApplicationStage,
  CreateApplicantInput,
  CreateApplicantResponse,
  CreateApplicationInput,
  CreateInterviewInput,
  CreateJobOpeningInput,
  CreateOfferInput,
  DeleteApplicantResponse,
  DeleteApplicationResponse,
  DeleteInterviewResponse,
  DeleteJobOpeningResponse,
  DeleteOfferResponse,
  HireApplicationInput,
  HireApplicationResponse,
  InterviewDto,
  InterviewFeedbackDto,
  InterviewFeedbackListResponse,
  InterviewListItemDto,
  JobOpeningDto,
  JobOpeningListItemDto,
  JobOpeningStatus,
  MoveApplicationInput,
  OfferDto,
  OfferListItemDto,
  OfferOutcome,
  OfferStatus,
  RecordOfferOutcomeInput,
  SubmitInterviewFeedbackInput,
  UpdateApplicantInput,
  UpdateInterviewInput,
  UpdateJobOpeningInput,
  UpdateOfferInput,
}
export {
  APPLICANT_SOURCES,
  APPLICANT_STATUSES,
  APPLICATION_STAGES,
  JOB_OPENING_STATUSES,
  OFFER_OUTCOMES,
  OFFER_STATUSES,
}

// RECONCILED (Bot-007, 2026-12-09): every name above is the real
// `packages/contracts/src/recruitment` export — contracts is the source of
// truth and the web never redefines a shape. The server sends no
// denormalized position names: the feature resolves display names
// client-side (`usePositionNames` in `recruitment-api.ts`). There is no
// generic application PATCH (move/hire are the only writes, D-REC-25),
// no feedback update (append-only history, D-REC-22), and offer terms
// never appear in list DTOs (D-REC-4).

// UI-only types live here, never in the contracts.

/** List tab scope for openings: every opening, or one status. */
export type JobOpeningScope = "all" | JobOpeningStatus

/** List tab scope for applicants: every applicant, or one status. */
export type ApplicantScope = "all" | ApplicantStatus

/** List tab scope for applications: every application, or one stage. */
export type ApplicationScope = "all" | ApplicationStage

/**
 * What the signed-in user may do with recruitment; used ONLY to show/hide
 * UI. Permission keys follow `docs/modules/hr/NAV.md` §2 (hyphenated form,
 * D-REC-3). Offer terms are visible only with `read_sensitive:hr-offer`
 * (D-REC-4); feedback is visible only to listed interviewers or with
 * `read_all:hr-interview` (D-REC-5), which the server enforces.
 */
export interface RecruitmentAbilities {
  canListOpenings: boolean
  canCreateOpening: boolean
  canReadOpening: boolean
  canUpdateOpening: boolean
  canDeleteOpening: boolean
  canReadAllOpenings: boolean
  canListApplicants: boolean
  canCreateApplicant: boolean
  canReadApplicant: boolean
  canUpdateApplicant: boolean
  canDeleteApplicant: boolean
  canExportApplicants: boolean
  canReadAllApplicants: boolean
  canListApplications: boolean
  canCreateApplication: boolean
  canReadApplication: boolean
  canUpdateApplication: boolean
  canDeleteApplication: boolean
  canHireApplication: boolean
  canReadAllApplications: boolean
  canListInterviews: boolean
  canCreateInterview: boolean
  canReadInterview: boolean
  canUpdateInterview: boolean
  canDeleteInterview: boolean
  canReadAllInterviews: boolean
  canCreateFeedback: boolean
  canListFeedback: boolean
  canListOffers: boolean
  canCreateOffer: boolean
  canReadOffer: boolean
  canUpdateOffer: boolean
  canDeleteOffer: boolean
  canApproveOffer: boolean
  canReadSensitiveOffer: boolean
  canReadAllOffers: boolean
}

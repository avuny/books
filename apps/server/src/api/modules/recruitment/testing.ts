import { ok, type Result } from "@avuny/utils"
import type {
  HrApplicant,
  HrApplication,
  HrInterview,
  HrInterviewFeedback,
  HrJobOpening,
  HrOffer,
  NewHrApplicant,
  NewHrApplication,
  NewHrInterview,
  NewHrInterviewFeedback,
  NewHrJobOpening,
  NewHrOffer,
  Tx,
} from "@avuny/db"
import type { EmployeeDto } from "@avuny/contracts/employee"
import type { PermissionKey } from "@avuny/contracts"
import type {
  ApplicantListFilters,
  ApplicantPatch,
} from "./applicant.repository.js"
import type {
  ApplicationListFilters,
  ApplicationPatch,
} from "./application.repository.js"
import type {
  InterviewListFilters,
  InterviewPatch,
} from "./interview.repository.js"
import type {
  JobOpeningListFilters,
  JobOpeningPatch,
} from "./opening.repository.js"
import type {
  OfferListFilters,
  OfferPatch,
} from "./offer.repository.js"
import type { ActivityLogOptions } from "../activity-log/index.js"
import type {
  ActivityLog,
  ActivityLogEntry,
  ApplicantRepository,
  ApplicationRepository,
  EmployeePort,
  InterviewRepository,
  JobOpeningRepository,
  OfferRepository,
  ModuleGate,
  PermissionChecker,
  PositionPort,
  RecruitmentScope,
  RecruitmentScopeResolver,
  RecruitmentServiceDeps,
} from "./recruitment.types.js"

export const RECRUITMENT_TEST_NOW = new Date("2026-01-01T00:00:00Z")

/* ------------------------------------------------------------- row makers */

export function makeJobOpeningRow(
  overrides: Partial<HrJobOpening> = {}
): HrJobOpening {
  return {
    id: "opening-1",
    orgId: "org-1",
    positionId: "position-1",
    status: "DRAFT",
    headcount: 1,
    descriptionEn: "Senior accountant",
    descriptionAr: "محاسب أول",
    createdBy: "user-1",
    createdAt: RECRUITMENT_TEST_NOW,
    updatedAt: RECRUITMENT_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeApplicantRow(
  overrides: Partial<HrApplicant> = {}
): HrApplicant {
  return {
    id: "applicant-1",
    orgId: "org-1",
    fullName: "Ada Lovelace",
    email: "ada@example.com",
    phone: "+201234567890",
    source: "WEBSITE",
    consentGiven: true,
    consentGivenAt: RECRUITMENT_TEST_NOW,
    status: "ACTIVE",
    createdBy: "user-1",
    createdAt: RECRUITMENT_TEST_NOW,
    updatedAt: RECRUITMENT_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeApplicationRow(
  overrides: Partial<HrApplication> = {}
): HrApplication {
  return {
    id: "application-1",
    orgId: "org-1",
    applicantId: "applicant-1",
    openingId: "opening-1",
    stage: "APPLIED",
    rejectionReason: null,
    employeeId: null,
    createdBy: "user-1",
    createdAt: RECRUITMENT_TEST_NOW,
    updatedAt: RECRUITMENT_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeInterviewRow(
  overrides: Partial<HrInterview> = {}
): HrInterview {
  return {
    id: "interview-1",
    orgId: "org-1",
    applicationId: "application-1",
    scheduledAt: new Date("2026-01-02T10:00:00Z"),
    interviewers: ["user-2"],
    createdBy: "user-1",
    createdAt: RECRUITMENT_TEST_NOW,
    updatedAt: RECRUITMENT_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeFeedbackRow(
  overrides: Partial<HrInterviewFeedback> = {}
): HrInterviewFeedback {
  return {
    id: "feedback-1",
    orgId: "org-1",
    interviewId: "interview-1",
    interviewerId: "user-2",
    score: 4,
    notes: "Strong candidate",
    createdAt: RECRUITMENT_TEST_NOW,
    updatedAt: RECRUITMENT_TEST_NOW,
    ...overrides,
  }
}

export function makeOfferRow(overrides: Partial<HrOffer> = {}): HrOffer {
  return {
    id: "offer-1",
    orgId: "org-1",
    applicationId: "application-1",
    status: "DRAFT",
    salaryAmount: 1200000,
    salaryCurrency: "EGP",
    startDate: "2026-02-01",
    termsNote: null,
    expiresAt: new Date("2026-01-15T00:00:00Z"),
    createdBy: "user-1",
    decidedBy: null,
    decidedAt: null,
    createdAt: RECRUITMENT_TEST_NOW,
    updatedAt: RECRUITMENT_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

/* ------------------------------------------------------- fake repositories */

function scopeMatches(createdBy: string[], rowCreatedBy: string): boolean {
  return createdBy.includes(rowCreatedBy)
}

export function createFakeJobOpeningRepository(
  initial: HrJobOpening[] = [],
  applications: Map<string, HrApplication> = new Map()
): JobOpeningRepository & { rows: Map<string, HrJobOpening> } {
  const rows = new Map<string, HrJobOpening>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const alive = (orgId: string): HrJobOpening[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const repo: JobOpeningRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrJobOpening, "orgId">,
      _tx?: Tx
    ): Promise<HrJobOpening> {
      const row: HrJobOpening = {
        id: `opening-${seq++}`,
        orgId,
        positionId: values.positionId,
        status: values.status ?? "DRAFT",
        headcount: values.headcount ?? null,
        descriptionEn: values.descriptionEn ?? null,
        descriptionAr: values.descriptionAr ?? null,
        createdBy: values.createdBy,
        createdAt: RECRUITMENT_TEST_NOW,
        updatedAt: RECRUITMENT_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      rows.set(row.id, row)
      return { ...row }
    },

    async findById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrJobOpening | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async list(
      orgId: string,
      filters: JobOpeningListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrJobOpening[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = alive(orgId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter((r) => !filters.positionId || r.positionId === filters.positionId)
        .filter(
          (r) =>
            !q ||
            [r.descriptionEn, r.descriptionAr].some((v) =>
              v?.toLowerCase().includes(q)
            )
        )
        .filter(
          (r) => !filters.createdBy || scopeMatches(filters.createdBy, r.createdBy)
        )
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async update(
      orgId: string,
      id: string,
      patch: JobOpeningPatch,
      _tx?: Tx
    ): Promise<HrJobOpening | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrJobOpening = {
        ...row,
        ...patch,
        updatedAt: RECRUITMENT_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrJobOpening | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrJobOpening = {
        ...row,
        deletedAt: RECRUITMENT_TEST_NOW,
        updatedAt: RECRUITMENT_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async countHired(
      orgId: string,
      openingId: string,
      _tx?: Tx
    ): Promise<number> {
      return [...applications.values()].filter(
        (a) =>
          a.orgId === orgId &&
          a.openingId === openingId &&
          a.stage === "HIRED" &&
          a.deletedAt === null
      ).length
    },

    async countHiredMany(
      orgId: string,
      openingIds: string[],
      _tx?: Tx
    ): Promise<Map<string, number>> {
      const counts = new Map<string, number>()
      for (const a of applications.values()) {
        if (
          a.orgId !== orgId ||
          !openingIds.includes(a.openingId) ||
          a.stage !== "HIRED" ||
          a.deletedAt !== null
        )
          continue
        counts.set(a.openingId, (counts.get(a.openingId) ?? 0) + 1)
      }
      return counts
    },

    async countApplications(
      orgId: string,
      openingId: string,
      _tx?: Tx
    ): Promise<number> {
      return [...applications.values()].filter(
        (a) =>
          a.orgId === orgId &&
          a.openingId === openingId &&
          a.deletedAt === null
      ).length
    },
  }
  return Object.assign(repo, { rows })
}

export function createFakeApplicantRepository(
  initial: HrApplicant[] = [],
  applications: Map<string, HrApplication> = new Map()
): ApplicantRepository & { rows: Map<string, HrApplicant> } {
  const rows = new Map<string, HrApplicant>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const alive = (orgId: string): HrApplicant[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const repo: ApplicantRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrApplicant, "orgId">,
      _tx?: Tx
    ): Promise<HrApplicant> {
      const row: HrApplicant = {
        id: `applicant-${seq++}`,
        orgId,
        fullName: values.fullName ?? null,
        email: values.email ?? null,
        phone: values.phone ?? null,
        source: values.source ?? null,
        consentGiven: values.consentGiven ?? false,
        consentGivenAt: values.consentGivenAt ?? null,
        status: values.status ?? "ACTIVE",
        createdBy: values.createdBy,
        createdAt: RECRUITMENT_TEST_NOW,
        updatedAt: RECRUITMENT_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      rows.set(row.id, row)
      return { ...row }
    },

    async findById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrApplicant | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findDuplicates(
      orgId: string,
      input: { email?: string | null; phone?: string | null },
      _tx?: Tx
    ): Promise<HrApplicant[]> {
      return alive(orgId).filter(
        (r) =>
          (input.email && r.email === input.email) ||
          (input.phone && r.phone === input.phone)
      )
    },

    async list(
      orgId: string,
      filters: ApplicantListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrApplicant[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = alive(orgId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter((r) => !filters.source || r.source === filters.source)
        .filter(
          (r) =>
            !q ||
            [r.fullName, r.email, r.phone].some((v) =>
              v?.toLowerCase().includes(q)
            )
        )
        .filter(
          (r) => !filters.createdBy || scopeMatches(filters.createdBy, r.createdBy)
        )
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async update(
      orgId: string,
      id: string,
      patch: ApplicantPatch,
      _tx?: Tx
    ): Promise<HrApplicant | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrApplicant = {
        ...row,
        ...patch,
        updatedAt: RECRUITMENT_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async setConsent(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrApplicant | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrApplicant = {
        ...row,
        consentGiven: true,
        consentGivenAt: RECRUITMENT_TEST_NOW,
        updatedAt: RECRUITMENT_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async withdrawConsent(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrApplicant | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrApplicant = {
        ...row,
        status: "WITHDRAWN",
        fullName: null,
        email: null,
        phone: null,
        updatedAt: RECRUITMENT_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrApplicant | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrApplicant = {
        ...row,
        deletedAt: RECRUITMENT_TEST_NOW,
        updatedAt: RECRUITMENT_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async countApplications(
      orgId: string,
      applicantId: string,
      _tx?: Tx
    ): Promise<number> {
      return [...applications.values()].filter(
        (a) =>
          a.orgId === orgId &&
          a.applicantId === applicantId &&
          a.deletedAt === null
      ).length
    },

    async anonymizeExpired(
      orgId: string,
      limit: number,
      periodDays: number | null,
      _tx?: Tx
    ): Promise<number> {
      const cutoff =
        periodDays === null
          ? null
          : new Date(Date.now() - periodDays * 24 * 60 * 60 * 1000)
      const candidates = alive(orgId)
        .filter((r) => r.status === "WITHDRAWN")
        .filter((r) => !cutoff || r.updatedAt < cutoff)
        // Idempotent: skip rows whose personal fields are already nulled,
        // so a re-run finds nothing to do (AC4).
        .filter(
          (r) => r.fullName !== null || r.email !== null || r.phone !== null
        )
        .sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime())
        .slice(0, limit)
      for (const row of candidates) {
        rows.set(row.id, {
          ...row,
          fullName: null,
          email: null,
          phone: null,
          updatedAt: RECRUITMENT_TEST_NOW,
        })
      }
      return candidates.length
    },
  }
  return Object.assign(repo, { rows })
}

export function createFakeApplicationRepository(
  initial: HrApplication[] = [],
  interviews: Map<string, HrInterview> = new Map(),
  offers: Map<string, HrOffer> = new Map(),
  /** Backing rows map; when given, inserts land in this map so other
   * fakes sharing it (opening/applicant counts) see them. */
  rowsMap?: Map<string, HrApplication>
): ApplicationRepository & { rows: Map<string, HrApplication> } {
  const rows =
    rowsMap ??
    new Map<string, HrApplication>(initial.map((r) => [r.id, { ...r }]))
  if (rowsMap) {
    for (const r of initial) rows.set(r.id, { ...r })
  }
  let seq = Math.max(0, ...[...rows.keys()].map((k) => {
    const n = Number(k.split("-").pop())
    return Number.isFinite(n) ? n : 0
  })) + 1

  const alive = (orgId: string): HrApplication[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const repo: ApplicationRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrApplication, "orgId">,
      _tx?: Tx
    ): Promise<HrApplication> {
      const row: HrApplication = {
        id: `application-${seq++}`,
        orgId,
        applicantId: values.applicantId,
        openingId: values.openingId,
        stage: values.stage ?? "APPLIED",
        rejectionReason: values.rejectionReason ?? null,
        employeeId: values.employeeId ?? null,
        createdBy: values.createdBy,
        createdAt: RECRUITMENT_TEST_NOW,
        updatedAt: RECRUITMENT_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      rows.set(row.id, row)
      return { ...row }
    },

    async findById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrApplication | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findActiveByApplicantAndOpening(
      orgId: string,
      applicantId: string,
      openingId: string,
      _tx?: Tx
    ): Promise<HrApplication | null> {
      const row = alive(orgId).find(
        (r) =>
          r.applicantId === applicantId &&
          r.openingId === openingId &&
          r.stage !== "HIRED" &&
          r.stage !== "REJECTED"
      )
      return row ? { ...row } : null
    },

    async list(
      orgId: string,
      filters: ApplicationListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrApplication[]; total: number }> {
      const filtered = alive(orgId)
        .filter((r) => !filters.stage || r.stage === filters.stage)
        .filter((r) => !filters.openingId || r.openingId === filters.openingId)
        .filter(
          (r) => !filters.applicantId || r.applicantId === filters.applicantId
        )
        .filter(
          (r) => !filters.createdBy || scopeMatches(filters.createdBy, r.createdBy)
        )
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async update(
      orgId: string,
      id: string,
      patch: ApplicationPatch,
      _tx?: Tx
    ): Promise<HrApplication | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrApplication = {
        ...row,
        ...patch,
        updatedAt: RECRUITMENT_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrApplication | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrApplication = {
        ...row,
        deletedAt: RECRUITMENT_TEST_NOW,
        updatedAt: RECRUITMENT_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async countInterviews(
      orgId: string,
      applicationId: string,
      _tx?: Tx
    ): Promise<number> {
      return [...interviews.values()].filter(
        (i) =>
          i.orgId === orgId &&
          i.applicationId === applicationId &&
          i.deletedAt === null
      ).length
    },

    async countOffers(
      orgId: string,
      applicationId: string,
      _tx?: Tx
    ): Promise<number> {
      return [...offers.values()].filter(
        (o) =>
          o.orgId === orgId &&
          o.applicationId === applicationId &&
          o.deletedAt === null
      ).length
    },
  }
  return Object.assign(repo, { rows })
}

export function createFakeInterviewRepository(
  initial: HrInterview[] = [],
  feedback: Map<string, HrInterviewFeedback> = new Map(),
  /** Backing rows map; when given, inserts land in this map so the
   * application repo's interview counts see them. */
  rowsMap?: Map<string, HrInterview>
): InterviewRepository & {
  rows: Map<string, HrInterview>
  feedbackRows: Map<string, HrInterviewFeedback>
} {
  const rows =
    rowsMap ??
    new Map<string, HrInterview>(initial.map((r) => [r.id, { ...r }]))
  if (rowsMap) {
    for (const r of initial) rows.set(r.id, { ...r })
  }
  const feedbackRows = feedback
  let seq = initial.length + 1
  let feedbackSeq = feedback.size + 1

  const alive = (orgId: string): HrInterview[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const repo: InterviewRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrInterview, "orgId">,
      _tx?: Tx
    ): Promise<HrInterview> {
      const row: HrInterview = {
        id: `interview-${seq++}`,
        orgId,
        applicationId: values.applicationId,
        scheduledAt: values.scheduledAt,
        interviewers: values.interviewers ?? [],
        createdBy: values.createdBy,
        createdAt: RECRUITMENT_TEST_NOW,
        updatedAt: RECRUITMENT_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      rows.set(row.id, row)
      return { ...row }
    },

    async findById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrInterview | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async list(
      orgId: string,
      filters: InterviewListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrInterview[]; total: number }> {
      const filtered = alive(orgId)
        .filter(
          (r) =>
            !filters.applicationId || r.applicationId === filters.applicationId
        )
        .filter(
          (r) => !filters.createdBy || scopeMatches(filters.createdBy, r.createdBy)
        )
        .sort(
          (a, b) =>
            b.scheduledAt.getTime() - a.scheduledAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async update(
      orgId: string,
      id: string,
      patch: InterviewPatch,
      _tx?: Tx
    ): Promise<HrInterview | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrInterview = {
        ...row,
        ...patch,
        updatedAt: RECRUITMENT_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrInterview | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrInterview = {
        ...row,
        deletedAt: RECRUITMENT_TEST_NOW,
        updatedAt: RECRUITMENT_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async countFeedback(
      orgId: string,
      interviewId: string,
      _tx?: Tx
    ): Promise<number> {
      return [...feedbackRows.values()].filter(
        (f) => f.orgId === orgId && f.interviewId === interviewId
      ).length
    },

    async insertFeedback(
      orgId: string,
      values: Omit<NewHrInterviewFeedback, "orgId">,
      _tx?: Tx
    ): Promise<HrInterviewFeedback> {
      const row: HrInterviewFeedback = {
        id: `feedback-${feedbackSeq++}`,
        orgId,
        interviewId: values.interviewId,
        interviewerId: values.interviewerId,
        score: values.score ?? null,
        notes: values.notes ?? null,
        createdAt: RECRUITMENT_TEST_NOW,
        updatedAt: RECRUITMENT_TEST_NOW,
      }
      feedbackRows.set(row.id, row)
      return { ...row }
    },

    async findFeedbackByInterviewer(
      orgId: string,
      interviewId: string,
      interviewerId: string,
      _tx?: Tx
    ): Promise<HrInterviewFeedback | null> {
      const row = [...feedbackRows.values()].find(
        (f) =>
          f.orgId === orgId &&
          f.interviewId === interviewId &&
          f.interviewerId === interviewerId
      )
      return row ? { ...row } : null
    },

    async listFeedback(
      orgId: string,
      interviewId: string,
      _tx?: Tx
    ): Promise<HrInterviewFeedback[]> {
      return [...feedbackRows.values()]
        .filter((f) => f.orgId === orgId && f.interviewId === interviewId)
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
        .map((f) => ({ ...f }))
    },
  }
  return Object.assign(repo, { rows, feedbackRows })
}

export function createFakeOfferRepository(
  initial: HrOffer[] = [],
  /** Backing rows map; when given, inserts land in this map so the
   * application repo's offer counts see them. */
  rowsMap?: Map<string, HrOffer>
): OfferRepository & { rows: Map<string, HrOffer> } {
  const rows =
    rowsMap ?? new Map<string, HrOffer>(initial.map((r) => [r.id, { ...r }]))
  if (rowsMap) {
    for (const r of initial) rows.set(r.id, { ...r })
  }
  let seq = initial.length + 1

  const alive = (orgId: string): HrOffer[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const repo: OfferRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrOffer, "orgId">,
      _tx?: Tx
    ): Promise<HrOffer> {
      const row: HrOffer = {
        id: `offer-${seq++}`,
        orgId,
        applicationId: values.applicationId,
        status: values.status ?? "DRAFT",
        salaryAmount: values.salaryAmount ?? null,
        salaryCurrency: values.salaryCurrency ?? null,
        startDate: values.startDate ?? null,
        termsNote: values.termsNote ?? null,
        expiresAt: values.expiresAt ?? null,
        createdBy: values.createdBy,
        decidedBy: values.decidedBy ?? null,
        decidedAt: values.decidedAt ?? null,
        createdAt: RECRUITMENT_TEST_NOW,
        updatedAt: RECRUITMENT_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      rows.set(row.id, row)
      return { ...row }
    },

    async findById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrOffer | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async list(
      orgId: string,
      filters: OfferListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrOffer[]; total: number }> {
      const filtered = alive(orgId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter(
          (r) =>
            !filters.applicationId || r.applicationId === filters.applicationId
        )
        .filter(
          (r) => !filters.createdBy || scopeMatches(filters.createdBy, r.createdBy)
        )
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async update(
      orgId: string,
      id: string,
      patch: OfferPatch,
      _tx?: Tx
    ): Promise<HrOffer | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrOffer = {
        ...row,
        ...patch,
        updatedAt: RECRUITMENT_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrOffer | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrOffer = {
        ...row,
        deletedAt: RECRUITMENT_TEST_NOW,
        updatedAt: RECRUITMENT_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async countByApplication(
      orgId: string,
      applicationId: string,
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId).filter((o) => o.applicationId === applicationId)
        .length
    },

    async countPending(orgId: string, _tx?: Tx): Promise<number> {
      return alive(orgId).filter(
        (o) => o.status === "DRAFT" || o.status === "SENT"
      ).length
    },
  }
  return Object.assign(repo, { rows })
}

/* ------------------------------------------------------------ fake ports */

export class FakeActivityLog implements ActivityLog {
  entries: ActivityLogEntry[] = []
  /** Every successful call with its options, for `required`-mode assertions. */
  readonly calls: { entry: ActivityLogEntry; opts?: ActivityLogOptions }[] = []
  /**
   * Set to make the next `required` call throw once, recording
   * nothing (sensitive-read audit failure, D-SEC-3). Best-effort
   * state-change entries never throw, mirroring the production
   * port, whose best-effort mode swallows write failures.
   */
  failNext = false

  async log(entry: ActivityLogEntry, opts?: ActivityLogOptions): Promise<void> {
    if (this.failNext && opts?.required) {
      this.failNext = false
      throw new Error("FakeActivityLog: failNext")
    }
    this.entries.push({ ...entry })
    this.calls.push({ entry, opts })
  }
}

/**
 * Grants that a blanket `setAllow(true)` never covers. The `read_all`
 * grants and `read_sensitive` widen what an actor may see (D-REC-4
 * offer terms, D-REC-5 interview feedback), so a spec actor holds them
 * only when the test allows them explicitly — otherwise every
 * `setAllow(true)` actor would silently hold them and the masking /
 * visibility tests could never fail. Every other key follows
 * `allowAll`, then the allow-list.
 */
const SENSITIVE_KEYS: ReadonlySet<string> = new Set([
  "read_all:hr-job-opening",
  "read_all:hr-applicant",
  "read_all:hr-application",
  "read_all:hr-interview",
  "read_all:hr-interview-feedback",
  "read_all:hr-offer",
  "read_sensitive:hr-offer",
])

export class FakePermissionChecker implements PermissionChecker {
  /** Keys the checker allows; everything else is denied. */
  allowed = new Set<string>()
  /** Every check, in order — the spec asserts the key and the org. */
  checks: { key: PermissionKey; orgId?: string; resourceId?: string }[] = []
  /** When set, overrides the allow-list for every non-sensitive key. */
  private allowAll: boolean | null = null

  allow(...keys: PermissionKey[]): this {
    for (const key of keys) this.allowed.add(key)
    return this
  }

  deny(...keys: PermissionKey[]): this {
    for (const key of keys) this.allowed.delete(key)
    return this
  }

  /** Allow (or deny) every non-sensitive key at once. */
  setAllow(allow: boolean): this {
    this.allowAll = allow
    return this
  }

  async check(
    _subject: { userId: string },
    key: PermissionKey,
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean> {
    this.checks.push({ key, orgId: ctx?.orgId, resourceId: ctx?.resourceId })
    if (SENSITIVE_KEYS.has(key)) return this.allowed.has(key)
    if (this.allowAll !== null) return this.allowAll
    return this.allowed.has(key)
  }
}

export class FakeModuleGate implements ModuleGate {
  private states: Partial<Record<string, "enabled" | "disabled" | "locked">> = {
    hr_recruitment: "enabled",
  }

  constructor(
    initial: Partial<Record<string, "enabled" | "disabled" | "locked">> = {}
  ) {
    this.states = { hr_recruitment: "enabled", ...initial }
  }

  setState(
    key: string,
    state: "enabled" | "disabled" | "locked"
  ): this {
    this.states[key] = state
    return this
  }

  async getModuleStates(
    _orgId: string
  ): Promise<Partial<Record<string, "enabled" | "disabled">>> {
    return this.states as never
  }
}

export class FakeEmployeePort implements EmployeePort {
  /** Employees the port "creates", keyed by generated id. */
  created: EmployeeDto[] = []
  failCreate = false

  async createDraftEmployee(
    _actorId: string,
    orgId: string,
    input: Parameters<EmployeePort["createDraftEmployee"]>[2]
  ): ReturnType<EmployeePort["createDraftEmployee"]> {
    if (this.failCreate) {
      return {
        ok: false,
        reason: "employee_create_failed",
        message: "Employee could not be created",
      }
    }
    const employee: EmployeeDto = {
      id: `employee-${this.created.length + 1}`,
      orgId,
      code: `EMP-${String(this.created.length + 1).padStart(4, "0")}`,
      firstNameEn: input.firstNameEn,
      lastNameEn: input.lastNameEn,
      firstNameAr: input.firstNameAr,
      lastNameAr: input.lastNameAr,
      hireDate: input.hireDate,
      departmentId: input.departmentId ?? null,
      positionId: null,
      branchId: input.branchId ?? null,
      managerId: input.managerId ?? null,
      userId: input.userId ?? null,
      partyId: null,
      nationalId: null,
      birthDate: null,
      terminationDate: null,
      status: "DRAFT",
      createdAt: RECRUITMENT_TEST_NOW.toISOString(),
      updatedAt: RECRUITMENT_TEST_NOW.toISOString(),
      deletedAt: null,
    }
    this.created.push(employee)
    return { ok: true, employeeId: employee.id, employee }
  }
}

export class FakePositionPort implements PositionPort {
  existing = new Set<string>(["position-1"])

  async findPosition(
    _orgId: string,
    positionId: string
  ): Promise<{ id: string } | null> {
    return this.existing.has(positionId) ? { id: positionId } : null
  }
}

export class FakeScopeResolver implements RecruitmentScopeResolver {
  scope: RecruitmentScope = "all"
  userIds: string[] = []

  async resolve(
    actorId: string,
    _orgId: string
  ): Promise<{ scope: RecruitmentScope; userIds: string[] }> {
    return {
      scope: this.scope,
      userIds: this.scope === "all" ? [] : this.userIds.length > 0 ? this.userIds : [actorId],
    }
  }
}

/* ------------------------------------------------------- deps for the spec */

export interface FakeRecruitmentDeps {
  deps: RecruitmentServiceDeps
  jobOpeningRepository: ReturnType<typeof createFakeJobOpeningRepository>
  applicantRepository: ReturnType<typeof createFakeApplicantRepository>
  applicationRepository: ReturnType<typeof createFakeApplicationRepository>
  interviewRepository: ReturnType<typeof createFakeInterviewRepository>
  offerRepository: ReturnType<typeof createFakeOfferRepository>
  permissions: FakePermissionChecker
  activityLog: FakeActivityLog
  modules: FakeModuleGate
  employee: FakeEmployeePort
  position: FakePositionPort
  scope: FakeScopeResolver
}

export function createFakeRecruitmentDeps(
  initial: {
    jobOpenings?: HrJobOpening[]
    applicants?: HrApplicant[]
    applications?: HrApplication[]
    interviews?: HrInterview[]
    feedback?: HrInterviewFeedback[]
    offers?: HrOffer[]
  } = {}
): FakeRecruitmentDeps {
  // One shared backing map per table: the opening/applicant repos
  // read the application rows for their counts, the application repo
  // reads the interview/offer rows for its counts, and the interview
  // repo reads the feedback rows. Inserts through any fake land in
  // the shared map, so cross-repo counts stay correct.
  const applicationRows = new Map<string, HrApplication>(
    (initial.applications ?? []).map((r) => [r.id, { ...r }])
  )
  const interviewRows = new Map<string, HrInterview>(
    (initial.interviews ?? []).map((r) => [r.id, { ...r }])
  )
  const offerRows = new Map<string, HrOffer>(
    (initial.offers ?? []).map((r) => [r.id, { ...r }])
  )
  const feedbackRows = new Map<string, HrInterviewFeedback>(
    (initial.feedback ?? []).map((r) => [r.id, { ...r }])
  )

  const jobOpenings = createFakeJobOpeningRepository(
    initial.jobOpenings ?? [],
    applicationRows
  )
  const applicants = createFakeApplicantRepository(
    initial.applicants ?? [],
    applicationRows
  )
  const applicationRepo = createFakeApplicationRepository(
    initial.applications ?? [],
    interviewRows,
    offerRows,
    applicationRows
  )
  const interviewRepo = createFakeInterviewRepository(
    initial.interviews ?? [],
    feedbackRows,
    interviewRows
  )
  const offerRepo = createFakeOfferRepository(
    initial.offers ?? [],
    offerRows
  )

  const permissions = new FakePermissionChecker()
  const activityLog = new FakeActivityLog()
  const modules = new FakeModuleGate()
  const employee = new FakeEmployeePort()
  const position = new FakePositionPort()
  const scope = new FakeScopeResolver()

  const deps: RecruitmentServiceDeps = {
    jobOpenings,
    applicants,
    applications: applicationRepo,
    interviews: interviewRepo,
    offers: offerRepo,
    permissions,
    activityLog,
    modules,
    employee,
    position,
    scope,
  }

  return {
    deps,
    jobOpeningRepository: jobOpenings,
    applicantRepository: applicants,
    applicationRepository: applicationRepo,
    interviewRepository: interviewRepo,
    offerRepository: offerRepo,
    permissions,
    activityLog,
    modules,
    employee,
    position,
    scope,
  }
}

/** A Result the spec can assert on without importing @avuny/utils types. */
export type SpecResult<T, E extends string> = Result<T, E>

import type { Result } from "@avuny/utils"
import type {
  HrFeedbackRequest,
  HrGoal,
  HrReview,
  HrReviewCycle,
  HrReviewRevision,
  HrReviewTemplate,
  NewHrFeedbackRequest,
  NewHrGoal,
  NewHrReview,
  NewHrReviewCycle,
  NewHrReviewRevision,
  NewHrReviewTemplate,
  Tx,
} from "@avuny/db"
import type { EmployeeStatus } from "@avuny/contracts/employee"
import type { PermissionKey } from "@avuny/contracts"
import type {
  FeedbackRequestListFilters,
  FeedbackRequestPatch,
  ReviewListFilters,
  ReviewPatch,
  ReviewRevisionListFilters,
} from "./review.repository.js"
import type {
  GoalListFilters,
  GoalPatch,
} from "./goal.repository.js"
import type {
  ReviewCycleListFilters,
  ReviewCyclePatch,
  ReviewTemplateListFilters,
  ReviewTemplatePatch,
} from "./review-cycle.repository.js"
import type {
  FeedbackRequestStatus,
  GoalStatus,
  ReviewCycleStatus,
  ReviewStatus,
} from "@avuny/contracts/performance"
import type {
  ActivityLog,
  ActivityLogEntry,
  Clock,
  EmployeePort,
  FeedbackRequestRepository,
  GoalRepository,
  ModuleGate,
  PerformanceScope,
  PerformanceScopeResolver,
  PerformanceServiceDeps,
  PerformanceSettingsPort,
  PermissionChecker,
  ReviewCycleRepository,
  ReviewRepository,
  ReviewRevisionRepository,
  ReviewTemplateRepository,
} from "./performance.types.js"

export const PERFORMANCE_TEST_NOW = new Date("2026-01-01T00:00:00Z")

/** Scope helper: an undefined allow-list matches everything. */
function scopeMatches(allowed: string[] | undefined, value: string): boolean {
  return !allowed || allowed.includes(value)
}

/* ------------------------------------------------------------- row makers */

export function makeGoalRow(overrides: Partial<HrGoal> = {}): HrGoal {
  return {
    id: "goal-1",
    orgId: "org-1",
    employeeId: "employee-1",
    cycleId: null,
    title: "Ship the onboarding flow",
    target: null,
    weightBps: 5000,
    dueDate: null,
    progress: 0,
    status: "DRAFT",
    createdBy: "user-1",
    createdAt: PERFORMANCE_TEST_NOW,
    updatedAt: PERFORMANCE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeReviewCycleRow(
  overrides: Partial<HrReviewCycle> = {}
): HrReviewCycle {
  return {
    id: "cycle-1",
    orgId: "org-1",
    name: "H1 2026",
    periodStart: "2026-01-01",
    periodEnd: "2026-06-30",
    status: "DRAFT",
    templateId: null,
    createdBy: "user-1",
    createdAt: PERFORMANCE_TEST_NOW,
    updatedAt: PERFORMANCE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeReviewTemplateRow(
  overrides: Partial<HrReviewTemplate> = {}
): HrReviewTemplate {
  return {
    id: "template-1",
    orgId: "org-1",
    cycleId: "cycle-1",
    name: "Annual review",
    sections: [
      { key: "impact", title: "Impact", description: null, sortOrder: 0 },
    ],
    ratingScale: {
      min: 1,
      max: 5,
      labels: [{ value: 1, label: "Needs improvement" }],
    },
    isActive: true,
    createdBy: "user-1",
    createdAt: PERFORMANCE_TEST_NOW,
    updatedAt: PERFORMANCE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeReviewRow(overrides: Partial<HrReview> = {}): HrReview {
  return {
    id: "review-1",
    orgId: "org-1",
    cycleId: "cycle-1",
    employeeId: "employee-1",
    templateId: "template-1",
    status: "DRAFT",
    selfSections: [],
    managerSections: [],
    ratingScale: null,
    finalRating: null,
    submittedAt: null,
    reviewedAt: null,
    closedAt: null,
    createdBy: "user-1",
    createdAt: PERFORMANCE_TEST_NOW,
    updatedAt: PERFORMANCE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeFeedbackRequestRow(
  overrides: Partial<HrFeedbackRequest> = {}
): HrFeedbackRequest {
  return {
    id: "feedback-1",
    orgId: "org-1",
    reviewId: "review-1",
    respondentId: "employee-2",
    isAnonymous: true,
    status: "INVITED",
    response: null,
    submittedAt: null,
    createdBy: "user-1",
    createdAt: PERFORMANCE_TEST_NOW,
    updatedAt: PERFORMANCE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeReviewRevisionRow(
  overrides: Partial<HrReviewRevision> = {}
): HrReviewRevision {
  return {
    id: "revision-1",
    orgId: "org-1",
    reviewId: "review-1",
    changedField: "final_rating",
    oldValue: "3",
    newValue: "4",
    reason: "Manager corrected the rating after calibration",
    createdBy: "user-1",
    createdAt: PERFORMANCE_TEST_NOW,
    updatedAt: PERFORMANCE_TEST_NOW,
    ...overrides,
  }
}

/* ---------------------------------------------------------- fake goal repo */

export function createFakeGoalRepository(
  initial: HrGoal[] = []
): GoalRepository & { rows: Map<string, HrGoal> } {
  const rows = new Map<string, HrGoal>(initial.map((r) => [r.id, { ...r }]))
  let seq = initial.length + 1

  const alive = (orgId: string): HrGoal[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const repo: GoalRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrGoal, "orgId">,
      _tx?: Tx
    ): Promise<HrGoal> {
      const row: HrGoal = {
        id: `goal-${seq++}`,
        orgId,
        employeeId: values.employeeId,
        cycleId: values.cycleId ?? null,
        title: values.title,
        target: values.target ?? null,
        weightBps: values.weightBps ?? 0,
        dueDate: values.dueDate ?? null,
        progress: values.progress ?? 0,
        status: values.status ?? "DRAFT",
        createdBy: values.createdBy,
        createdAt: PERFORMANCE_TEST_NOW,
        updatedAt: PERFORMANCE_TEST_NOW,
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
    ): Promise<HrGoal | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async list(
      orgId: string,
      filters: GoalListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrGoal[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = alive(orgId)
        .filter((r) => !filters.employeeId || r.employeeId === filters.employeeId)
        .filter((r) => !filters.cycleId || r.cycleId === filters.cycleId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter(
          (r) =>
            !q ||
            [r.title, r.target].some((v) => v?.toLowerCase().includes(q))
        )
        .filter((r) => scopeMatches(filters.employeeIds, r.employeeId))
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
      patch: GoalPatch,
      _tx?: Tx
    ): Promise<HrGoal | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrGoal = {
        ...row,
        ...patch,
        updatedAt: PERFORMANCE_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrGoal | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrGoal = {
        ...row,
        deletedAt: PERFORMANCE_TEST_NOW,
        updatedAt: PERFORMANCE_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async countByStatuses(
      orgId: string,
      statuses: readonly GoalStatus[],
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId).filter((r) =>
        (statuses as readonly string[]).includes(r.status)
      ).length
    },

    async sumWeightsByEmployeeAndCycle(
      orgId: string,
      employeeId: string,
      cycleId: string,
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId)
        .filter(
          (r) =>
            r.employeeId === employeeId &&
            r.cycleId === cycleId &&
            r.status !== "CANCELLED"
        )
        .reduce((sum, r) => sum + r.weightBps, 0)
    },
  }
  return Object.assign(repo, { rows })
}

/* --------------------------------------------------------- fake cycle repo */

export function createFakeReviewCycleRepository(
  initial: HrReviewCycle[] = []
): ReviewCycleRepository & { rows: Map<string, HrReviewCycle> } {
  const rows = new Map<string, HrReviewCycle>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const alive = (orgId: string): HrReviewCycle[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const repo: ReviewCycleRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrReviewCycle, "orgId">,
      _tx?: Tx
    ): Promise<HrReviewCycle> {
      const row: HrReviewCycle = {
        id: `cycle-${seq++}`,
        orgId,
        name: values.name,
        periodStart: values.periodStart,
        periodEnd: values.periodEnd,
        status: values.status ?? "DRAFT",
        templateId: values.templateId ?? null,
        createdBy: values.createdBy,
        createdAt: PERFORMANCE_TEST_NOW,
        updatedAt: PERFORMANCE_TEST_NOW,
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
    ): Promise<HrReviewCycle | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async list(
      orgId: string,
      filters: ReviewCycleListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrReviewCycle[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = alive(orgId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter((r) => !q || r.name.toLowerCase().includes(q))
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
      patch: ReviewCyclePatch,
      _tx?: Tx
    ): Promise<HrReviewCycle | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrReviewCycle = {
        ...row,
        ...patch,
        updatedAt: PERFORMANCE_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrReviewCycle | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrReviewCycle = {
        ...row,
        deletedAt: PERFORMANCE_TEST_NOW,
        updatedAt: PERFORMANCE_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async countByStatuses(
      orgId: string,
      statuses: readonly ReviewCycleStatus[],
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId).filter((r) =>
        (statuses as readonly string[]).includes(r.status)
      ).length
    },
  }
  return Object.assign(repo, { rows })
}

/* ------------------------------------------------------ fake template repo */

export function createFakeReviewTemplateRepository(
  initial: HrReviewTemplate[] = []
): ReviewTemplateRepository & { rows: Map<string, HrReviewTemplate> } {
  const rows = new Map<string, HrReviewTemplate>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const alive = (orgId: string): HrReviewTemplate[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const repo: ReviewTemplateRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrReviewTemplate, "orgId">,
      _tx?: Tx
    ): Promise<HrReviewTemplate> {
      const row: HrReviewTemplate = {
        id: `template-${seq++}`,
        orgId,
        cycleId: values.cycleId,
        name: values.name,
        sections: values.sections,
        ratingScale: values.ratingScale,
        isActive: values.isActive ?? true,
        createdBy: values.createdBy,
        createdAt: PERFORMANCE_TEST_NOW,
        updatedAt: PERFORMANCE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      rows.set(row.id, row)
      return { ...row }
    },

    async findById(
      orgId: string,
      cycleId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrReviewTemplate | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.cycleId !== cycleId ||
        row.deletedAt !== null
      )
        return null
      return { ...row }
    },

    async findByIdAnyCycle(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrReviewTemplate | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async list(
      orgId: string,
      cycleId: string,
      filters: ReviewTemplateListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrReviewTemplate[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = alive(orgId)
        .filter((r) => r.cycleId === cycleId)
        .filter((r) => !q || r.name.toLowerCase().includes(q))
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
      cycleId: string,
      id: string,
      patch: ReviewTemplatePatch,
      _tx?: Tx
    ): Promise<HrReviewTemplate | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.cycleId !== cycleId ||
        row.deletedAt !== null
      )
        return null
      const updated: HrReviewTemplate = {
        ...row,
        ...patch,
        updatedAt: PERFORMANCE_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      cycleId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrReviewTemplate | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.cycleId !== cycleId ||
        row.deletedAt !== null
      )
        return null
      const updated: HrReviewTemplate = {
        ...row,
        deletedAt: PERFORMANCE_TEST_NOW,
        updatedAt: PERFORMANCE_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async countByCycle(
      orgId: string,
      cycleId: string,
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId).filter((r) => r.cycleId === cycleId).length
    },
  }
  return Object.assign(repo, { rows })
}

/* -------------------------------------------------------- fake review repo */

export function createFakeReviewRepository(
  initial: HrReview[] = []
): ReviewRepository & { rows: Map<string, HrReview> } {
  const rows = new Map<string, HrReview>(initial.map((r) => [r.id, { ...r }]))
  let seq = initial.length + 1

  const alive = (orgId: string): HrReview[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const repo: ReviewRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrReview, "orgId">,
      _tx?: Tx
    ): Promise<HrReview> {
      const row: HrReview = {
        id: `review-${seq++}`,
        orgId,
        cycleId: values.cycleId,
        employeeId: values.employeeId,
        templateId: values.templateId ?? null,
        status: values.status ?? "DRAFT",
        selfSections: values.selfSections,
        managerSections: values.managerSections,
        ratingScale: values.ratingScale ?? null,
        finalRating: values.finalRating ?? null,
        submittedAt: values.submittedAt ?? null,
        reviewedAt: values.reviewedAt ?? null,
        closedAt: values.closedAt ?? null,
        createdBy: values.createdBy,
        createdAt: PERFORMANCE_TEST_NOW,
        updatedAt: PERFORMANCE_TEST_NOW,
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
    ): Promise<HrReview | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async list(
      orgId: string,
      filters: ReviewListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrReview[]; total: number }> {
      const filtered = alive(orgId)
        .filter((r) => !filters.cycleId || r.cycleId === filters.cycleId)
        .filter((r) => !filters.employeeId || r.employeeId === filters.employeeId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter((r) => scopeMatches(filters.employeeIds, r.employeeId))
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
      patch: ReviewPatch,
      _tx?: Tx
    ): Promise<HrReview | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrReview = {
        ...row,
        ...patch,
        updatedAt: PERFORMANCE_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrReview | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrReview = {
        ...row,
        deletedAt: PERFORMANCE_TEST_NOW,
        updatedAt: PERFORMANCE_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async countByStatuses(
      orgId: string,
      statuses: readonly ReviewStatus[],
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId).filter((r) =>
        (statuses as readonly string[]).includes(r.status)
      ).length
    },

    async countByCycle(
      orgId: string,
      cycleId: string,
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId).filter((r) => r.cycleId === cycleId).length
    },

    async countByCycleMany(
      orgId: string,
      cycleIds: string[],
      _tx?: Tx
    ): Promise<Map<string, number>> {
      const counts = new Map<string, number>()
      for (const row of alive(orgId)) {
        if (!cycleIds.includes(row.cycleId)) continue
        counts.set(row.cycleId, (counts.get(row.cycleId) ?? 0) + 1)
      }
      return counts
    },

    async countNonClosedByCycle(
      orgId: string,
      cycleId: string,
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId).filter(
        (r) => r.cycleId === cycleId && r.status !== "CLOSED"
      ).length
    },

    async countByTemplate(
      orgId: string,
      templateId: string,
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId).filter((r) => r.templateId === templateId).length
    },
  }
  return Object.assign(repo, { rows })
}

/* ------------------------------------------------------- fake feedback repo */

export function createFakeFeedbackRequestRepository(
  initial: HrFeedbackRequest[] = []
): FeedbackRequestRepository & { rows: Map<string, HrFeedbackRequest> } {
  const rows = new Map<string, HrFeedbackRequest>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const alive = (orgId: string): HrFeedbackRequest[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const repo: FeedbackRequestRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrFeedbackRequest, "orgId">,
      _tx?: Tx
    ): Promise<HrFeedbackRequest> {
      const row: HrFeedbackRequest = {
        id: `feedback-${seq++}`,
        orgId,
        reviewId: values.reviewId,
        respondentId: values.respondentId,
        isAnonymous: values.isAnonymous ?? true,
        status: values.status ?? "INVITED",
        response: values.response ?? null,
        submittedAt: values.submittedAt ?? null,
        createdBy: values.createdBy,
        createdAt: PERFORMANCE_TEST_NOW,
        updatedAt: PERFORMANCE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      rows.set(row.id, row)
      return { ...row }
    },

    async findById(
      orgId: string,
      reviewId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrFeedbackRequest | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.reviewId !== reviewId ||
        row.deletedAt !== null
      )
        return null
      return { ...row }
    },

    async list(
      orgId: string,
      reviewId: string,
      filters: FeedbackRequestListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrFeedbackRequest[]; total: number }> {
      const filtered = alive(orgId)
        .filter((r) => r.reviewId === reviewId)
        .filter((r) => !filters.status || r.status === filters.status)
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
      reviewId: string,
      id: string,
      patch: FeedbackRequestPatch,
      _tx?: Tx
    ): Promise<HrFeedbackRequest | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.reviewId !== reviewId ||
        row.deletedAt !== null
      )
        return null
      const updated: HrFeedbackRequest = {
        ...row,
        ...patch,
        updatedAt: PERFORMANCE_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      reviewId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrFeedbackRequest | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.reviewId !== reviewId ||
        row.deletedAt !== null
      )
        return null
      const updated: HrFeedbackRequest = {
        ...row,
        deletedAt: PERFORMANCE_TEST_NOW,
        updatedAt: PERFORMANCE_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async countByStatuses(
      orgId: string,
      statuses: readonly FeedbackRequestStatus[],
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId).filter((r) =>
        (statuses as readonly string[]).includes(r.status)
      ).length
    },

    async countSubmittedAnonymous(
      orgId: string,
      reviewId: string,
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId).filter(
        (r) =>
          r.reviewId === reviewId &&
          r.isAnonymous &&
          r.status === "SUBMITTED"
      ).length
    },
  }
  return Object.assign(repo, { rows })
}

/* ------------------------------------------------------- fake revision repo */

export function createFakeReviewRevisionRepository(
  initial: HrReviewRevision[] = []
): ReviewRevisionRepository & { rows: Map<string, HrReviewRevision> } {
  const rows = new Map<string, HrReviewRevision>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const repo: ReviewRevisionRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insertRevision(
      orgId: string,
      values: Omit<NewHrReviewRevision, "orgId">,
      _tx?: Tx
    ): Promise<HrReviewRevision> {
      const row: HrReviewRevision = {
        id: `revision-${seq++}`,
        orgId,
        reviewId: values.reviewId,
        changedField: values.changedField,
        oldValue: values.oldValue ?? null,
        newValue: values.newValue ?? null,
        reason: values.reason,
        createdBy: values.createdBy,
        createdAt: PERFORMANCE_TEST_NOW,
        updatedAt: PERFORMANCE_TEST_NOW,
      }
      rows.set(row.id, row)
      return { ...row }
    },

    async listRevisions(
      orgId: string,
      reviewId: string,
      filters: ReviewRevisionListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrReviewRevision[]; total: number }> {
      const filtered = [...rows.values()]
        .filter((r) => r.orgId === orgId && r.reviewId === reviewId)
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
  }
  return Object.assign(repo, { rows })
}

/* ------------------------------------------------------------------ ports */

export class FakeActivityLog implements ActivityLog {
  entries: ActivityLogEntry[] = []

  async log(entry: ActivityLogEntry): Promise<void> {
    this.entries.push({ ...entry })
  }
}

/**
 * Grants that a blanket `setAllow(true)` never covers. The `read_all`
 * grant widens what an actor may see (D-PERF-9), so a spec actor holds
 * it only when the test allows it explicitly — otherwise every
 * `setAllow(true)` actor would silently hold it and the scope tests
 * could never fail.
 */
const SENSITIVE_KEYS: ReadonlySet<string> = new Set([
  "read_all:hr-review",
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
    hr_performance: "enabled",
  }

  constructor(
    initial: Partial<Record<string, "enabled" | "disabled" | "locked">> = {}
  ) {
    this.states = { hr_performance: "enabled", ...initial }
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

export interface FakeEmployee {
  id: string
  orgId: string
  status: EmployeeStatus
  userId: string | null
  /** The employee's manager (direct-reports scope resolves from this). */
  managerId?: string | null
  /** Display-name parts; both present => the port resolves a name. */
  firstNameEn?: string
  lastNameEn?: string
}

export class FakeEmployeePort implements EmployeePort {
  /** Employees the port knows, keyed by id. */
  employees = new Map<string, FakeEmployee>()

  addEmployee(employee: FakeEmployee): this {
    this.employees.set(employee.id, { ...employee })
    return this
  }

  async findEmployee(
    orgId: string,
    employeeId: string
  ): Promise<{ id: string; status: EmployeeStatus } | null> {
    const row = this.employees.get(employeeId)
    if (!row || row.orgId !== orgId) return null
    return { id: row.id, status: row.status }
  }

  async findEmployeeByUserId(
    orgId: string,
    userId: string
  ): Promise<{ id: string; status: EmployeeStatus } | null> {
    const row = [...this.employees.values()].find(
      (e) => e.orgId === orgId && e.userId === userId
    )
    if (!row) return null
    return { id: row.id, status: row.status }
  }

  async findEmployeeNames(
    orgId: string,
    employeeIds: readonly string[]
  ): Promise<Map<string, string>> {
    const names = new Map<string, string>()
    for (const id of employeeIds) {
      const row = this.employees.get(id)
      if (!row || row.orgId !== orgId) continue
      if (row.firstNameEn === undefined || row.lastNameEn === undefined)
        continue
      names.set(id, `${row.firstNameEn} ${row.lastNameEn}`)
    }
    return names
  }

  async findDirectReportIds(
    orgId: string,
    managerEmployeeId: string
  ): Promise<string[]> {
    return [...this.employees.values()]
      .filter(
        (e) => e.orgId === orgId && e.managerId === managerEmployeeId
      )
      .map((e) => e.id)
  }
}

export class FakeSettingsPort implements PerformanceSettingsPort {
  /** The R3 minimum-responder count; null = unset (never shown). */
  minResponders: number | null = null

  setMinResponders(value: number | null): this {
    this.minResponders = value
    return this
  }

  async getAnonymousFeedbackMinResponders(
    _orgId: string
  ): Promise<number | null> {
    return this.minResponders
  }
}

export class FakeScopeResolver implements PerformanceScopeResolver {
  scope: PerformanceScope = "all"
  employeeId: string | null = null

  async resolve(
    _actorId: string,
    _orgId: string
  ): Promise<{
    scope: PerformanceScope
    employeeId: string | null
  }> {
    return {
      scope: this.scope,
      employeeId: this.employeeId,
    }
  }
}

export class FakeClock implements Clock {
  nowValue: Date = PERFORMANCE_TEST_NOW

  setNow(now: Date): this {
    this.nowValue = now
    return this
  }

  now(): Date {
    return this.nowValue
  }
}

/* ------------------------------------------------------- deps for the spec */

export interface FakePerformanceDeps {
  deps: PerformanceServiceDeps
  goalRepository: ReturnType<typeof createFakeGoalRepository>
  cycleRepository: ReturnType<typeof createFakeReviewCycleRepository>
  templateRepository: ReturnType<typeof createFakeReviewTemplateRepository>
  reviewRepository: ReturnType<typeof createFakeReviewRepository>
  feedbackRepository: ReturnType<typeof createFakeFeedbackRequestRepository>
  revisionRepository: ReturnType<typeof createFakeReviewRevisionRepository>
  permissions: FakePermissionChecker
  activityLog: FakeActivityLog
  modules: FakeModuleGate
  employee: FakeEmployeePort
  settings: FakeSettingsPort
  scope: FakeScopeResolver
  clock: FakeClock
}

export function createFakePerformanceDeps(
  initial: {
    goals?: HrGoal[]
    cycles?: HrReviewCycle[]
    templates?: HrReviewTemplate[]
    reviews?: HrReview[]
    feedback?: HrFeedbackRequest[]
    revisions?: HrReviewRevision[]
  } = {}
): FakePerformanceDeps {
  const goals = createFakeGoalRepository(initial.goals ?? [])
  const cycles = createFakeReviewCycleRepository(initial.cycles ?? [])
  const templates = createFakeReviewTemplateRepository(
    initial.templates ?? []
  )
  const reviews = createFakeReviewRepository(initial.reviews ?? [])
  const feedback = createFakeFeedbackRequestRepository(
    initial.feedback ?? []
  )
  const revisions = createFakeReviewRevisionRepository(
    initial.revisions ?? []
  )

  const permissions = new FakePermissionChecker()
  const activityLog = new FakeActivityLog()
  const modules = new FakeModuleGate()
  const employee = new FakeEmployeePort()
  const settings = new FakeSettingsPort()
  const scope = new FakeScopeResolver()
  const clock = new FakeClock()

  const deps: PerformanceServiceDeps = {
    goals,
    cycles,
    templates,
    reviews,
    feedback,
    revisions,
    permissions,
    activityLog,
    modules,
    employee,
    settings,
    scope,
    clock,
  }

  return {
    deps,
    goalRepository: goals,
    cycleRepository: cycles,
    templateRepository: templates,
    reviewRepository: reviews,
    feedbackRepository: feedback,
    revisionRepository: revisions,
    permissions,
    activityLog,
    modules,
    employee,
    settings,
    scope,
    clock,
  }
}

/** A Result the spec can assert on without importing @avuny/utils types. */
export type SpecResult<T, E extends string> = Result<T, E>

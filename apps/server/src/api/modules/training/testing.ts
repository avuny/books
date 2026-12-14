import type { Result } from "@avuny/utils"
import type {
  HrCertification,
  HrCertificationReminder,
  HrCourse,
  HrEnrollment,
  HrTrainingSession,
  NewHrCertification,
  NewHrCertificationReminder,
  NewHrCourse,
  NewHrEnrollment,
  NewHrTrainingSession,
  Tx,
} from "@avuny/db"
import type { EmployeeStatus } from "@avuny/contracts/employee"
import type { PermissionKey } from "@avuny/contracts"
import {
  ENROLLMENT_ACTIVE_STATUSES,
  ENROLLMENT_SEAT_CONSUMING_STATUSES,
  TRAINING_SESSION_BLOCKING_STATUSES,
} from "@avuny/contracts/training"
import type {
  CourseListFilters,
  CoursePatch,
} from "./course.repository.js"
import type {
  TrainingSessionListFilters,
  TrainingSessionPatch,
} from "./session.repository.js"
import type {
  EnrollmentListFilters,
  EnrollmentPatch,
} from "./enrollment.repository.js"
import type {
  CertificationListFilters,
  CertificationPatch,
  CertificationReminderListFilters,
} from "./certification.repository.js"
import type {
  ActivityLog,
  ActivityLogEntry,
  CertificationReminderRepository,
  CertificationRepository,
  Clock,
  CourseRepository,
  EmployeePort,
  EnrollmentRepository,
  ModuleGate,
  OrganizationPort,
  PermissionChecker,
  TrainingScope,
  TrainingScopeResolver,
  TrainingServiceDeps,
  TrainingSessionRepository,
  TrainingSettingsPort,
} from "./training.types.js"

export const TRAINING_TEST_NOW = new Date("2026-01-01T00:00:00Z")

/** Scope helper: an undefined allow-list matches everything. */
function scopeMatches(allowed: string[] | undefined, value: string): boolean {
  return !allowed || allowed.includes(value)
}

function pageOf<T>(
  rows: T[],
  filters: { page: number; pageSize: number }
): { rows: T[]; total: number } {
  const total = rows.length
  return {
    rows: rows.slice(
      (filters.page - 1) * filters.pageSize,
      filters.page * filters.pageSize
    ),
    total,
  }
}

/* ------------------------------------------------------------- row makers */

export function makeCourseRow(overrides: Partial<HrCourse> = {}): HrCourse {
  return {
    id: "course-1",
    orgId: "org-1",
    code: "SAFETY-101",
    nameEn: "Workplace safety",
    nameAr: "سلامة مكان العمل",
    descriptionEn: null,
    descriptionAr: null,
    durationMinutes: 120,
    providerName: null,
    mandatory: false,
    validityMonths: 12,
    status: "ACTIVE",
    createdBy: "user-1",
    createdAt: TRAINING_TEST_NOW,
    updatedAt: TRAINING_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeTrainingSessionRow(
  overrides: Partial<HrTrainingSession> = {}
): HrTrainingSession {
  return {
    id: "session-1",
    orgId: "org-1",
    courseId: "course-1",
    titleEn: null,
    titleAr: null,
    startsAt: new Date("2026-02-01T09:00:00Z"),
    endsAt: new Date("2026-02-01T11:00:00Z"),
    location: null,
    capacity: 10,
    trainerEmployeeId: null,
    trainerName: null,
    status: "SCHEDULED",
    createdBy: "user-1",
    createdAt: TRAINING_TEST_NOW,
    updatedAt: TRAINING_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeEnrollmentRow(
  overrides: Partial<HrEnrollment> = {}
): HrEnrollment {
  return {
    id: "enrollment-1",
    orgId: "org-1",
    sessionId: "session-1",
    employeeId: "employee-1",
    status: "ENROLLED",
    result: null,
    notes: null,
    createdBy: "user-1",
    createdAt: TRAINING_TEST_NOW,
    updatedAt: TRAINING_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeCertificationRow(
  overrides: Partial<HrCertification> = {}
): HrCertification {
  return {
    id: "certification-1",
    orgId: "org-1",
    employeeId: "employee-1",
    courseId: "course-1",
    nameEn: "Workplace safety",
    nameAr: "سلامة مكان العمل",
    certificateNumber: null,
    issuedOn: "2026-01-01",
    expiresOn: "2027-01-01",
    revokedAt: null,
    revokedReason: null,
    createdBy: "user-1",
    createdAt: TRAINING_TEST_NOW,
    updatedAt: TRAINING_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeCertificationReminderRow(
  overrides: Partial<HrCertificationReminder> = {}
): HrCertificationReminder {
  return {
    id: "reminder-1",
    orgId: "org-1",
    certificationId: "certification-1",
    employeeId: "employee-1",
    leadDays: 30,
    expiresOn: "2027-01-01",
    status: "PENDING",
    notifiedAt: TRAINING_TEST_NOW,
    createdBy: "user-1",
    createdAt: TRAINING_TEST_NOW,
    updatedAt: TRAINING_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

/* ---------------------------------------------------------- fake course repo */

export function createFakeCourseRepository(
  initial: HrCourse[] = []
): CourseRepository & { rows: Map<string, HrCourse> } {
  const rows = new Map<string, HrCourse>(initial.map((r) => [r.id, { ...r }]))
  let seq = initial.length + 1

  const alive = (orgId: string): HrCourse[] =>
    [...rows.values()].filter((r) => r.orgId === orgId && r.deletedAt === null)

  const repo: CourseRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrCourse, "orgId">,
      _tx?: Tx
    ): Promise<HrCourse> {
      const row: HrCourse = {
        id: `course-${seq++}`,
        orgId,
        code: values.code,
        nameEn: values.nameEn,
        nameAr: values.nameAr,
        descriptionEn: values.descriptionEn ?? null,
        descriptionAr: values.descriptionAr ?? null,
        durationMinutes: values.durationMinutes,
        providerName: values.providerName ?? null,
        mandatory: values.mandatory ?? false,
        validityMonths: values.validityMonths ?? null,
        status: values.status ?? "ACTIVE",
        createdBy: values.createdBy,
        createdAt: TRAINING_TEST_NOW,
        updatedAt: TRAINING_TEST_NOW,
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
    ): Promise<HrCourse | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findByIds(
      orgId: string,
      ids: readonly string[],
      _tx?: Tx
    ): Promise<HrCourse[]> {
      return alive(orgId)
        .filter((r) => ids.includes(r.id))
        .map((r) => ({ ...r }))
    },

    async findByCode(
      orgId: string,
      code: string,
      _tx?: Tx
    ): Promise<HrCourse | null> {
      const row = alive(orgId).find(
        (r) => r.code.toLowerCase() === code.toLowerCase()
      )
      return row ? { ...row } : null
    },

    async list(
      orgId: string,
      filters: CourseListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrCourse[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = alive(orgId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter(
          (r) =>
            filters.mandatory === undefined || r.mandatory === filters.mandatory
        )
        .filter(
          (r) =>
            !q ||
            [r.code, r.nameEn, r.nameAr].some((v) =>
              v.toLowerCase().includes(q)
            )
        )
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const { rows: page, total } = pageOf(filtered, filters)
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async listMandatoryActive(
      orgId: string,
      _tx?: Tx
    ): Promise<HrCourse[]> {
      return alive(orgId)
        .filter((r) => r.mandatory && r.status === "ACTIVE")
        .sort((a, b) => a.code.localeCompare(b.code) || a.id.localeCompare(b.id))
        .map((r) => ({ ...r }))
    },

    async update(
      orgId: string,
      id: string,
      patch: CoursePatch,
      _tx?: Tx
    ): Promise<HrCourse | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrCourse = {
        ...row,
        ...patch,
        updatedAt: TRAINING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrCourse | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrCourse = {
        ...row,
        deletedAt: TRAINING_TEST_NOW,
        updatedAt: TRAINING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },
  }
  return Object.assign(repo, { rows })
}

/* --------------------------------------------------------- fake session repo */

export function createFakeTrainingSessionRepository(
  initial: HrTrainingSession[] = []
): TrainingSessionRepository & { rows: Map<string, HrTrainingSession> } {
  const rows = new Map<string, HrTrainingSession>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const alive = (orgId: string): HrTrainingSession[] =>
    [...rows.values()].filter((r) => r.orgId === orgId && r.deletedAt === null)

  const repo: TrainingSessionRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrTrainingSession, "orgId">,
      _tx?: Tx
    ): Promise<HrTrainingSession> {
      const row: HrTrainingSession = {
        id: `session-${seq++}`,
        orgId,
        courseId: values.courseId,
        titleEn: values.titleEn ?? null,
        titleAr: values.titleAr ?? null,
        startsAt: values.startsAt,
        endsAt: values.endsAt,
        location: values.location ?? null,
        capacity: values.capacity,
        trainerEmployeeId: values.trainerEmployeeId ?? null,
        trainerName: values.trainerName ?? null,
        status: values.status ?? "DRAFT",
        createdBy: values.createdBy,
        createdAt: TRAINING_TEST_NOW,
        updatedAt: TRAINING_TEST_NOW,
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
    ): Promise<HrTrainingSession | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findByIds(
      orgId: string,
      ids: readonly string[],
      _tx?: Tx
    ): Promise<HrTrainingSession[]> {
      return alive(orgId)
        .filter((r) => ids.includes(r.id))
        .map((r) => ({ ...r }))
    },

    async list(
      orgId: string,
      filters: TrainingSessionListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrTrainingSession[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = alive(orgId)
        .filter((r) => !filters.courseId || r.courseId === filters.courseId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter(
          (r) =>
            !q ||
            [r.titleEn, r.titleAr, r.location, r.trainerName].some((v) =>
              v?.toLowerCase().includes(q)
            )
        )
        .sort(
          (a, b) =>
            b.startsAt.getTime() - a.startsAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const { rows: page, total } = pageOf(filtered, filters)
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async update(
      orgId: string,
      id: string,
      patch: TrainingSessionPatch,
      _tx?: Tx
    ): Promise<HrTrainingSession | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrTrainingSession = {
        ...row,
        ...patch,
        updatedAt: TRAINING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrTrainingSession | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrTrainingSession = {
        ...row,
        deletedAt: TRAINING_TEST_NOW,
        updatedAt: TRAINING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async countByCourseIds(
      orgId: string,
      courseIds: readonly string[],
      _tx?: Tx
    ): Promise<Map<string, number>> {
      const counts = new Map<string, number>()
      for (const row of alive(orgId)) {
        if (!courseIds.includes(row.courseId)) continue
        counts.set(row.courseId, (counts.get(row.courseId) ?? 0) + 1)
      }
      return counts
    },

    async countFutureBlocking(
      orgId: string,
      now: Date,
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId).filter(
        (r) =>
          (TRAINING_SESSION_BLOCKING_STATUSES as readonly string[]).includes(
            r.status
          ) && r.startsAt.getTime() > now.getTime()
      ).length
    },
  }
  return Object.assign(repo, { rows })
}

/* ------------------------------------------------------ fake enrollment repo */

export function createFakeEnrollmentRepository(
  initial: HrEnrollment[] = [],
  sessions?: Map<string, HrTrainingSession>
): EnrollmentRepository & { rows: Map<string, HrEnrollment> } {
  const rows = new Map<string, HrEnrollment>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const alive = (orgId: string): HrEnrollment[] =>
    [...rows.values()].filter((r) => r.orgId === orgId && r.deletedAt === null)

  const repo: EnrollmentRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrEnrollment, "orgId">,
      _tx?: Tx
    ): Promise<HrEnrollment> {
      const row: HrEnrollment = {
        id: `enrollment-${seq++}`,
        orgId,
        sessionId: values.sessionId,
        employeeId: values.employeeId,
        status: values.status ?? "ENROLLED",
        result: values.result ?? null,
        notes: values.notes ?? null,
        createdBy: values.createdBy,
        createdAt: TRAINING_TEST_NOW,
        updatedAt: TRAINING_TEST_NOW,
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
    ): Promise<HrEnrollment | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async list(
      orgId: string,
      filters: EnrollmentListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrEnrollment[]; total: number }> {
      const filtered = alive(orgId)
        .filter((r) => !filters.sessionId || r.sessionId === filters.sessionId)
        .filter(
          (r) => !filters.employeeId || r.employeeId === filters.employeeId
        )
        .filter((r) => !filters.status || r.status === filters.status)
        .filter((r) => scopeMatches(filters.employeeIds, r.employeeId))
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const { rows: page, total } = pageOf(filtered, filters)
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async update(
      orgId: string,
      id: string,
      patch: EnrollmentPatch,
      _tx?: Tx
    ): Promise<HrEnrollment | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrEnrollment = {
        ...row,
        ...patch,
        updatedAt: TRAINING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrEnrollment | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrEnrollment = {
        ...row,
        deletedAt: TRAINING_TEST_NOW,
        updatedAt: TRAINING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async countSeatConsuming(
      orgId: string,
      sessionId: string,
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId).filter(
        (r) =>
          r.sessionId === sessionId &&
          (ENROLLMENT_SEAT_CONSUMING_STATUSES as readonly string[]).includes(
            r.status
          )
      ).length
    },

    async countSeatConsumingBySessionIds(
      orgId: string,
      sessionIds: readonly string[],
      _tx?: Tx
    ): Promise<Map<string, number>> {
      const counts = new Map<string, number>()
      for (const row of alive(orgId)) {
        if (!sessionIds.includes(row.sessionId)) continue
        if (
          !(ENROLLMENT_SEAT_CONSUMING_STATUSES as readonly string[]).includes(
            row.status
          )
        ) {
          continue
        }
        counts.set(row.sessionId, (counts.get(row.sessionId) ?? 0) + 1)
      }
      return counts
    },

    async findActiveDuplicate(
      orgId: string,
      sessionId: string,
      employeeId: string,
      _tx?: Tx
    ): Promise<HrEnrollment | null> {
      const row = alive(orgId).find(
        (r) =>
          r.sessionId === sessionId &&
          r.employeeId === employeeId &&
          (ENROLLMENT_ACTIVE_STATUSES as readonly string[]).includes(r.status)
      )
      return row ? { ...row } : null
    },

    async countBySession(
      orgId: string,
      sessionId: string,
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId).filter((r) => r.sessionId === sessionId).length
    },

    async countEnrolledOnFutureSessions(
      orgId: string,
      now: Date,
      _tx?: Tx
    ): Promise<number> {
      // The fake joins against the session rows map the deps factory
      // shares in; without it no session is known-future.
      if (!sessions) return 0
      return alive(orgId).filter((r) => {
        if (r.status !== "ENROLLED") return false
        const session = sessions.get(r.sessionId)
        return (
          session !== undefined &&
          session.orgId === orgId &&
          session.deletedAt === null &&
          session.startsAt.getTime() > now.getTime()
        )
      }).length
    },
  }
  return Object.assign(repo, { rows })
}

/* --------------------------------------------------- fake certification repo */

export function createFakeCertificationRepository(
  initial: HrCertification[] = []
): CertificationRepository & {
  rows: Map<string, HrCertification>
  /** Attachment counts by certification id (delete-guard fake). */
  attachmentCounts: Map<string, number>
} {
  const rows = new Map<string, HrCertification>(
    initial.map((r) => [r.id, { ...r }])
  )
  const attachmentCounts = new Map<string, number>()
  let seq = initial.length + 1

  const alive = (orgId: string): HrCertification[] =>
    [...rows.values()].filter((r) => r.orgId === orgId && r.deletedAt === null)

  const repo: CertificationRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrCertification, "orgId">,
      _tx?: Tx
    ): Promise<HrCertification> {
      const row: HrCertification = {
        id: `certification-${seq++}`,
        orgId,
        employeeId: values.employeeId,
        courseId: values.courseId ?? null,
        nameEn: values.nameEn ?? null,
        nameAr: values.nameAr ?? null,
        certificateNumber: values.certificateNumber ?? null,
        issuedOn: values.issuedOn,
        expiresOn: values.expiresOn ?? null,
        revokedAt: values.revokedAt ?? null,
        revokedReason: values.revokedReason ?? null,
        createdBy: values.createdBy,
        createdAt: TRAINING_TEST_NOW,
        updatedAt: TRAINING_TEST_NOW,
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
    ): Promise<HrCertification | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findByIds(
      orgId: string,
      ids: readonly string[],
      _tx?: Tx
    ): Promise<HrCertification[]> {
      return alive(orgId)
        .filter((r) => ids.includes(r.id))
        .map((r) => ({ ...r }))
    },

    async list(
      orgId: string,
      filters: CertificationListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrCertification[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = alive(orgId)
        .filter(
          (r) => !filters.employeeId || r.employeeId === filters.employeeId
        )
        .filter((r) => !filters.courseId || r.courseId === filters.courseId)
        .filter(
          (r) =>
            !q ||
            [r.nameEn, r.nameAr].some((v) => v?.toLowerCase().includes(q))
        )
        .filter((r) => scopeMatches(filters.employeeIds, r.employeeId))
        .filter((r) => !filters.revokedOnly || r.revokedAt !== null)
        .filter((r) => !filters.notRevoked || r.revokedAt === null)
        .filter((r) => !filters.noExpiryOnly || r.expiresOn === null)
        .filter(
          (r) =>
            !filters.expiresOnBefore ||
            (r.expiresOn !== null && r.expiresOn < filters.expiresOnBefore)
        )
        .filter((r) => {
          if (filters.includeExpired && filters.expiresOnTo) {
            return r.expiresOn !== null && r.expiresOn <= filters.expiresOnTo
          }
          if (
            filters.expiresOnFrom &&
            (r.expiresOn === null || r.expiresOn < filters.expiresOnFrom)
          ) {
            return false
          }
          if (
            filters.expiresOnTo &&
            (r.expiresOn === null || r.expiresOn > filters.expiresOnTo)
          ) {
            return false
          }
          return true
        })
        .sort((a, b) =>
          filters.orderBy === "expiresOn"
            ? (a.expiresOn ?? "").localeCompare(b.expiresOn ?? "") ||
              a.id.localeCompare(b.id)
            : b.createdAt.getTime() - a.createdAt.getTime() ||
              b.id.localeCompare(a.id)
        )
      const { rows: page, total } = pageOf(filtered, filters)
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async update(
      orgId: string,
      id: string,
      patch: CertificationPatch,
      _tx?: Tx
    ): Promise<HrCertification | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrCertification = {
        ...row,
        ...patch,
        updatedAt: TRAINING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrCertification | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrCertification = {
        ...row,
        deletedAt: TRAINING_TEST_NOW,
        updatedAt: TRAINING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async countByCourseIds(
      orgId: string,
      courseIds: readonly string[],
      _tx?: Tx
    ): Promise<Map<string, number>> {
      const counts = new Map<string, number>()
      for (const row of alive(orgId)) {
        if (!row.courseId || !courseIds.includes(row.courseId)) continue
        counts.set(row.courseId, (counts.get(row.courseId) ?? 0) + 1)
      }
      return counts
    },

    async listMandatoryCoverage(
      orgId: string,
      courseIds: readonly string[],
      today: string,
      _tx?: Tx
    ): Promise<{ employeeId: string; courseId: string }[]> {
      return alive(orgId)
        .filter(
          (r) =>
            r.courseId !== null &&
            courseIds.includes(r.courseId) &&
            r.revokedAt === null &&
            (r.expiresOn === null || r.expiresOn >= today)
        )
        .map((r) => ({
          employeeId: r.employeeId,
          courseId: r.courseId as string,
        }))
    },

    async listReminderCandidates(
      orgId: string,
      window: { today: string; expiresOnTo: string; limit: number },
      _tx?: Tx
    ): Promise<HrCertification[]> {
      return alive(orgId)
        .filter(
          (r) =>
            r.revokedAt === null &&
            r.expiresOn !== null &&
            r.expiresOn >= window.today &&
            r.expiresOn <= window.expiresOnTo
        )
        .sort(
          (a, b) =>
            (a.expiresOn ?? "").localeCompare(b.expiresOn ?? "") ||
            a.id.localeCompare(b.id)
        )
        .slice(0, window.limit)
        .map((r) => ({ ...r }))
    },

    async hasNewerCertification(
      orgId: string,
      certification: HrCertification,
      _tx?: Tx
    ): Promise<boolean> {
      if (!certification.courseId || !certification.expiresOn) return false
      return alive(orgId).some(
        (r) =>
          r.employeeId === certification.employeeId &&
          r.courseId === certification.courseId &&
          r.id !== certification.id &&
          r.revokedAt === null &&
          (r.expiresOn === null || r.expiresOn > (certification.expiresOn as string))
      )
    },

    async countAttachments(
      _orgId: string,
      certificationId: string,
      _tx?: Tx
    ): Promise<number> {
      return attachmentCounts.get(certificationId) ?? 0
    },

    /* ------------------------------------------------- HR reports (#476) */

    async listExpiringForReport(
      orgId: string,
      input: { employeeIds: readonly string[]; expiresOnTo: string },
      _tx?: Tx
    ): Promise<
      {
        employeeId: string
        courseId: string | null
        certificateNameEn: string | null
        certificateNameAr: string | null
        expiresOn: string
      }[]
    > {
      if (input.employeeIds.length === 0) return []
      return alive(orgId)
        .filter((r) => input.employeeIds.includes(r.employeeId))
        .filter((r) => r.revokedAt === null)
        .filter(
          (r): r is typeof r & { expiresOn: string } =>
            r.expiresOn !== null && r.expiresOn <= input.expiresOnTo
        )
        .sort(
          (a, b) =>
            a.expiresOn.localeCompare(b.expiresOn) || a.id.localeCompare(b.id)
        )
        .map((r) => ({
          employeeId: r.employeeId,
          courseId: r.courseId,
          certificateNameEn: r.nameEn,
          certificateNameAr: r.nameAr,
          expiresOn: r.expiresOn,
        }))
    },
  }
  return Object.assign(repo, { rows, attachmentCounts })
}

/* -------------------------------------------------------- fake reminder repo */

export function createFakeCertificationReminderRepository(
  initial: HrCertificationReminder[] = []
): CertificationReminderRepository & {
  rows: Map<string, HrCertificationReminder>
} {
  const rows = new Map<string, HrCertificationReminder>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const alive = (orgId: string): HrCertificationReminder[] =>
    [...rows.values()].filter((r) => r.orgId === orgId && r.deletedAt === null)

  const repo: CertificationReminderRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insertIfAbsent(
      orgId: string,
      values: Omit<NewHrCertificationReminder, "orgId">,
      _tx?: Tx
    ): Promise<HrCertificationReminder | null> {
      // The unique key includes soft-deleted rows in the DB; the fake
      // checks every row in the org, deleted or not.
      const exists = [...rows.values()].some(
        (r) =>
          r.orgId === orgId &&
          r.certificationId === values.certificationId &&
          r.leadDays === values.leadDays &&
          r.expiresOn === values.expiresOn
      )
      if (exists) return null
      const row: HrCertificationReminder = {
        id: `reminder-${seq++}`,
        orgId,
        certificationId: values.certificationId,
        employeeId: values.employeeId,
        leadDays: values.leadDays,
        expiresOn: values.expiresOn,
        status: values.status ?? "PENDING",
        notifiedAt: values.notifiedAt ?? null,
        createdBy: values.createdBy ?? null,
        createdAt: TRAINING_TEST_NOW,
        updatedAt: TRAINING_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      rows.set(row.id, row)
      return { ...row }
    },

    async list(
      orgId: string,
      filters: CertificationReminderListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrCertificationReminder[]; total: number }> {
      const filtered = alive(orgId)
        .filter(
          (r) =>
            !filters.certificationId ||
            r.certificationId === filters.certificationId
        )
        .filter(
          (r) => !filters.employeeId || r.employeeId === filters.employeeId
        )
        .filter((r) => !filters.status || r.status === filters.status)
        .filter((r) => scopeMatches(filters.employeeIds, r.employeeId))
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const { rows: page, total } = pageOf(filtered, filters)
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async countByCertification(
      orgId: string,
      certificationId: string,
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId).filter((r) => r.certificationId === certificationId)
        .length
    },

    async countPending(orgId: string, _tx?: Tx): Promise<number> {
      return alive(orgId).filter((r) => r.status === "PENDING").length
    },

    async listPending(
      orgId: string,
      limit: number,
      _tx?: Tx
    ): Promise<HrCertificationReminder[]> {
      return alive(orgId)
        .filter((r) => r.status === "PENDING")
        .sort(
          (a, b) =>
            a.expiresOn.localeCompare(b.expiresOn) || a.id.localeCompare(b.id)
        )
        .slice(0, limit)
        .map((r) => ({ ...r }))
    },

    async settlePending(
      orgId: string,
      id: string,
      status: "SENT" | "CANCELLED",
      _tx?: Tx
    ): Promise<HrCertificationReminder | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.deletedAt !== null ||
        row.status !== "PENDING"
      ) {
        return null
      }
      const updated: HrCertificationReminder = {
        ...row,
        status,
        updatedAt: TRAINING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async cancelPendingForCertification(
      orgId: string,
      certificationId: string,
      opts?: { exceptExpiresOn?: string },
      _tx?: Tx
    ): Promise<number> {
      let cancelled = 0
      for (const row of alive(orgId)) {
        if (row.certificationId !== certificationId) continue
        if (row.status !== "PENDING") continue
        if (opts?.exceptExpiresOn && row.expiresOn === opts.exceptExpiresOn)
          continue
        rows.set(row.id, {
          ...row,
          status: "CANCELLED",
          updatedAt: TRAINING_TEST_NOW,
        })
        cancelled += 1
      }
      return cancelled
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

export class FakePermissionChecker implements PermissionChecker {
  /** Keys the checker allows; everything else is denied. */
  allowed = new Set<string>()
  /** Every check, in order — the spec asserts the key and the org. */
  checks: { key: PermissionKey; orgId?: string; resourceId?: string }[] = []
  /** When set, overrides the allow-list for every key. */
  private allowAll: boolean | null = null

  allow(...keys: PermissionKey[]): this {
    for (const key of keys) this.allowed.add(key)
    return this
  }

  deny(...keys: PermissionKey[]): this {
    for (const key of keys) this.allowed.delete(key)
    return this
  }

  /** Allow (or deny) every key at once. */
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
    if (this.allowAll !== null) return this.allowAll
    return this.allowed.has(key)
  }
}

export class FakeModuleGate implements ModuleGate {
  private states: Partial<Record<string, "enabled" | "disabled" | "locked">> =
    {
      hr_training: "enabled",
    }

  constructor(
    initial: Partial<Record<string, "enabled" | "disabled" | "locked">> = {}
  ) {
    this.states = { hr_training: "enabled", ...initial }
  }

  setState(key: string, state: "enabled" | "disabled" | "locked"): this {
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
      .filter((e) => e.orgId === orgId && e.managerId === managerEmployeeId)
      .map((e) => e.id)
  }

  async findActiveEmployeeIds(orgId: string): Promise<string[]> {
    return [...this.employees.values()]
      .filter((e) => e.orgId === orgId && e.status === "ACTIVE")
      .map((e) => e.id)
  }
}

export class FakeOrganizationPort implements OrganizationPort {
  /** IANA time zone "today" resolves in; UTC unless a test sets one. */
  timezone = "UTC"

  setTimezone(timezone: string): this {
    this.timezone = timezone
    return this
  }

  async getTimezone(_orgId: string): Promise<string> {
    return this.timezone
  }
}

export class FakeSettingsPort implements TrainingSettingsPort {
  /** Reminder lead days; null = unset (the [30, 7] default applies). */
  leadDays: number[] | null = null

  setLeadDays(value: number[] | null): this {
    this.leadDays = value
    return this
  }

  async getReminderLeadDays(_orgId: string): Promise<number[] | null> {
    return this.leadDays
  }
}

export class FakeScopeResolver implements TrainingScopeResolver {
  scope: TrainingScope = "all"
  employeeId: string | null = null

  async resolve(
    _actorId: string,
    _orgId: string
  ): Promise<{ scope: TrainingScope; employeeId: string | null }> {
    return { scope: this.scope, employeeId: this.employeeId }
  }
}

export class FakeClock implements Clock {
  nowValue: Date = TRAINING_TEST_NOW

  setNow(now: Date): this {
    this.nowValue = now
    return this
  }

  now(): Date {
    return this.nowValue
  }
}

/* ------------------------------------------------------- deps for the spec */

export interface FakeTrainingDeps {
  deps: TrainingServiceDeps
  courseRepository: ReturnType<typeof createFakeCourseRepository>
  sessionRepository: ReturnType<typeof createFakeTrainingSessionRepository>
  enrollmentRepository: ReturnType<typeof createFakeEnrollmentRepository>
  certificationRepository: ReturnType<
    typeof createFakeCertificationRepository
  >
  reminderRepository: ReturnType<
    typeof createFakeCertificationReminderRepository
  >
  permissions: FakePermissionChecker
  activityLog: FakeActivityLog
  modules: FakeModuleGate
  employee: FakeEmployeePort
  organization: FakeOrganizationPort
  settings: FakeSettingsPort
  scope: FakeScopeResolver
  clock: FakeClock
}

export function createFakeTrainingDeps(
  initial: {
    courses?: HrCourse[]
    sessions?: HrTrainingSession[]
    enrollments?: HrEnrollment[]
    certifications?: HrCertification[]
    reminders?: HrCertificationReminder[]
  } = {}
): FakeTrainingDeps {
  const courses = createFakeCourseRepository(initial.courses ?? [])
  const sessions = createFakeTrainingSessionRepository(initial.sessions ?? [])
  // Share the session rows map so the enrollment fake can join
  // future sessions for canDisable (the real repo joins in SQL).
  const enrollments = createFakeEnrollmentRepository(
    initial.enrollments ?? [],
    sessions.rows
  )
  const certifications = createFakeCertificationRepository(
    initial.certifications ?? []
  )
  const reminders = createFakeCertificationReminderRepository(
    initial.reminders ?? []
  )

  const permissions = new FakePermissionChecker()
  const activityLog = new FakeActivityLog()
  const modules = new FakeModuleGate()
  const employee = new FakeEmployeePort()
  const organization = new FakeOrganizationPort()
  const settings = new FakeSettingsPort()
  const scope = new FakeScopeResolver()
  const clock = new FakeClock()

  const deps: TrainingServiceDeps = {
    courses,
    sessions,
    enrollments,
    certifications,
    reminders,
    permissions,
    activityLog,
    modules,
    employee,
    organization,
    settings,
    scope,
    clock,
  }

  return {
    deps,
    courseRepository: courses,
    sessionRepository: sessions,
    enrollmentRepository: enrollments,
    certificationRepository: certifications,
    reminderRepository: reminders,
    permissions,
    activityLog,
    modules,
    employee,
    organization,
    settings,
    scope,
    clock,
  }
}

/** A Result the spec can assert on without importing @avuny/utils types. */
export type SpecResult<T, E extends string> = Result<T, E>

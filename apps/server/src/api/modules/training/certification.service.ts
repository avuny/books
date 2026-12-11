import { fail, ok, type Result } from "@avuny/utils"
import {
  TRAINING_AUDIT_EVENTS,
  TrainingErrorCode,
  type CertificationDto,
  type CertificationListItemDto,
  type CertificationOffsetListQuery,
  type CertificationOffsetListResponse,
  type CertificationReminderDto,
  type CertificationRemindersQuery,
  type CertificationRemindersResponse,
  type CreateCertificationInput,
  type ExpiringCertificationsQuery,
  type ExpiringCertificationsResponse,
  type MyCertificationsQuery,
  type MyCertificationsResponse,
  type RunCertificationRemindersResponse,
  type UpdateCertificationInput,
} from "@avuny/contracts/training"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type PermissionKey,
} from "@avuny/contracts"
import { TRAINING_PERMISSIONS as P } from "./training.permissions.js"
import type {
  CertificationListFilters,
  CertificationPatch,
} from "./certification.repository.js"
import {
  toCertificationDto,
  toCertificationListItemDto,
  toCertificationReminderDto,
} from "./training.mapper.js"
import {
  addDaysToDate,
  dateInTimeZone,
  defaultExpiresOn,
  deriveCertificationValidity,
  normalizeLeadDays,
  reminderIsDue,
} from "./training.rules.js"
import type { TrainingServiceDeps } from "./training.types.js"

type Code = TrainingErrorCode | RoleErrorCode

type Failure = { ok: false; error: Code; msg: string }

type Outcome<T> = { ok: true; value: T } | Failure

const forbidden = (): Failure => ({
  ok: false as const,
  error: RoleErrorCode.ROLE_PERMISSION_DENIED,
  msg: "You do not have permission to perform this action",
})

const moduleDisabled = (): Failure => ({
  ok: false as const,
  error: TrainingErrorCode.HR_TRAINING_MODULE_DISABLED,
  msg: "Training is disabled for this organization",
})

const certificationNotFound = (): Failure => ({
  ok: false as const,
  error: TrainingErrorCode.HR_CERTIFICATION_NOT_FOUND,
  msg: "Certification not found",
})

const invalidState = (): Failure => ({
  ok: false as const,
  error: TrainingErrorCode.HR_CERTIFICATION_INVALID_STATE,
  msg: "This certification cannot change in its current state",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

/** Resolved scope for employee-owned rows (D-TRN-8). */
type EmployeeScopeFilter =
  | { kind: "all" }
  | { kind: "employee"; employeeIds: string[] }
  | { kind: "none" }

/**
 * One reminder run examines at most this many candidate
 * certifications and this many pending reminders (bounded batch,
 * D-TRN-11). A larger backlog drains over successive runs; the
 * unique key keeps every run idempotent (AC3).
 */
export const CERTIFICATION_REMINDER_BATCH_LIMIT = 200

/**
 * Certification service (HR 11, #475, D-TRN-6..11). Certifications
 * are employee-owned: own / direct-reports / all scope via the
 * resolver port (live `hr_scope` grants, #464). Permission first, then
 * the module gate on writes; reads stay open while the module is
 * off (D-TRN-12). Validity is derived in the organization time zone
 * and never stored; renewal is a new row (append-only history);
 * revoke is the soft void. Certificate documents attach through the
 * attachments module (target hr_certification, D-TRN-7) — no bytes
 * here, and the certificate number is detail-only (D-TRN-14).
 */
export function createCertificationService(deps: TrainingServiceDeps) {
  const certifications = deps.certifications
  const reminders = deps.reminders
  const courses = deps.courses

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, {
      resourceId: orgId,
      orgId,
    })

  const assertModuleEnabled = async (
    orgId: string
  ): Promise<Outcome<true>> => {
    const states = await deps.modules.getModuleStates(orgId)
    if (states["hr_training"] !== "enabled") return moduleDisabled()
    return { ok: true as const, value: true as const }
  }

  const audit = (
    orgId: string,
    actorId: string,
    action: ActivityLogAction,
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => deps.activityLog.log({ orgId, actorId, action, resourceId, metadata })

  const resolveEmployeeScope = async (
    actorId: string,
    orgId: string
  ): Promise<EmployeeScopeFilter> => {
    const resolved = await deps.scope?.resolve(actorId, orgId)
    const scope = resolved?.scope ?? "all"
    if (scope === "all") return { kind: "all" }
    // A present resolver is authoritative: employeeId null means
    // unlinked or an explicit deny of scope_own (#464), so there is
    // no findEmployeeByUserId fallback — that would resurrect the
    // denied actor's own rows. The fallback is only for an absent
    // resolver (unit fakes).
    const employeeId = resolved
      ? resolved.employeeId
      : ((await deps.employee.findEmployeeByUserId(orgId, actorId))?.id ??
        null)
    if (!employeeId) return { kind: "none" }
    if (scope === "own") return { kind: "employee", employeeIds: [employeeId] }
    const directReports = await deps.employee.findDirectReportIds(
      orgId,
      employeeId
    )
    return { kind: "employee", employeeIds: [employeeId, ...directReports] }
  }

  const isEmployeeVisible = (
    filter: EmployeeScopeFilter,
    employeeId: string
  ): boolean => {
    if (filter.kind === "all") return true
    if (filter.kind === "none") return false
    return filter.employeeIds.includes(employeeId)
  }

  /** Lead times for this org: settings port, null -> [30, 7] default. */
  const leadDaysFor = async (orgId: string): Promise<number[]> =>
    normalizeLeadDays(await deps.settings?.getReminderLeadDays(orgId))

  /** "Today" as an organization-zone calendar date (D-TRN-10). */
  const todayFor = async (
    orgId: string
  ): Promise<{ today: string; now: Date }> => {
    const now = deps.clock?.now() ?? new Date()
    const timezone = await deps.organization.getTimezone(orgId)
    return { today: dateInTimeZone(now, timezone), now }
  }

  const validityOf = (
    row: Parameters<typeof toCertificationDto>[0],
    today: string,
    largestLeadDays: number
  ) =>
    deriveCertificationValidity({
      revokedAt: row.revokedAt,
      expiresOn: row.expiresOn,
      today,
      largestLeadDays,
    })

  const listItemsFor = async (
    orgId: string,
    rows: Parameters<typeof toCertificationDto>[0][],
    today: string,
    largestLeadDays: number
  ): Promise<CertificationListItemDto[]> => {
    const [names, courseRows] = await Promise.all([
      deps.employee.findEmployeeNames(
        orgId,
        rows.map((r) => r.employeeId)
      ),
      courses.findByIds(
        orgId,
        rows.flatMap((r) => (r.courseId ? [r.courseId] : []))
      ),
    ])
    const courseById = new Map(courseRows.map((c) => [c.id, c]))
    return rows.map((r) =>
      toCertificationListItemDto(
        r,
        names.get(r.employeeId) ?? null,
        r.courseId ? (courseById.get(r.courseId) ?? null) : null,
        validityOf(r, today, largestLeadDays)
      )
    )
  }

  const dtoFor = async (
    orgId: string,
    row: Parameters<typeof toCertificationDto>[0]
  ): Promise<CertificationDto> => {
    const [{ today }, leadDays, names, course] = await Promise.all([
      todayFor(orgId),
      leadDaysFor(orgId),
      deps.employee.findEmployeeNames(orgId, [row.employeeId]),
      row.courseId ? courses.findById(orgId, row.courseId) : null,
    ])
    return toCertificationDto(
      row,
      names.get(row.employeeId) ?? null,
      course,
      validityOf(row, today, leadDays[0] ?? 0)
    )
  }

  /**
   * Translate a derived-validity filter into repository conditions
   * against the organization-zone today (D-TRN-6, D-TRN-10).
   */
  const validityFilters = (
    validity: CertificationOffsetListQuery["validity"],
    today: string,
    largestLeadDays: number
  ): Partial<CertificationListFilters> => {
    switch (validity) {
      case "REVOKED":
        return { revokedOnly: true }
      case "EXPIRED":
        return { notRevoked: true, expiresOnBefore: today }
      case "EXPIRING":
        return {
          notRevoked: true,
          expiresOnFrom: today,
          expiresOnTo: addDaysToDate(today, largestLeadDays),
        }
      case "VALID":
        return {
          notRevoked: true,
          expiresOnFrom: addDaysToDate(today, largestLeadDays + 1),
        }
      case "NO_EXPIRY":
        return { notRevoked: true, noExpiryOnly: true }
      default:
        return {}
    }
  }

  const emptyPage = <T>(query: { page: number; pageSize: number }) => ({
    items: [] as T[],
    total: 0,
    page: query.page,
    pageSize: query.pageSize,
  })

  /* ---------------------------------------------------------------- create */

  async function create(
    actorId: string,
    orgId: string,
    input: CreateCertificationInput
  ): Promise<Result<CertificationDto, Code>> {
    if (!(await can(actorId, P.CERTIFICATION_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const employee = await deps.employee.findEmployee(orgId, input.employeeId)
    if (!employee) {
      return fail({
        error: TrainingErrorCode.HR_CERTIFICATION_EMPLOYEE_NOT_FOUND,
        msg: "Employee not found",
      })
    }
    const scope = await resolveEmployeeScope(actorId, orgId)
    if (!isEmployeeVisible(scope, input.employeeId)) {
      return fail({
        error: TrainingErrorCode.HR_CERTIFICATION_FORBIDDEN,
        msg: "You do not have permission to perform this certification action",
      })
    }

    const course = input.courseId
      ? await courses.findById(orgId, input.courseId)
      : null
    if (input.courseId && !course) {
      return fail({
        error: TrainingErrorCode.HR_CERTIFICATION_COURSE_NOT_FOUND,
        msg: "Course not found",
      })
    }

    // Name snapshot defaults from the course; expires_on defaults to
    // issued_on + validity_months and is then stored, never rewritten
    // by later course edits (D-TRN-6).
    const expiresOn = defaultExpiresOn({
      issuedOn: input.issuedOn,
      expiresOn: input.expiresOn,
      courseValidityMonths: course?.validityMonths,
    })
    if (expiresOn !== null && expiresOn < input.issuedOn)
      return toFailure(invalidState())

    const row = await certifications.transaction(async (tx) =>
      certifications.insert(
        orgId,
        {
          employeeId: input.employeeId,
          courseId: input.courseId ?? null,
          nameEn: input.nameEn ?? course?.nameEn ?? null,
          nameAr: input.nameAr ?? course?.nameAr ?? null,
          certificateNumber: input.certificateNumber ?? null,
          issuedOn: input.issuedOn,
          expiresOn,
          revokedAt: null,
          revokedReason: null,
          createdBy: actorId,
        },
        tx
      )
    )

    const dto = await dtoFor(orgId, row)
    await audit(
      orgId,
      actorId,
      TRAINING_AUDIT_EVENTS.CERTIFICATION_CREATED,
      dto.id
    )
    return ok({ data: dto, msg: "Certification created" })
  }

  /* ------------------------------------------------------------------- get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<CertificationDto, Code>> {
    if (!(await can(actorId, P.CERTIFICATION_READ, orgId)))
      return toFailure(forbidden())

    const row = await certifications.findById(orgId, id)
    if (!row) return toFailure(certificationNotFound())
    const scope = await resolveEmployeeScope(actorId, orgId)
    if (!isEmployeeVisible(scope, row.employeeId))
      return toFailure(certificationNotFound())
    return ok({
      data: await dtoFor(orgId, row),
      msg: "Certification retrieved",
    })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: CertificationOffsetListQuery
  ): Promise<Result<CertificationOffsetListResponse, Code>> {
    if (!(await can(actorId, P.CERTIFICATION_LIST, orgId)))
      return toFailure(forbidden())

    const scope = await resolveEmployeeScope(actorId, orgId)
    if (scope.kind === "none") {
      return ok({
        data: emptyPage<CertificationListItemDto>(query),
        msg: "Certifications retrieved",
      })
    }
    if (
      scope.kind === "employee" &&
      query.employeeId &&
      !scope.employeeIds.includes(query.employeeId)
    ) {
      return ok({
        data: emptyPage<CertificationListItemDto>(query),
        msg: "Certifications retrieved",
      })
    }
    const [{ today }, leadDays] = await Promise.all([
      todayFor(orgId),
      leadDaysFor(orgId),
    ])
    const largestLeadDays = leadDays[0] ?? 0
    const { rows, total } = await certifications.list(orgId, {
      employeeId: query.employeeId,
      courseId: query.courseId,
      search: query.search || undefined,
      employeeIds: scope.kind === "employee" ? scope.employeeIds : undefined,
      ...validityFilters(query.validity, today, largestLeadDays),
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: await listItemsFor(orgId, rows, today, largestLeadDays),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Certifications retrieved",
    })
  }

  /* --------------------------------------------------------- my certificates */

  /**
   * The caller's own certificates (D-TRN-8): the employee is derived
   * from the linked member server-side, never a client employee id.
   * Inherently own-scoped; no module gate on the read.
   */
  async function listMyCertificates(
    actorId: string,
    orgId: string,
    query: MyCertificationsQuery
  ): Promise<Result<MyCertificationsResponse, Code>> {
    if (!(await can(actorId, P.CERTIFICATION_READ, orgId)))
      return toFailure(forbidden())

    const resolved = await deps.scope?.resolve(actorId, orgId)
    // A present resolver is authoritative: employeeId null means
    // unlinked or an explicit deny of scope_own (#464), so there is
    // no findEmployeeByUserId fallback — that would resurrect the
    // denied actor's own rows. The fallback is only for an absent
    // resolver (unit fakes).
    const employeeId = resolved
      ? resolved.employeeId
      : ((await deps.employee.findEmployeeByUserId(orgId, actorId))?.id ??
        null)
    if (!employeeId) {
      return ok({
        data: emptyPage<CertificationListItemDto>(query),
        msg: "My certificates retrieved",
      })
    }
    const [{ today }, leadDays] = await Promise.all([
      todayFor(orgId),
      leadDaysFor(orgId),
    ])
    const largestLeadDays = leadDays[0] ?? 0
    const { rows, total } = await certifications.list(orgId, {
      employeeId,
      ...validityFilters(query.validity, today, largestLeadDays),
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: await listItemsFor(orgId, rows, today, largestLeadDays),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "My certificates retrieved",
    })
  }

  /* ------------------------------------------------------------ expiring */

  /**
   * Expiring list (AC2, D-TRN-10): expires_on within the window in
   * the organization time zone, boundary inclusive. The default
   * window is the largest reminder lead time; `withinDays` may only
   * narrow it. `includeExpired` adds already-expired rows, flagged
   * by their EXPIRED validity. Revoked rows never appear.
   */
  async function listExpiring(
    actorId: string,
    orgId: string,
    query: ExpiringCertificationsQuery
  ): Promise<Result<ExpiringCertificationsResponse, Code>> {
    if (!(await can(actorId, P.CERTIFICATION_LIST, orgId)))
      return toFailure(forbidden())

    const scope = await resolveEmployeeScope(actorId, orgId)
    if (scope.kind === "none") {
      return ok({
        data: emptyPage<CertificationListItemDto>(query),
        msg: "Expiring certifications retrieved",
      })
    }
    if (
      scope.kind === "employee" &&
      query.employeeId &&
      !scope.employeeIds.includes(query.employeeId)
    ) {
      return ok({
        data: emptyPage<CertificationListItemDto>(query),
        msg: "Expiring certifications retrieved",
      })
    }
    const [{ today }, leadDays] = await Promise.all([
      todayFor(orgId),
      leadDaysFor(orgId),
    ])
    const largestLeadDays = leadDays[0] ?? 0
    const windowDays = Math.min(query.withinDays ?? largestLeadDays, largestLeadDays)
    const { rows, total } = await certifications.list(orgId, {
      employeeId: query.employeeId,
      courseId: query.courseId,
      employeeIds: scope.kind === "employee" ? scope.employeeIds : undefined,
      notRevoked: true,
      expiresOnFrom: today,
      expiresOnTo: addDaysToDate(today, windowDays),
      includeExpired: query.includeExpired ?? false,
      orderBy: "expiresOn",
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: await listItemsFor(orgId, rows, today, largestLeadDays),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Expiring certifications retrieved",
    })
  }

  /* ---------------------------------------------------------------- update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateCertificationInput
  ): Promise<Result<CertificationDto, Code>> {
    if (!(await can(actorId, P.CERTIFICATION_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const scope = await resolveEmployeeScope(actorId, orgId)
    const outcome = await certifications.transaction(async (tx) => {
      const existing = await certifications.findById(orgId, id, tx, {
        lock: true,
      })
      if (!existing) return null
      if (!isEmployeeVisible(scope, existing.employeeId))
        return "hidden" as const

      const patch: CertificationPatch = {}
      if (input.nameEn !== undefined) patch.nameEn = input.nameEn
      if (input.nameAr !== undefined) patch.nameAr = input.nameAr
      if (input.certificateNumber !== undefined)
        patch.certificateNumber = input.certificateNumber
      if (input.issuedOn !== undefined) patch.issuedOn = input.issuedOn
      if (input.expiresOn !== undefined) patch.expiresOn = input.expiresOn
      if (input.revokedAt !== undefined)
        patch.revokedAt = input.revokedAt ? new Date(input.revokedAt) : null
      if (input.revokedReason !== undefined)
        patch.revokedReason = input.revokedReason

      const nextNameEn = patch.nameEn !== undefined ? patch.nameEn : existing.nameEn
      const nextNameAr = patch.nameAr !== undefined ? patch.nameAr : existing.nameAr
      // At least one of course/name stays present (DB check mirrors).
      if (!existing.courseId && !nextNameEn && !nextNameAr)
        return "bad-name" as const
      const nextIssuedOn = patch.issuedOn ?? existing.issuedOn
      const nextExpiresOn =
        patch.expiresOn !== undefined ? patch.expiresOn : existing.expiresOn
      if (nextExpiresOn !== null && nextExpiresOn < nextIssuedOn)
        return "bad-expiry" as const
      const nextRevokedAt =
        patch.revokedAt !== undefined ? patch.revokedAt : existing.revokedAt
      const nextRevokedReason =
        patch.revokedReason !== undefined
          ? patch.revokedReason
          : existing.revokedReason
      if (nextRevokedReason !== null && nextRevokedAt === null)
        return "bad-revoke" as const
      // Revoke is the soft void and is one-way: un-revoking would
      // rewrite history — a renewal is a new row (D-TRN-6).
      if (existing.revokedAt !== null && nextRevokedAt === null)
        return "bad-revoke" as const

      const updated = await certifications.update(orgId, id, patch, tx)
      if (!updated) return null
      // Pending reminders stop when the certification is revoked or
      // its expiry date moves (new-key reminders are created by the
      // next run for the new date, D-TRN-11).
      if (nextRevokedAt !== null && existing.revokedAt === null) {
        await reminders.cancelPendingForCertification(orgId, id, undefined, tx)
      } else if (
        patch.expiresOn !== undefined &&
        patch.expiresOn !== existing.expiresOn
      ) {
        await reminders.cancelPendingForCertification(
          orgId,
          id,
          patch.expiresOn ? { exceptExpiresOn: patch.expiresOn } : undefined,
          tx
        )
      }
      return {
        row: updated,
        newlyRevoked:
          existing.revokedAt === null && updated.revokedAt !== null,
      }
    })
    if (outcome === null || outcome === "hidden")
      return toFailure(certificationNotFound())
    if (
      outcome === "bad-name" ||
      outcome === "bad-expiry" ||
      outcome === "bad-revoke"
    ) {
      return toFailure(invalidState())
    }

    const dto = await dtoFor(orgId, outcome.row)
    await audit(
      orgId,
      actorId,
      outcome.newlyRevoked
        ? TRAINING_AUDIT_EVENTS.CERTIFICATION_REVOKED
        : TRAINING_AUDIT_EVENTS.CERTIFICATION_UPDATED,
      dto.id
    )
    return ok({ data: dto, msg: "Certification updated" })
  }

  /* ---------------------------------------------------------------- delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.CERTIFICATION_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const scope = await resolveEmployeeScope(actorId, orgId)
    const outcome = await certifications.transaction(async (tx) => {
      const existing = await certifications.findById(orgId, id, tx, {
        lock: true,
      })
      if (!existing) return null
      if (!isEmployeeVisible(scope, existing.employeeId))
        return "hidden" as const
      // Delete is refused once reminders/attachments exist; revoke
      // (the soft void) instead (D-TRN-6).
      const reminderCount = await reminders.countByCertification(orgId, id, tx)
      const attachmentCount = await certifications.countAttachments(
        orgId,
        id,
        tx
      )
      if (reminderCount > 0 || attachmentCount > 0)
        return "referenced" as const
      return certifications.softDelete(orgId, id, tx)
    })
    if (outcome === null || outcome === "hidden")
      return toFailure(certificationNotFound())
    if (outcome === "referenced") {
      return fail({
        error: TrainingErrorCode.HR_CERTIFICATION_REFERENCED,
        msg: "This certification has reminders or attachments and cannot be deleted; revoke it instead",
      })
    }

    await audit(orgId, actorId, TRAINING_AUDIT_EVENTS.CERTIFICATION_DELETED, id)
    return ok({ data: { id }, msg: "Certification deleted" })
  }

  /* ------------------------------------------------------------- reminders */

  async function listReminders(
    actorId: string,
    orgId: string,
    query: CertificationRemindersQuery
  ): Promise<Result<CertificationRemindersResponse, Code>> {
    if (!(await can(actorId, P.CERTIFICATION_LIST, orgId)))
      return toFailure(forbidden())

    const scope = await resolveEmployeeScope(actorId, orgId)
    if (scope.kind === "none") {
      return ok({
        data: emptyPage<CertificationReminderDto>(query),
        msg: "Certification reminders retrieved",
      })
    }
    if (
      scope.kind === "employee" &&
      query.employeeId &&
      !scope.employeeIds.includes(query.employeeId)
    ) {
      return ok({
        data: emptyPage<CertificationReminderDto>(query),
        msg: "Certification reminders retrieved",
      })
    }
    const { rows, total } = await reminders.list(orgId, {
      certificationId: query.certificationId,
      employeeId: query.employeeId,
      status: query.status,
      employeeIds: scope.kind === "employee" ? scope.employeeIds : undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    const [names, certificationRows] = await Promise.all([
      deps.employee.findEmployeeNames(
        orgId,
        rows.map((r) => r.employeeId)
      ),
      certifications.findByIds(
        orgId,
        rows.map((r) => r.certificationId)
      ),
    ])
    const certificationById = new Map(certificationRows.map((c) => [c.id, c]))
    return ok({
      data: {
        items: rows.map((r) =>
          toCertificationReminderDto(
            r,
            names.get(r.employeeId) ?? null,
            certificationById.get(r.certificationId) ?? null
          )
        ),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Certification reminders retrieved",
    })
  }

  /**
   * The reminder job (AC3, D-TRN-11, D-HR-19 in-app only). Manual
   * run endpoint gated `update:hr-certification` until a scheduler
   * surface exists; permission first, then the gate, so no reminder
   * fires while the module is off.
   *
   * One run, bounded batch:
   * 1. Pending sweep — a pending reminder is CANCELLED when its
   *    certification is gone, revoked, renewed, or its expiry date
   *    moved; it is SENT once the expiry date has passed (the
   *    reminder window is complete). Pending rows are the in-app
   *    notification (recipients: the employee + HR list) and block
   *    disabling while the certificate is still upcoming (D-TRN-12).
   * 2. Creation — for each candidate certification (expires within
   *    the largest lead time, not revoked, not renewed) and each due
   *    lead time, insert one PENDING reminder with notified_at = run
   *    time. The unique (org, certification, lead_days, expires_on)
   *    key makes re-runs idempotent: exactly one notification per
   *    certification + lead time (AC3).
   */
  async function runReminders(
    actorId: string,
    orgId: string
  ): Promise<Result<RunCertificationRemindersResponse, Code>> {
    if (!(await can(actorId, P.CERTIFICATION_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const [{ today, now }, leadDays] = await Promise.all([
      todayFor(orgId),
      leadDaysFor(orgId),
    ])
    const largestLeadDays = leadDays[0] ?? 0

    let createdCount = 0
    let skippedCount = 0
    const createdReminderIds: string[] = []

    await certifications.transaction(async (tx) => {
      // 1. Pending sweep.
      const pending = await reminders.listPending(
        orgId,
        CERTIFICATION_REMINDER_BATCH_LIMIT,
        tx
      )
      const pendingCertifications = await certifications.findByIds(
        orgId,
        pending.map((r) => r.certificationId),
        tx
      )
      const certificationById = new Map(
        pendingCertifications.map((c) => [c.id, c])
      )
      for (const reminder of pending) {
        const certification = certificationById.get(reminder.certificationId)
        if (
          !certification ||
          certification.revokedAt !== null ||
          certification.expiresOn !== reminder.expiresOn ||
          (await certifications.hasNewerCertification(
            orgId,
            certification,
            tx
          ))
        ) {
          await reminders.settlePending(orgId, reminder.id, "CANCELLED", tx)
        } else if (reminder.expiresOn < today) {
          await reminders.settlePending(orgId, reminder.id, "SENT", tx)
        }
      }

      // 2. Creation.
      const candidates = await certifications.listReminderCandidates(
        orgId,
        {
          today,
          expiresOnTo: addDaysToDate(today, largestLeadDays),
          limit: CERTIFICATION_REMINDER_BATCH_LIMIT,
        },
        tx
      )
      for (const certification of candidates) {
        if (!certification.expiresOn) continue
        if (
          await certifications.hasNewerCertification(orgId, certification, tx)
        ) {
          skippedCount += 1
          continue
        }
        for (const lead of leadDays) {
          if (
            !reminderIsDue({
              today,
              expiresOn: certification.expiresOn,
              leadDays: lead,
            })
          ) {
            continue
          }
          const created = await reminders.insertIfAbsent(
            orgId,
            {
              certificationId: certification.id,
              employeeId: certification.employeeId,
              leadDays: lead,
              expiresOn: certification.expiresOn,
              status: "PENDING",
              notifiedAt: now,
              createdBy: actorId,
            },
            tx
          )
          if (created) {
            createdCount += 1
            createdReminderIds.push(created.id)
          } else {
            skippedCount += 1
          }
        }
      }
    })

    // Audit after commit, one event per created reminder; metadata
    // carries no certificate number or name (D-TRN-13).
    for (const reminderId of createdReminderIds) {
      await audit(
        orgId,
        actorId,
        TRAINING_AUDIT_EVENTS.CERTIFICATION_REMINDER_CREATED,
        reminderId
      )
    }
    return ok({
      data: {
        createdCount,
        skippedCount,
        leadDays,
        runAt: now.toISOString(),
      },
      msg: "Certification reminders run",
    })
  }

  return {
    create,
    get,
    list,
    listMyCertificates,
    listExpiring,
    update,
    remove,
    listReminders,
    runReminders,
  }
}

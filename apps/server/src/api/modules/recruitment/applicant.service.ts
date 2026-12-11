import { fail, ok, type Result } from "@avuny/utils"
import {
  RECRUITMENT_AUDIT_EVENTS,
  RecruitmentErrorCode,
  type ApplicantDto,
  type ApplicantOffsetListQuery,
  type ApplicantOffsetListResponse,
  type CreateApplicantInput,
  type CreateApplicantResponse,
  type UpdateApplicantInput,
} from "@avuny/contracts/recruitment"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type PermissionKey,
} from "@avuny/contracts"
import { RECRUITMENT_PERMISSIONS as P } from "./recruitment.permissions.js"
import type { ApplicantPatch } from "./applicant.repository.js"
import { toApplicantDto } from "./recruitment.mapper.js"
import type { RecruitmentServiceDeps } from "./recruitment.types.js"

type Code = RecruitmentErrorCode | RoleErrorCode

type Failure = { ok: false; error: Code; msg: string }

type Outcome<T> = { ok: true; value: T } | Failure

const stop = (error: Code, msg: string): Failure => ({
  ok: false as const,
  error,
  msg,
})

const forbidden = (): Failure => ({
  ok: false as const,
  error: RoleErrorCode.ROLE_PERMISSION_DENIED,
  msg: "You do not have permission to perform this action",
})

const moduleDisabled = (): Failure => ({
  ok: false as const,
  error: RecruitmentErrorCode.HR_RECRUITMENT_MODULE_DISABLED,
  msg: "Recruitment is disabled for this organization",
})

const notFound = (): Failure => ({
  ok: false as const,
  error: RecruitmentErrorCode.HR_APPLICANT_NOT_FOUND,
  msg: "Applicant not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

export function createApplicantService(deps: RecruitmentServiceDeps) {
  const repo = deps.applicants

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, {
      resourceId: orgId,
      orgId,
    })

  /**
   * Service-level module gate (lead precedent, LP0: no requireModule
   * helper exists). Permission is checked BEFORE the gate. Reads are
   * not gated — only writes.
   */
  const assertModuleEnabled = async (
    orgId: string
  ): Promise<Outcome<true>> => {
    const states = await deps.modules.getModuleStates(orgId)
    if (states["hr_recruitment"] !== "enabled") return moduleDisabled()
    return { ok: true as const, value: true as const }
  }

  const audit = (
    orgId: string,
    actorId: string,
    action: ActivityLogAction,
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => deps.activityLog.log({ orgId, actorId, action, resourceId, metadata })

  /**
   * Scope filter for list/get (D-EMP-8 pattern). `read_all` bypasses.
   * The live resolver (#464) reads `hr_scope` grants; no scope
     * grant resolves to "own" (created-by the actor only).
   */
  const scopeFilter = async (
    actorId: string,
    orgId: string
  ): Promise<string[] | undefined> => {
    if (await can(actorId, P.APPLICANT_READ_ALL, orgId)) return undefined
    const resolved = await deps.scope?.resolve(actorId, orgId)
    if (!resolved || resolved.scope === "all") return undefined
    return resolved.userIds
  }

  const inScope = async (
    actorId: string,
    orgId: string,
    createdBy: string
  ): Promise<boolean> => {
    const filter = await scopeFilter(actorId, orgId)
    if (!filter) return true
    return filter.includes(createdBy)
  }

  /* ---------------------------------------------------------------- create */

  async function create(
    actorId: string,
    orgId: string,
    input: CreateApplicantInput
  ): Promise<Result<CreateApplicantResponse, Code>> {
    if (!(await can(actorId, P.APPLICANT_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // D-REC-9: no automatic merging. A duplicate is a warning the
    // caller surfaces, not a refusal — the row is still created and
    // the matches ride in the response's `duplicateWarning`.
    const duplicates = await repo.findDuplicates(orgId, {
      email: input.email ?? null,
      phone: input.phone ?? null,
    })

    const row = await repo.transaction(async (tx) => {
      return repo.insert(
        orgId,
        {
          fullName: input.fullName,
          email: input.email ?? null,
          phone: input.phone ?? null,
          source: input.source ?? null,
          // Consent is NOT captured here: it is captured at application
          // creation (D-REC-12), which stamps this row's consent flag.
          consentGiven: false,
          consentGivenAt: null,
          status: "ACTIVE",
          createdBy: actorId,
        },
        tx
      )
    })

    const dto = toApplicantDto(row)
    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.APPLICANT_CREATED, dto.id, {
      duplicateWarning: duplicates.length > 0,
    })
    return ok({
      data: {
        applicant: dto,
        duplicateWarning: duplicates.map((d) => ({
          id: d.id,
          fullName: d.fullName,
          email: d.email,
          phone: d.phone,
        })),
      },
      msg: "Applicant created",
    })
  }

  /* ------------------------------------------------------------------- get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ApplicantDto, Code>> {
    if (!(await can(actorId, P.APPLICANT_READ, orgId)))
      return toFailure(forbidden())

    const row = await repo.findById(orgId, id)
    if (!row) return toFailure(notFound())
    if (!(await inScope(actorId, orgId, row.createdBy)))
      return toFailure(notFound())
    return ok({ data: toApplicantDto(row), msg: "Applicant retrieved" })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: ApplicantOffsetListQuery
  ): Promise<Result<ApplicantOffsetListResponse, Code>> {
    if (!(await can(actorId, P.APPLICANT_LIST, orgId)))
      return toFailure(forbidden())

    const createdBy = await scopeFilter(actorId, orgId)
    const { rows, total } = await repo.list(orgId, {
      status: query.status,
      source: query.source,
      search: query.search || undefined,
      createdBy,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toApplicantDto),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Applicants retrieved",
    })
  }

  /* ---------------------------------------------------------------- update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateApplicantInput
  ): Promise<Result<ApplicantDto, Code>> {
    if (!(await can(actorId, P.APPLICANT_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const patch: ApplicantPatch = {}
    if (input.fullName !== undefined) patch.fullName = input.fullName
    if (input.email !== undefined) patch.email = input.email
    if (input.phone !== undefined) patch.phone = input.phone
    if (input.source !== undefined) patch.source = input.source

    const row = await repo.transaction(async (tx) => {
      const existing = await repo.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      return repo.update(orgId, id, patch, tx)
    })
    if (!row) return toFailure(notFound())

    const dto = toApplicantDto(row)
    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.APPLICANT_UPDATED, dto.id)
    return ok({ data: dto, msg: "Applicant updated" })
  }

  /* ------------------------------------------------------- withdraw consent */

  async function withdrawConsent(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ApplicantDto, Code>> {
    if (!(await can(actorId, P.APPLICANT_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // D-REC-26: withdrawal sets WITHDRAWN and nulls the personal
    // fields in the same transaction; the row and aggregates stay.
    const row = await repo.transaction(async (tx) => {
      const existing = await repo.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (existing.status === "WITHDRAWN") return "already" as const
      return repo.withdrawConsent(orgId, id, tx)
    })
    if (row === null) return toFailure(notFound())
    if (row === "already") {
      return fail({
        error: RecruitmentErrorCode.HR_APPLICANT_WITHDRAWN,
        msg: "Applicant consent was already withdrawn",
      })
    }

    const dto = toApplicantDto(row)
    await audit(
      orgId,
      actorId,
      RECRUITMENT_AUDIT_EVENTS.APPLICANT_CONSENT_WITHDRAWN,
      dto.id
    )
    return ok({ data: dto, msg: "Applicant consent withdrawn" })
  }

  /* ---------------------------------------------------------------- delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.APPLICANT_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const row = await repo.transaction(async (tx) => {
      const existing = await repo.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      const applications = await repo.countApplications(orgId, id, tx)
      if (applications > 0) return "has-applications" as const
      return repo.softDelete(orgId, id, tx)
    })
    if (row === null) return toFailure(notFound())
    if (row === "has-applications") {
      return fail({
        error: RecruitmentErrorCode.HR_APPLICANT_REFERENCED,
        msg: "Applicant has applications and cannot be deleted",
      })
    }

    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.APPLICANT_DELETED, id)
    return ok({ data: { id }, msg: "Applicant deleted" })
  }

  /* ------------------------------------------------------- retention batch */

  /**
   * Retention batch (D-REC-27, AC4): anonymise up to `limit`
   * withdrawn/expired applicants. `periodDays` is the org's retention
   * setting; null (unset) means no period-based removal — only
   * WITHDRAWN applicants are anonymised. Idempotent; a re-run finds
   * nothing to do. No cron/trigger is named yet (open question for
   * Bot-001); the settings surface that will call this is #914.
   */
  async function runRetentionBatch(
    orgId: string,
    periodDays: number | null,
    limit = 100
  ): Promise<{ anonymized: number }> {
    return {
      anonymized: await repo.anonymizeExpired(orgId, limit, periodDays),
    }
  }

  return {
    create,
    get,
    list,
    update,
    withdrawConsent,
    remove,
    runRetentionBatch,
  }
}

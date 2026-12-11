import { fail, ok, type Result } from "@avuny/utils"
import {
  RECRUITMENT_AUDIT_EVENTS,
  RecruitmentErrorCode,
  type CreateOfferInput,
  type OfferDto,
  type OfferOffsetListQuery,
  type OfferOffsetListResponse,
  type OfferStatus,
  type RecordOfferOutcomeInput,
  type UpdateOfferInput,
} from "@avuny/contracts/recruitment"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type PermissionKey,
} from "@avuny/contracts"
import {
  auditSensitiveRead,
  type SensitiveReadSurface,
} from "../hr-security/index.js"
import { RECRUITMENT_PERMISSIONS as P } from "./recruitment.permissions.js"
import type { OfferPatch } from "./offer.repository.js"
import {
  canApproveOffer,
  canApproveOfferStatus,
  canEditOffer,
  canRecordOfferOutcome,
} from "./recruitment.rules.js"
import { toOfferDto, toOfferListItemDto } from "./recruitment.mapper.js"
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
  error: RecruitmentErrorCode.HR_OFFER_NOT_FOUND,
  msg: "Offer not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

export function createOfferService(deps: RecruitmentServiceDeps) {
  const repo = deps.offers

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
   * D-SEC-2/3 — audit an unmasked terms disclosure before returning
   * it. False means the required entry failed: rebuild the DTO
   * masked. Callers emit only when terms are included, after any
   * state-change audit entry.
   */
  const auditSensitive = (
    orgId: string,
    actorId: string,
    resourceId: string,
    surface: SensitiveReadSurface
  ) =>
    auditSensitiveRead(deps.activityLog, {
      orgId,
      actorId,
      action: RECRUITMENT_AUDIT_EVENTS.OFFER_SENSITIVE_READ,
      resourceId,
      grant: P.OFFER_READ_SENSITIVE,
      surface,
    })

  /**
   * Scope filter for list/get (D-EMP-8 pattern). `read_all` bypasses.
   * The live resolver (#464) reads `hr_scope` grants; no scope
     * grant resolves to "own" (created-by the actor only).
   */
  const scopeFilter = async (
    actorId: string,
    orgId: string
  ): Promise<string[] | undefined> => {
    if (await can(actorId, P.OFFER_READ_ALL, orgId)) return undefined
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

  /**
   * Offer terms are sensitive (D-REC-4): detail reads mask the terms
   * unless the caller holds `read_sensitive:hr-offer`. List rows never
   * carry terms at all (the repository select excludes them). Every
   * unmasked disclosure (detail, and create/update/approve/
   * record-outcome responses) first writes a required
   * `hr_offer.sensitive_read` audit entry (D-HR-21, D-SEC-2/3); if
   * that write fails the response is masked instead.
   */
  const includeTerms = (actorId: string, orgId: string) =>
    can(actorId, P.OFFER_READ_SENSITIVE, orgId)

  /* ---------------------------------------------------------------- create */

  async function create(
    actorId: string,
    orgId: string,
    applicationId: string,
    input: CreateOfferInput
  ): Promise<Result<OfferDto, Code>> {
    if (!(await can(actorId, P.OFFER_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const application = await deps.applications.findById(orgId, applicationId)
    if (!application) {
      return fail({
        error: RecruitmentErrorCode.HR_APPLICATION_NOT_FOUND,
        msg: "Application not found",
      })
    }

    const row = await repo.transaction(async (tx) => {
      return repo.insert(
        orgId,
        {
          applicationId,
          status: "DRAFT",
          salaryAmount: input.salaryAmount ?? null,
          salaryCurrency: input.salaryCurrency ?? null,
          startDate: input.startDate ?? null,
          termsNote: input.termsNote ?? null,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
          createdBy: actorId,
          decidedBy: null,
          decidedAt: null,
        },
        tx
      )
    })

    const terms = await includeTerms(actorId, orgId)
    let dto = toOfferDto(row, terms)
    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.OFFER_CREATED, dto.id)
    if (terms && !(await auditSensitive(orgId, actorId, dto.id, "create")))
      dto = toOfferDto(row, false)
    return ok({ data: dto, msg: "Offer created" })
  }

  /* ------------------------------------------------------------------- get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<OfferDto, Code>> {
    if (!(await can(actorId, P.OFFER_READ, orgId)))
      return toFailure(forbidden())

    const row = await repo.findById(orgId, id)
    if (!row) return toFailure(notFound())
    if (!(await inScope(actorId, orgId, row.createdBy)))
      return toFailure(notFound())
    const terms = await includeTerms(actorId, orgId)
    let dto = toOfferDto(row, terms)
    if (terms && !(await auditSensitive(orgId, actorId, row.id, "detail")))
      dto = toOfferDto(row, false)
    return ok({ data: dto, msg: "Offer retrieved" })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    applicationId: string,
    query: OfferOffsetListQuery
  ): Promise<Result<OfferOffsetListResponse, Code>> {
    if (!(await can(actorId, P.OFFER_LIST, orgId)))
      return toFailure(forbidden())

    const application = await deps.applications.findById(orgId, applicationId)
    if (!application) {
      return fail({
        error: RecruitmentErrorCode.HR_APPLICATION_NOT_FOUND,
        msg: "Application not found",
      })
    }

    const createdBy = await scopeFilter(actorId, orgId)
    const { rows, total } = await repo.list(orgId, {
      applicationId,
      status: query.status,
      createdBy,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toOfferListItemDto),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
      msg: "Offers retrieved",
    })
  }

  /* ---------------------------------------------------------------- update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateOfferInput
  ): Promise<Result<OfferDto, Code>> {
    if (!(await can(actorId, P.OFFER_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // Terms change only while DRAFT (D-REC-24).
    const patch: OfferPatch = {}
    if (input.salaryAmount !== undefined)
      patch.salaryAmount = input.salaryAmount
    if (input.salaryCurrency !== undefined)
      patch.salaryCurrency = input.salaryCurrency
    if (input.startDate !== undefined) patch.startDate = input.startDate
    if (input.termsNote !== undefined) patch.termsNote = input.termsNote
    if (input.expiresAt !== undefined)
      patch.expiresAt = input.expiresAt ? new Date(input.expiresAt) : null

    const row = await repo.transaction(async (tx) => {
      const existing = await repo.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (!canEditOffer(existing.status as OfferStatus)) return "not-draft" as const
      return repo.update(orgId, id, patch, tx)
    })
    if (row === null) return toFailure(notFound())
    if (row === "not-draft") {
      return fail({
        error: RecruitmentErrorCode.HR_OFFER_INVALID_STATE,
        msg: "Offer terms can only change while the offer is a draft",
      })
    }

    const terms = await includeTerms(actorId, orgId)
    let dto = toOfferDto(row, terms)
    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.OFFER_UPDATED, dto.id)
    if (terms && !(await auditSensitive(orgId, actorId, dto.id, "update")))
      dto = toOfferDto(row, false)
    return ok({ data: dto, msg: "Offer updated" })
  }

  /* ---------------------------------------------------------------- delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<{ id: string }, Code>> {
    if (!(await can(actorId, P.OFFER_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const row = await repo.transaction(async (tx) => {
      const existing = await repo.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (existing.status !== "DRAFT") return "not-draft" as const
      return repo.softDelete(orgId, id, tx)
    })
    if (row === null) return toFailure(notFound())
    if (row === "not-draft") {
      return fail({
        error: RecruitmentErrorCode.HR_OFFER_INVALID_STATE,
        msg: "Only a draft offer can be deleted",
      })
    }

    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.OFFER_DELETED, id)
    return ok({ data: { id }, msg: "Offer deleted" })
  }

  /* --------------------------------------------------------------- approve */

  async function approve(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<OfferDto, Code>> {
    if (!(await can(actorId, P.OFFER_APPROVE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const row = await repo.transaction(async (tx) => {
      const existing = await repo.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      // H12 (D-REC-4): the creator cannot approve their own offer.
      if (!canApproveOffer(existing.createdBy, actorId))
        return "self-approval" as const
      if (!canApproveOfferStatus(existing.status as OfferStatus))
        return "not-draft" as const
      return repo.update(orgId, id, { status: "SENT" }, tx)
    })
    if (row === null) return toFailure(notFound())
    if (row === "self-approval") {
      return fail({
        error: RecruitmentErrorCode.HR_OFFER_SELF_APPROVAL,
        msg: "The offer creator cannot approve their own offer",
      })
    }
    if (row === "not-draft") {
      return fail({
        error: RecruitmentErrorCode.HR_OFFER_INVALID_STATE,
        msg: "Only a draft offer can be approved",
      })
    }

    const terms = await includeTerms(actorId, orgId)
    let dto = toOfferDto(row, terms)
    await audit(orgId, actorId, RECRUITMENT_AUDIT_EVENTS.OFFER_APPROVED, dto.id)
    if (terms && !(await auditSensitive(orgId, actorId, dto.id, "approve")))
      dto = toOfferDto(row, false)
    return ok({ data: dto, msg: "Offer approved" })
  }

  /* -------------------------------------------------------- record outcome */

  async function recordOutcome(
    actorId: string,
    orgId: string,
    id: string,
    input: RecordOfferOutcomeInput
  ): Promise<Result<OfferDto, Code>> {
    if (!(await can(actorId, P.OFFER_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const row = await repo.transaction(async (tx) => {
      const existing = await repo.findById(orgId, id, tx, { lock: true })
      if (!existing) return null
      if (!canRecordOfferOutcome(existing.status as OfferStatus))
        return "not-sent" as const
      return repo.update(
        orgId,
        id,
        { status: input.outcome, decidedBy: actorId, decidedAt: new Date() },
        tx
      )
    })
    if (row === null) return toFailure(notFound())
    if (row === "not-sent") {
      return fail({
        error: RecruitmentErrorCode.HR_OFFER_INVALID_STATE,
        msg: "Only a sent offer can have an outcome recorded",
      })
    }

    const terms = await includeTerms(actorId, orgId)
    let dto = toOfferDto(row, terms)
    await audit(
      orgId,
      actorId,
      RECRUITMENT_AUDIT_EVENTS.OFFER_OUTCOME_RECORDED,
      dto.id,
      { outcome: input.outcome }
    )
    if (
      terms &&
      !(await auditSensitive(orgId, actorId, dto.id, "record_outcome"))
    )
      dto = toOfferDto(row, false)
    return ok({ data: dto, msg: "Offer outcome recorded" })
  }

  return { create, get, list, update, remove, approve, recordOutcome }
}

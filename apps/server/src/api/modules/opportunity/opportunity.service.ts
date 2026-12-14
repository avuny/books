import { decodeCursor, fail, ok, toCursorPage, type Result } from "@avuny/utils"
import {
  OPPORTUNITY_AUDIT_EVENTS,
  OpportunityErrorCode,
  OpportunityOptionCursorSchema,
  PIPELINE_REPORT_AGING_BUCKETS,
  type CreateOpportunityInput,
  type DeleteOpportunityResponse,
  type LoseOpportunityInput,
  type MoveStageInput,
  type OpportunityDto,
  type OpportunityOffsetListQuery,
  type OpportunityOffsetListResponse,
  type OpportunityStage,
  type PipelineReportAgingBucket,
  type PipelineReportQuery,
  type PipelineReportResponse,
  type PipelineResponse,
  type UpdateOpportunityInput,
} from "@avuny/contracts/opportunity"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type OptionListResponse,
  type PermissionKey,
} from "@avuny/contracts"
import type { Tx } from "@avuny/db"
import {
  toOpportunityDto,
  toOpportunityListItemDto,
} from "./opportunity.mapper.js"
import { OPPORTUNITY_PERMISSIONS as P } from "./opportunity.permissions.js"
import type { OpportunityPatch } from "./opportunity.repository.js"
import {
  canAdvance,
  canLose,
  canReopen,
  canWin,
  agingBucket,
  daysBetween,
  hasLostReason,
  mapPartyNotActiveReason,
  parseAmountMinor,
  patchHasForbiddenField,
  winRateValue,
} from "./opportunity.rules.js"
import type { OpportunityServiceDeps } from "./opportunity.types.js"

type Code = OpportunityErrorCode | RoleErrorCode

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
  error: OpportunityErrorCode.CRM_MODULE_DISABLED,
  msg: "CRM is disabled for this organization",
})

const notFound = (): Failure => ({
  ok: false as const,
  error: OpportunityErrorCode.CRM_OPPORTUNITY_NOT_FOUND,
  msg: "Deal not found",
})

const leadNotFound = (): Failure => ({
  ok: false as const,
  error: OpportunityErrorCode.CRM_LEAD_NOT_FOUND,
  msg: "Lead not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

export function createOpportunityService(deps: OpportunityServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, {
      resourceId: orgId,
      orgId,
    })

  /**
   * Service-level module gate (LP0: no requireModule helper). Permission
   * is checked BEFORE the gate. Reads are not gated — only writes.
   */
  const assertModuleEnabled = async (orgId: string): Promise<Outcome<true>> => {
    const states = await deps.modules.getModuleStates(orgId)
    if (states["crm"] !== "enabled") return moduleDisabled()
    return { ok: true as const, value: true as const }
  }

  const audit = (
    orgId: string,
    actorId: string,
    action: ActivityLogAction,
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => deps.activityLog.log({ orgId, actorId, action, resourceId, metadata })

  /* ------------------------------------------------------------------ create */

  async function create(
    actorId: string,
    orgId: string,
    input: CreateOpportunityInput
  ): Promise<Result<OpportunityDto, Code>> {
    if (!(await can(actorId, P.CREATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // DEAL-R3: the route schema already enforces the wire form; this is
    // the service-level check for direct callers.
    const amountMinor = parseAmountMinor(input.amountMinor)
    if (amountMinor === null) {
      return toFailure(
        stop(OpportunityErrorCode.CRM_AMOUNT_INVALID, "The amount is invalid")
      )
    }

    // DEAL-R2: the Deal's single parent must exist in this organization.
    const lead = await deps.leads.findById(orgId, input.leadId)
    if (!lead) return toFailure(leadNotFound())

    const row = await repo.transaction(async (tx) => {
      return repo.insert(
        orgId,
        {
          leadId: input.leadId,
          // The Lead is converted already: the Deal inherits its Party
          // (SPEC §2.3). Otherwise party_id stays null until conversion.
          partyId: lead.convertedPartyId,
          ownerId: input.ownerId,
          title: input.title,
          amountMinor,
          currencyCode: input.currencyCode,
          // Initial stage is always PROSPECTING, set by the service (DEAL-R6).
          stage: "PROSPECTING",
          expectedCloseDate: input.expectedCloseDate ?? null,
          lostReason: null,
          wonAt: null,
          lostAt: null,
        },
        tx
      )
    })

    const dto = toOpportunityDto(row)
    await audit(orgId, actorId, OPPORTUNITY_AUDIT_EVENTS.CREATED, dto.id)
    return ok({ data: dto, msg: "Deal created" })
  }

  /* ------------------------------------------------------------------ get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<OpportunityDto, Code>> {
    if (!(await can(actorId, P.READ, orgId))) return toFailure(forbidden())

    const row = await repo.findById(orgId, id)
    if (!row) return toFailure(notFound())
    return ok({ data: toOpportunityDto(row), msg: "Deal retrieved" })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: OpportunityOffsetListQuery
  ): Promise<Result<OpportunityOffsetListResponse, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    const { rows, total } = await repo.list(orgId, {
      stage: query.stage,
      ownerId: query.ownerId,
      leadId: query.leadId,
      partyId: query.partyId,
      closeFrom: query.closeFrom,
      closeTo: query.closeTo,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toOpportunityListItemDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Deals retrieved",
    })
  }

  /* ------------------------------------------------------------------ listOptions */

  async function listOptions(
    actorId: string,
    orgId: string,
    query: { limit: number; cursor?: string; search?: string }
  ): Promise<Result<OptionListResponse, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    const after = decodeCursor(query.cursor, OpportunityOptionCursorSchema)
    const rows = await repo.listOptions(orgId, {
      search: query.search,
      after,
      limit: query.limit + 1,
    })
    const page = toCursorPage(rows, query.limit, (row) => ({
      name: row.sortKey,
      id: row.id,
    }))
    return ok({
      data: {
        items: page.items.map((r) => ({ id: r.id, name: r.name })),
        nextCursor: page.nextCursor,
      },
      msg: "Deal options retrieved",
    })
  }

  /* ------------------------------------------------------------------ update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateOpportunityInput,
    raw?: unknown
  ): Promise<Result<OpportunityDto, Code>> {
    if (!(await can(actorId, P.UPDATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // DEAL-R6 / DEAL-R2: a stage or leadId field in the patch is
    // rejected, even though UpdateOpportunitySchema strips it. The route
    // passes the raw body.
    if (patchHasForbiddenField(raw ?? input)) {
      return toFailure(
        stop(
          OpportunityErrorCode.CRM_INVALID_TRANSITION,
          "Deal stage can only change through advance, win, lose or reopen, and lead_id cannot change"
        )
      )
    }

    // DEAL-R3: service-level amount check for direct callers.
    let amountMinor: number | undefined
    if (input.amountMinor !== undefined) {
      const parsed = parseAmountMinor(input.amountMinor)
      if (parsed === null) {
        return toFailure(
          stop(OpportunityErrorCode.CRM_AMOUNT_INVALID, "The amount is invalid")
        )
      }
      amountMinor = parsed
    }

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<OpportunityDto>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()

        const patch: OpportunityPatch = {}
        if (input.ownerId !== undefined) patch.ownerId = input.ownerId
        if (input.title !== undefined) patch.title = input.title
        if (amountMinor !== undefined) patch.amountMinor = amountMinor
        if (input.currencyCode !== undefined)
          patch.currencyCode = input.currencyCode
        if (input.expectedCloseDate !== undefined)
          patch.expectedCloseDate = input.expectedCloseDate

        const updated = await repo.update(orgId, id, patch, tx)
        if (!updated) return notFound()
        return { ok: true, value: toOpportunityDto(updated) }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, OPPORTUNITY_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateOpportunityInput] !== undefined
      ),
    })
    return ok({ data: outcome.value, msg: "Deal updated" })
  }

  /* ------------------------------------------------------------------ delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteOpportunityResponse, Code>> {
    if (!(await can(actorId, P.DELETE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ id: string; stage: OpportunityStage }>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()

        // SPEC §8: delete is rejected for a WON Deal.
        if (current.stage === "WON") {
          return stop(
            OpportunityErrorCode.CRM_INVALID_TRANSITION,
            "A won deal cannot be deleted"
          )
        }

        const deleted = await repo.softDelete(orgId, id, tx)
        if (!deleted) return notFound()
        return {
          ok: true,
          value: { id, stage: current.stage as OpportunityStage },
        }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, OPPORTUNITY_AUDIT_EVENTS.DELETED, id, {
      from: outcome.value.stage,
    })
    return ok({ data: { id }, msg: "Deal deleted" })
  }

  /* ------------------------------------------------------------------ advance */

  async function advance(
    actorId: string,
    orgId: string,
    id: string,
    input: MoveStageInput
  ): Promise<Result<OpportunityDto, Code>> {
    if (!(await can(actorId, P.UPDATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (
        tx
      ): Promise<Outcome<{ dto: OpportunityDto; from: OpportunityStage }>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()
        const from = current.stage as OpportunityStage
        if (!canAdvance(from, input.stage)) {
          return stop(
            OpportunityErrorCode.CRM_INVALID_TRANSITION,
            "This deal cannot move to that stage from its current stage"
          )
        }
        const updated = await repo.update(orgId, id, { stage: input.stage }, tx)
        if (!updated) return notFound()
        return {
          ok: true,
          value: { dto: toOpportunityDto(updated), from },
        }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, OPPORTUNITY_AUDIT_EVENTS.ADVANCED, id, {
      from: outcome.value.from,
      to: input.stage,
    })
    return ok({ data: outcome.value.dto, msg: "Deal moved" })
  }

  /* ------------------------------------------------------------------ win */

  async function win(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<OpportunityDto, Code>> {
    if (!(await can(actorId, P.WIN, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const current = await repo.findById(orgId, id)
    if (!current) return toFailure(notFound())
    if (!canWin(current.stage as OpportunityStage)) {
      return toFailure(
        stop(
          OpportunityErrorCode.CRM_INVALID_TRANSITION,
          "Only a deal in negotiation can be won"
        )
      )
    }
    // DEAL-R5: a win requires a converted Party.
    if (!current.partyId) {
      return toFailure(
        stop(
          OpportunityErrorCode.CRM_WIN_REQUIRES_CONVERTED_PARTY,
          "Only a deal with a converted customer can be won"
        )
      )
    }
    // The linked Party must still have an active CUSTOMER role.
    const active = await deps.party.assertActiveCustomer(orgId, current.partyId)
    if (!active.ok) {
      return toFailure(
        stop(
          mapPartyNotActiveReason(active.reason),
          "The linked customer is no longer active"
        )
      )
    }

    const outcome = await repo.transaction(
      async (
        tx
      ): Promise<Outcome<{ dto: OpportunityDto; from: OpportunityStage }>> => {
        // Re-check under lock: another win may have landed while the
        // Party was being verified.
        const latest = await repo.findById(orgId, id, tx, { lock: true })
        if (!latest) return notFound()
        if (!canWin(latest.stage as OpportunityStage)) {
          return stop(
            OpportunityErrorCode.CRM_INVALID_TRANSITION,
            "Only a deal in negotiation can be won"
          )
        }
        if (!latest.partyId) {
          return stop(
            OpportunityErrorCode.CRM_WIN_REQUIRES_CONVERTED_PARTY,
            "Only a deal with a converted customer can be won"
          )
        }
        const updated = await repo.update(
          orgId,
          id,
          { stage: "WON", wonAt: new Date() },
          tx
        )
        if (!updated) return notFound()
        return {
          ok: true,
          value: { dto: toOpportunityDto(updated), from: "NEGOTIATION" },
        }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    // DEAL-R5 / D-CRM-5 interim: a win creates no Sales document.
    await audit(orgId, actorId, OPPORTUNITY_AUDIT_EVENTS.WON, id, {
      from: outcome.value.from,
      to: "WON",
    })
    return ok({ data: outcome.value.dto, msg: "Deal won" })
  }

  /* ------------------------------------------------------------------ lose */

  async function lose(
    actorId: string,
    orgId: string,
    id: string,
    input: LoseOpportunityInput
  ): Promise<Result<OpportunityDto, Code>> {
    if (!(await can(actorId, P.LOSE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // DEAL-R5: a non-empty reason is required.
    if (!hasLostReason(input.reason)) {
      return toFailure(
        stop(
          OpportunityErrorCode.CRM_LOST_REASON_REQUIRED,
          "A reason is required to lose a deal"
        )
      )
    }

    const outcome = await repo.transaction(
      async (
        tx
      ): Promise<Outcome<{ dto: OpportunityDto; from: OpportunityStage }>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()
        if (!canLose(current.stage as OpportunityStage)) {
          return stop(
            OpportunityErrorCode.CRM_INVALID_TRANSITION,
            "Only a deal in negotiation can be lost"
          )
        }
        const updated = await repo.update(
          orgId,
          id,
          {
            stage: "LOST",
            lostReason: input.reason.trim(),
            lostAt: new Date(),
          },
          tx
        )
        if (!updated) return notFound()
        return {
          ok: true,
          value: { dto: toOpportunityDto(updated), from: "NEGOTIATION" },
        }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, OPPORTUNITY_AUDIT_EVENTS.LOST, id, {
      from: outcome.value.from,
      to: "LOST",
    })
    return ok({ data: outcome.value.dto, msg: "Deal marked as lost" })
  }

  /* ------------------------------------------------------------------ reopen */

  async function reopen(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<OpportunityDto, Code>> {
    if (!(await can(actorId, P.UPDATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<OpportunityDto>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()
        if (!canReopen(current.stage as OpportunityStage)) {
          return stop(
            OpportunityErrorCode.CRM_INVALID_TRANSITION,
            "Only a lost deal can be reopened"
          )
        }
        const updated = await repo.update(
          orgId,
          id,
          { stage: "NEGOTIATION", lostReason: null, lostAt: null },
          tx
        )
        if (!updated) return notFound()
        return { ok: true, value: toOpportunityDto(updated) }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, OPPORTUNITY_AUDIT_EVENTS.REOPENED, id, {
      from: "LOST",
      to: "NEGOTIATION",
    })
    return ok({ data: outcome.value, msg: "Deal reopened" })
  }

  /* ------------------------------------------------------------------ pipeline */

  async function pipeline(
    actorId: string,
    orgId: string
  ): Promise<Result<PipelineResponse, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    const { summaries, items } = await repo.pipeline(orgId)
    return ok({
      data: {
        stages: summaries,
        items: items.map(toOpportunityListItemDto),
      },
      msg: "Pipeline retrieved",
    })
  }

  /* ------------------------------------------------------------------ report */

  /**
   * Pipeline report (SPEC §10, DEAL-P4-01): win rate, average deal size
   * and aging. A read like the pipeline endpoint: permission-gated, not
   * module-gated (data stays readable while CRM is disabled). `now` is
   * injectable so the aging buckets are testable without a clock fake.
   */
  async function report(
    actorId: string,
    orgId: string,
    query: PipelineReportQuery,
    now: Date = new Date()
  ): Promise<Result<PipelineReportResponse, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    // `from` is the start of its day (inclusive); `to` covers its whole
    // day, so the exclusive bound is the next midnight.
    const from = query.from
      ? new Date(`${query.from}T00:00:00.000Z`)
      : undefined
    const toExclusive = query.to
      ? new Date(new Date(`${query.to}T00:00:00.000Z`).getTime() + 86_400_000)
      : undefined

    const data = await repo.report(orgId, {
      from,
      toExclusive,
      ownerId: query.ownerId,
    })

    const countBuckets = (dates: Date[]) => {
      const counts = new Map<PipelineReportAgingBucket, number>(
        PIPELINE_REPORT_AGING_BUCKETS.map((bucket) => [bucket, 0])
      )
      for (const date of dates) {
        const bucket = agingBucket(daysBetween(date, now))
        counts.set(bucket, (counts.get(bucket) ?? 0) + 1)
      }
      return PIPELINE_REPORT_AGING_BUCKETS.map((bucket) => ({
        bucket,
        count: counts.get(bucket) ?? 0,
      }))
    }

    return ok({
      data: {
        winRate: {
          won: data.closed.won,
          lost: data.closed.lost,
          rate: winRateValue(data.closed.won, data.closed.lost),
          byOwner: data.closed.byOwner.map((owner) => ({
            ownerId: owner.ownerId,
            won: owner.won,
            lost: owner.lost,
            rate: winRateValue(owner.won, owner.lost),
          })),
        },
        averageDealSize: data.averageDealSize,
        aging: {
          byAge: countBuckets(data.openDeals.map((d) => d.createdAt)),
          byStageAge: countBuckets(data.openDeals.map((d) => d.stageEnteredAt)),
        },
      },
      msg: "Pipeline report retrieved",
    })
  }

  /* ------------------------------------------------------------------ linkConvertedParty */

  /**
   * Internal integration: called by lead conversion (SPEC §2.3) after
   * the convert permission + gate checks, inside the conversion
   * transaction. No permission check here.
   */
  async function linkConvertedParty(
    orgId: string,
    leadId: string,
    partyId: string,
    tx?: Tx
  ): Promise<void> {
    await repo.setPartyForLeadDeals(orgId, leadId, partyId, tx)
  }

  return {
    create,
    get,
    list,
    listOptions,
    update,
    delete: remove,
    advance,
    win,
    lose,
    reopen,
    pipeline,
    report,
    linkConvertedParty,
  }
}

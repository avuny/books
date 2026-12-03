import { decodeCursor, fail, ok, toCursorPage, type Result } from "@avuny/utils"
import {
  CAMPAIGN_AUDIT_EVENTS,
  CampaignErrorCode,
  CampaignOptionCursorSchema,
  type AddRecipientInput,
  type CampaignDto,
  type CampaignOffsetListQuery,
  type CampaignOffsetListResponse,
  type CampaignOptionsQuery,
  type CampaignRecipientOffsetListQuery,
  type CampaignRecipientOffsetListResponse,
  type CampaignReport,
  type CampaignStatus,
  type CreateCampaignInput,
  type DeleteCampaignResponse,
  type UpdateCampaignInput,
} from "@avuny/contracts/campaign"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type OptionListResponse,
  type PermissionKey,
} from "@avuny/contracts"
import {
  toCampaignDto,
  toCampaignListItemDto,
  toCampaignRecipientDto,
} from "./campaign.mapper.js"
import { CAMPAIGN_PERMISSIONS as P } from "./campaign.permissions.js"
import type { CampaignPatch } from "./campaign.repository.js"
import type { CampaignAggregateRow } from "./campaign.repository.js"
import {
  campaignRules,
  canTransitionCampaign,
  hasExactlyOneAddressee,
  hasValidCostPair,
  isAttributableStatus,
  patchHasStatus,
} from "./campaign.rules.js"
import type { CampaignServiceDeps } from "./campaign.types.js"

type Code = CampaignErrorCode | RoleErrorCode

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
  error: CampaignErrorCode.CRM_MODULE_DISABLED,
  msg: "CRM is disabled for this organization",
})

const notFound = (): Failure => ({
  ok: false as const,
  error: CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND,
  msg: "Campaign not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

export function createCampaignService(deps: CampaignServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, {
      resourceId: orgId,
      orgId,
    })

  /**
   * Service-level module gate (lead LP0 pattern). Permission is checked
   * BEFORE the gate. Reads are not gated — only writes.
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
    input: CreateCampaignInput
  ): Promise<Result<CampaignDto, Code>> {
    if (!(await can(actorId, P.CREATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // CAM-R8: cost and currency travel together.
    if (!hasValidCostPair(input.costMinor, input.currencyCode)) {
      return toFailure(
        stop(
          CampaignErrorCode.CRM_CAMPAIGN_COST_INVALID,
          "Cost and currency must be supplied together"
        )
      )
    }

    // CAM-R4: creating a campaign sends nothing, enrols nobody, writes
    // no Party row — it inserts exactly one campaign row.
    // DOCUMENT-QUOTAS.md rule 8: the campaign row and its quota unit
    // commit together, on first save, so a refused or failed create
    // consumes nothing. A refusal throws so the row does not commit.
    class QuotaRefused extends Error {}
    let row: CampaignAggregateRow
    try {
      row = await repo.transaction(async (tx) => {
        const inserted = await repo.insert(
          orgId,
          {
            name: input.name,
            channel: input.channel,
            // Initial status is always DRAFT, set by the service (CAM-R5).
            status: "DRAFT",
            startDate: input.startDate ?? null,
            endDate: input.endDate ?? null,
            costMinor:
              input.costMinor === undefined || input.costMinor === null
                ? null
                : Number(input.costMinor),
            currencyCode: input.currencyCode ?? null,
            ownerId: input.ownerId,
          },
          tx
        )
        if (deps.quota) {
          const q = await deps.quota.consume(tx, {
            orgId,
            documentId: inserted.id,
          })
          if (!q.ok) throw new QuotaRefused()
        }
        const aggregate = await repo.findById(orgId, inserted.id, tx)
        if (!aggregate) throw new Error("Campaign insert returned no row")
        return aggregate
      })
    } catch (err) {
      if (err instanceof QuotaRefused) {
        return toFailure(
          stop(
            CampaignErrorCode.CRM_CAMPAIGN_LIMIT_REACHED,
            "You have reached this month's limit of campaigns for your plan"
          )
        )
      }
      throw err
    }

    const dto = toCampaignDto(row)
    await audit(orgId, actorId, CAMPAIGN_AUDIT_EVENTS.CREATED, dto.id)
    return ok({ data: dto, msg: "Campaign created" })
  }

  /* ------------------------------------------------------------------ get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<CampaignDto, Code>> {
    if (!(await can(actorId, P.READ, orgId))) return toFailure(forbidden())

    const row = await repo.findById(orgId, id)
    if (!row) return toFailure(notFound())
    return ok({ data: toCampaignDto(row), msg: "Campaign retrieved" })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: CampaignOffsetListQuery
  ): Promise<Result<CampaignOffsetListResponse, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    const { rows, total } = await repo.list(orgId, {
      status: query.status,
      channel: query.channel,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toCampaignListItemDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Campaigns retrieved",
    })
  }

  /* ------------------------------------------------------------------ listOptions */

  async function listOptions(
    actorId: string,
    orgId: string,
    query: CampaignOptionsQuery
  ): Promise<Result<OptionListResponse, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    const after = decodeCursor(query.cursor, CampaignOptionCursorSchema)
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
      msg: "Campaign options retrieved",
    })
  }

  /* ------------------------------------------------------------------ update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateCampaignInput,
    raw?: unknown
  ): Promise<Result<CampaignDto, Code>> {
    if (!(await can(actorId, P.UPDATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // CAM-R5: a status field in the patch is rejected, even though
    // UpdateCampaignSchema strips it. The route passes the raw body.
    if (patchHasStatus(raw ?? input)) {
      return toFailure(
        stop(
          CampaignErrorCode.CRM_INVALID_TRANSITION,
          "Campaign status can only change through activate, complete or cancel"
        )
      )
    }

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<CampaignDto>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()

        // CAM-R8: the pairing is evaluated against the merged values —
        // clearing one half without the other is rejected.
        let mergedCost: string | null
        if (input.costMinor !== undefined) {
          mergedCost = input.costMinor
        } else if (current.costMinor === null) {
          mergedCost = null
        } else {
          mergedCost = String(current.costMinor)
        }
        const mergedCurrency =
          input.currencyCode !== undefined
            ? input.currencyCode
            : current.currencyCode
        if (!hasValidCostPair(mergedCost, mergedCurrency)) {
          return stop(
            CampaignErrorCode.CRM_CAMPAIGN_COST_INVALID,
            "Cost and currency must be supplied together"
          )
        }

        const patch: CampaignPatch = {}
        if (input.name !== undefined) patch.name = input.name
        if (input.channel !== undefined) patch.channel = input.channel
        if (input.startDate !== undefined)
          patch.startDate = input.startDate
        if (input.endDate !== undefined) patch.endDate = input.endDate
        if (input.costMinor !== undefined)
          patch.costMinor =
            input.costMinor === null ? null : Number(input.costMinor)
        if (input.currencyCode !== undefined)
          patch.currencyCode = input.currencyCode
        if (input.ownerId !== undefined) patch.ownerId = input.ownerId

        const updated = await repo.update(orgId, id, patch, tx)
        if (!updated) return notFound()
        const aggregate = await repo.findById(orgId, id, tx)
        if (!aggregate) return notFound()
        return { ok: true, value: toCampaignDto(aggregate) }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, CAMPAIGN_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateCampaignInput] !== undefined
      ),
    })
    return ok({ data: outcome.value, msg: "Campaign updated" })
  }

  /* ------------------------------------------------------------------ delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteCampaignResponse, Code>> {
    if (!(await can(actorId, P.DELETE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ id: string; status: CampaignStatus }>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()

        // SPEC §8: soft-delete only; recipients and attributed Leads are
        // retained — the repository deletes no child row.
        const deleted = await repo.softDelete(orgId, id, tx)
        if (!deleted) return notFound()
        return {
          ok: true,
          value: { id, status: current.status as CampaignStatus },
        }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, CAMPAIGN_AUDIT_EVENTS.DELETED, id, {
      from: outcome.value.status,
    })
    return ok({ data: { id }, msg: "Campaign deleted" })
  }

  /* ------------------------------------------------------------------ restore */

  /**
   * Restore a soft-deleted campaign (SPEC §6.2): clears `deleted_at`,
   * restoring the exact prior state (CAM-R6). No HTTP route in v1.
   */
  async function restore(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<CampaignDto, Code>> {
    if (!(await can(actorId, P.DELETE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const restored = await repo.restore(orgId, id)
    if (!restored) return toFailure(notFound())
    const aggregate = await repo.findById(orgId, id)
    if (!aggregate) return toFailure(notFound())
    await audit(orgId, actorId, CAMPAIGN_AUDIT_EVENTS.UPDATED, id, {
      changedFields: ["deletedAt"],
    })
    return ok({ data: toCampaignDto(aggregate), msg: "Campaign restored" })
  }

  /* ------------------------------------------------- lifecycle transitions */

  async function transition(
    actorId: string,
    orgId: string,
    id: string,
    to: CampaignStatus,
    event: ActivityLogAction,
    verb: string
  ): Promise<Result<CampaignDto, Code>> {
    if (!(await can(actorId, P.UPDATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ dto: CampaignDto; from: CampaignStatus }>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()
        const from = current.status as CampaignStatus
        if (!canTransitionCampaign(from, to)) {
          return stop(
            CampaignErrorCode.CRM_INVALID_TRANSITION,
            `This campaign cannot move from ${from} to ${to}`
          )
        }
        const updated = await repo.update(orgId, id, { status: to }, tx)
        if (!updated) return notFound()
        const aggregate = await repo.findById(orgId, id, tx)
        if (!aggregate) return notFound()
        return { ok: true, value: { dto: toCampaignDto(aggregate), from } }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, event, id, {
      from: outcome.value.from,
      to,
    })
    return ok({ data: outcome.value.dto, msg: `Campaign ${verb}` })
  }

  const activate = (actorId: string, orgId: string, id: string) =>
    transition(actorId, orgId, id, "ACTIVE", CAMPAIGN_AUDIT_EVENTS.ACTIVATED, "activated")

  const complete = (actorId: string, orgId: string, id: string) =>
    transition(actorId, orgId, id, "COMPLETED", CAMPAIGN_AUDIT_EVENTS.COMPLETED, "completed")

  const cancel = (actorId: string, orgId: string, id: string) =>
    transition(actorId, orgId, id, "CANCELLED", CAMPAIGN_AUDIT_EVENTS.CANCELLED, "cancelled")

  /* -------------------------------------------------------------- recipients */

  async function listRecipients(
    actorId: string,
    orgId: string,
    campaignId: string,
    query: CampaignRecipientOffsetListQuery
  ): Promise<Result<CampaignRecipientOffsetListResponse, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    const campaign = await repo.findById(orgId, campaignId)
    if (!campaign) return toFailure(notFound())

    const { rows, total } = await repo.listRecipients(orgId, campaignId, {
      page: query.page,
      pageSize: query.pageSize,
    })

    // Party display names resolve through the Party port (best-effort:
    // a null means unresolvable here, never a failed request). Lead
    // names come from the repository join.
    const items = []
    for (const row of rows) {
      const partyName =
        row.partyId !== null
          ? await deps.party.getCustomerDisplayName(actorId, orgId, row.partyId)
          : null
      items.push(toCampaignRecipientDto(row, partyName))
    }

    return ok({
      data: { items, page: query.page, pageSize: query.pageSize, total },
      msg: "Campaign recipients retrieved",
    })
  }

  async function addRecipient(
    actorId: string,
    orgId: string,
    campaignId: string,
    input: AddRecipientInput
  ): Promise<Result<CampaignDto, Code>> {
    if (!(await can(actorId, P.UPDATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // CAM-R3: exactly one addressee per enrolment.
    if (!hasExactlyOneAddressee(input)) {
      return toFailure(
        stop(
          CampaignErrorCode.CRM_CAMPAIGN_RECIPIENT_REQUIRED,
          "Enrol exactly one addressee: a lead or a converted customer"
        )
      )
    }

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ id: string; addresseeId: string }>> => {
        const campaign = await repo.findById(orgId, campaignId, tx, {
          lock: true,
        })
        if (!campaign) return notFound()

        // §3.1: a COMPLETED / CANCELLED campaign's recipient list is frozen.
        if (!isAttributableStatus(campaign.status as CampaignStatus)) {
          return stop(
            CampaignErrorCode.CRM_CAMPAIGN_FROZEN,
            "This campaign is completed or cancelled, so its recipient list cannot change"
          )
        }

        // CAM-R3: the addressee MUST exist in this organization. A Lead
        // is checked against crm_leads here (same CRM family); a Party
        // MUST have an active CUSTOMER role, resolved via the Party
        // service — the campaign never queries Party tables.
        if (input.leadId) {
          const lead = await repo.findLeadById(orgId, input.leadId, tx)
          if (!lead) {
            return stop(
              CampaignErrorCode.CRM_CAMPAIGN_RECIPIENT_INVALID,
              "The lead does not exist in this organization"
            )
          }
        } else if (input.partyId) {
          const active = await deps.party.assertActiveCustomer(
            orgId,
            input.partyId
          )
          if (!active.ok) {
            return stop(
              CampaignErrorCode.CRM_CAMPAIGN_RECIPIENT_INVALID,
              "The party does not exist or is not a converted customer"
            )
          }
        }

        // CAM-R3: the same addressee cannot be enrolled twice.
        const existing = await repo.findRecipientByAddressee(
          orgId,
          campaignId,
          { leadId: input.leadId, partyId: input.partyId },
          tx
        )
        if (existing) {
          return stop(
            CampaignErrorCode.CRM_CAMPAIGN_RECIPIENT_DUPLICATE,
            "This addressee is already a recipient of the campaign"
          )
        }

        const inserted = await repo.insertRecipient(
          orgId,
          {
            campaignId,
            leadId: input.leadId ?? null,
            partyId: input.partyId ?? null,
          },
          tx
        )
        if (!inserted.ok) {
          return stop(
            CampaignErrorCode.CRM_CAMPAIGN_RECIPIENT_DUPLICATE,
            "This addressee is already a recipient of the campaign"
          )
        }
        return {
          ok: true,
          value: {
            id: inserted.row.id,
            addresseeId: input.leadId ?? (input.partyId as string),
          },
        }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, CAMPAIGN_AUDIT_EVENTS.RECIPIENT_ADDED, campaignId, {
      recipientId: outcome.value.id,
      addresseeId: outcome.value.addresseeId,
    })
    const aggregate = await repo.findById(orgId, campaignId)
    if (!aggregate) return toFailure(notFound())
    return ok({ data: toCampaignDto(aggregate), msg: "Recipient added" })
  }

  async function removeRecipient(
    actorId: string,
    orgId: string,
    campaignId: string,
    recipientId: string
  ): Promise<Result<CampaignDto, Code>> {
    if (!(await can(actorId, P.UPDATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ recipientId: string }>> => {
        const campaign = await repo.findById(orgId, campaignId, tx, {
          lock: true,
        })
        if (!campaign) return notFound()

        // §3.1: a COMPLETED / CANCELLED campaign's recipient list is frozen.
        if (!isAttributableStatus(campaign.status as CampaignStatus)) {
          return stop(
            CampaignErrorCode.CRM_CAMPAIGN_FROZEN,
            "This campaign is completed or cancelled, so its recipient list cannot change"
          )
        }

        // Hard delete of the recipient row only (SPEC §3.2).
        const deleted = await repo.deleteRecipient(
          orgId,
          campaignId,
          recipientId,
          tx
        )
        if (!deleted) return notFound()
        return { ok: true, value: { recipientId } }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(
      orgId,
      actorId,
      CAMPAIGN_AUDIT_EVENTS.RECIPIENT_REMOVED,
      campaignId,
      { recipientId: outcome.value.recipientId }
    )
    const aggregate = await repo.findById(orgId, campaignId)
    if (!aggregate) return toFailure(notFound())
    return ok({ data: toCampaignDto(aggregate), msg: "Recipient removed" })
  }

  /* ------------------------------------------------------------------ report */

  /**
   * Per-campaign report (SPEC §10): live aggregates, no reporting table.
   * A read, so it is NOT module-gated (lead precedent: reads stay open
   * while crm is disabled, for retention and audit visibility). No audit
   * entry: reporting reads are not domain changes.
   */
  async function getReport(
    actorId: string,
    orgId: string,
    campaignId: string
  ): Promise<Result<CampaignReport, Code>> {
    if (!(await can(actorId, P.READ, orgId))) return toFailure(forbidden())

    const campaign = await repo.findById(orgId, campaignId)
    if (!campaign) return toFailure(notFound())

    const report = await repo.getReport(orgId, campaignId)
    return ok({
      data: {
        campaignId,
        leadsSourced: report.leadsSourced,
        convertedLeads: report.convertedLeads,
        opportunitiesWon: report.opportunitiesWon,
        revenueByCurrency: report.revenueByCurrency,
        costMinor:
          campaign.costMinor === null ? null : String(campaign.costMinor),
        currencyCode: campaign.currencyCode,
      },
      msg: "Campaign report retrieved",
    })
  }

  return {
    create,
    get,
    list,
    listOptions,
    update,
    delete: remove,
    restore,
    activate,
    complete,
    cancel,
    listRecipients,
    addRecipient,
    removeRecipient,
    getReport,
    rules: campaignRules,
  }
}

import { decodeCursor, fail, ok, toCursorPage, type Result } from "@avuny/utils"
import {
  LEAD_AUDIT_EVENTS,
  LeadErrorCode,
  LeadOptionCursorSchema,
  type CreateLeadInput,
  type DeleteLeadResponse,
  type DisqualifyLeadInput,
  type LeadConversionReport,
  type LeadConversionReportQuery,
  type LeadConversionRateRow,
  type LeadDto,
  type LeadOffsetListQuery,
  type LeadOffsetListResponse,
  type LeadOptionsQuery,
  type LeadStatus,
  type UpdateLeadInput,
} from "@avuny/contracts/lead"
import { CampaignErrorCode } from "@avuny/contracts/campaign"
import {
  RoleErrorCode,
  type ActivityLogAction,
  type OptionListResponse,
  type PermissionKey,
} from "@avuny/contracts"
import type { CreatePartyInput } from "@avuny/contracts/party"
import type { CrmLead } from "@avuny/db"
import { toLeadDto, toLeadListItemDto } from "./lead.mapper.js"
import { LEAD_PERMISSIONS as P } from "./lead.permissions.js"
import type { LeadPatch } from "./lead.repository.js"
import {
  canQualify,
  canTransition,
  hasDisqualifyReason,
  mapPartyNotActiveReason,
  patchHasCampaignId,
  patchHasStatus,
} from "./lead.rules.js"
import type { LeadServiceDeps } from "./lead.types.js"

type Code = LeadErrorCode | RoleErrorCode
/** `create` can also fail with the campaign attribution code (CAM-R2). */
type CreateCode = Code | CampaignErrorCode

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
  error: LeadErrorCode.CRM_MODULE_DISABLED,
  msg: "CRM is disabled for this organization",
})

const notFound = (): Failure => ({
  ok: false as const,
  error: LeadErrorCode.CRM_LEAD_NOT_FOUND,
  msg: "Lead not found",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

export function createLeadService(deps: LeadServiceDeps) {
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
    input: CreateLeadInput
  ): Promise<Result<LeadDto, CreateCode>> {
    if (!(await can(actorId, P.CREATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // CAM-R2: first-touch attribution. A supplied campaign_id must exist,
    // belong to this organization, and be DRAFT or ACTIVE; anything else
    // rejects creation with CRM_CAMPAIGN_NOT_ATTRIBUTABLE. A Lead created
    // without a campaign stays unattributed (campaign_id NULL).
    if (input.campaignId !== undefined && input.campaignId !== null) {
      const campaign = await deps.campaigns?.findAttributableCampaign(
        orgId,
        input.campaignId
      )
      if (
        !campaign ||
        (campaign.status !== "DRAFT" && campaign.status !== "ACTIVE")
      ) {
        return fail({
          error: CampaignErrorCode.CRM_CAMPAIGN_NOT_ATTRIBUTABLE,
          msg: "Leads cannot be attributed to this campaign: it does not exist or is completed or cancelled",
        })
      }
    }

    // LEAD-R2: creating a Lead creates no Party and touches no Party table.
    const row = await repo.transaction(async (tx) => {
      return repo.insert(
        orgId,
        {
          ownerId: input.ownerId,
          companyName: input.companyName ?? null,
          contactName: input.contactName,
          email: input.email ?? null,
          phone: input.phone ?? null,
          source: input.source ?? null,
          // Initial status is always NEW, set by the service (LEAD-R3).
          status: "NEW",
          disqualifiedReason: null,
          convertedPartyId: null,
          campaignId: input.campaignId ?? null,
        },
        tx
      )
    })

    const dto = toLeadDto(row)
    await audit(orgId, actorId, LEAD_AUDIT_EVENTS.CREATED, dto.id)
    return ok({ data: dto, msg: "Lead created" })
  }

  /* ------------------------------------------------------------------ get */

  async function get(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<LeadDto, Code>> {
    if (!(await can(actorId, P.READ, orgId))) return toFailure(forbidden())

    const row = await repo.findById(orgId, id)
    if (!row) return toFailure(notFound())
    return ok({ data: toLeadDto(row), msg: "Lead retrieved" })
  }

  /* ------------------------------------------------------------------ list */

  async function list(
    actorId: string,
    orgId: string,
    query: LeadOffsetListQuery
  ): Promise<Result<LeadOffsetListResponse, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    const { rows, total } = await repo.list(orgId, {
      status: query.status,
      ownerId: query.ownerId,
      source: query.source,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toLeadListItemDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Leads retrieved",
    })
  }

  /* ------------------------------------------------------------------ listOptions */

  async function listOptions(
    actorId: string,
    orgId: string,
    query: LeadOptionsQuery
  ): Promise<Result<OptionListResponse, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    const after = decodeCursor(query.cursor, LeadOptionCursorSchema)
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
      msg: "Lead options retrieved",
    })
  }

  /* ------------------------------------------------------------------ update */

  async function update(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateLeadInput,
    raw?: unknown
  ): Promise<Result<LeadDto, Code>> {
    if (!(await can(actorId, P.UPDATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // LEAD-R7: a status field in the patch is rejected, even though
    // UpdateLeadSchema strips it. The route passes the raw body.
    if (patchHasStatus(raw ?? input)) {
      return toFailure(
        stop(
          LeadErrorCode.CRM_INVALID_TRANSITION,
          "Lead status can only change through qualify, disqualify, convert or reopen"
        )
      )
    }

    // CAM-R2: a campaign_id field in the patch is rejected the same way —
    // attribution is set only at creation and never overwritten.
    if (patchHasCampaignId(raw ?? input)) {
      return toFailure(
        stop(
          LeadErrorCode.CRM_INVALID_TRANSITION,
          "A lead's campaign cannot be changed after creation"
        )
      )
    }

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<LeadDto>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()

        const patch: LeadPatch = {}
        if (input.ownerId !== undefined) patch.ownerId = input.ownerId
        if (input.companyName !== undefined)
          patch.companyName = input.companyName
        if (input.contactName !== undefined)
          patch.contactName = input.contactName
        if (input.email !== undefined) patch.email = input.email
        if (input.phone !== undefined) patch.phone = input.phone
        if (input.source !== undefined) patch.source = input.source

        const updated = await repo.update(orgId, id, patch, tx)
        if (!updated) return notFound()
        return { ok: true, value: toLeadDto(updated) }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, LEAD_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateLeadInput] !== undefined
      ),
    })
    return ok({ data: outcome.value, msg: "Lead updated" })
  }

  /* ------------------------------------------------------------------ delete */

  async function remove(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteLeadResponse, Code>> {
    if (!(await can(actorId, P.DELETE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ id: string; status: LeadStatus }>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()

        // SPEC §5.3: rejected when the Lead has Opportunities (Deal
        // split, issue #237: countOpportunities counts crm_opportunities).
        // The interim error is CRM_INVALID_TRANSITION — no dedicated code
        // exists in LeadErrorCode.
        const opportunities = await repo.countOpportunities(orgId, id, tx)
        if (opportunities > 0) {
          return stop(
            LeadErrorCode.CRM_INVALID_TRANSITION,
            "This lead has opportunities and cannot be deleted"
          )
        }

        const deleted = await repo.softDelete(orgId, id, tx)
        if (!deleted) return notFound()
        return { ok: true, value: { id, status: current.status as LeadStatus } }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, LEAD_AUDIT_EVENTS.DELETED, id, {
      from: outcome.value.status,
    })
    return ok({ data: { id }, msg: "Lead deleted" })
  }

  /* ------------------------------------------------------------------ qualify */

  async function qualify(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<LeadDto, Code>> {
    if (!(await can(actorId, P.QUALIFY, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ dto: LeadDto; from: LeadStatus }>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()
        if (!canTransition(current.status as LeadStatus, "QUALIFIED")) {
          return stop(
            LeadErrorCode.CRM_INVALID_TRANSITION,
            "This lead cannot be qualified from its current status"
          )
        }
        // LEAD-R4: contact name + at least one contact channel.
        if (!canQualify(current)) {
          return stop(
            LeadErrorCode.CRM_INVALID_TRANSITION,
            "A lead needs a contact name and an email or phone to qualify"
          )
        }
        const updated = await repo.update(
          orgId,
          id,
          { status: "QUALIFIED" },
          tx
        )
        if (!updated) return notFound()
        return {
          ok: true,
          value: {
            dto: toLeadDto(updated),
            from: current.status as LeadStatus,
          },
        }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, LEAD_AUDIT_EVENTS.QUALIFIED, id, {
      from: outcome.value.from,
      to: "QUALIFIED",
    })
    return ok({ data: outcome.value.dto, msg: "Lead qualified" })
  }

  /* ------------------------------------------------------------------ disqualify */

  async function disqualify(
    actorId: string,
    orgId: string,
    id: string,
    input: DisqualifyLeadInput
  ): Promise<Result<LeadDto, Code>> {
    if (!(await can(actorId, P.UPDATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    // LEAD-R6: a non-empty reason is required.
    if (!hasDisqualifyReason(input.reason)) {
      return toFailure(
        stop(
          LeadErrorCode.CRM_DISQUALIFY_REASON_REQUIRED,
          "A reason is required to disqualify a lead"
        )
      )
    }

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ dto: LeadDto; from: LeadStatus }>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()
        if (!canTransition(current.status as LeadStatus, "DISQUALIFIED")) {
          return stop(
            LeadErrorCode.CRM_INVALID_TRANSITION,
            "This lead cannot be disqualified from its current status"
          )
        }
        const updated = await repo.update(
          orgId,
          id,
          {
            status: "DISQUALIFIED",
            disqualifiedReason: input.reason.trim(),
          },
          tx
        )
        if (!updated) return notFound()
        return {
          ok: true,
          value: {
            dto: toLeadDto(updated),
            from: current.status as LeadStatus,
          },
        }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, LEAD_AUDIT_EVENTS.DISQUALIFIED, id, {
      from: outcome.value.from,
      to: "DISQUALIFIED",
    })
    return ok({ data: outcome.value.dto, msg: "Lead disqualified" })
  }

  /* ------------------------------------------------------------------ convert */

  async function convert(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<LeadDto, Code>> {
    if (!(await can(actorId, P.CONVERT, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const current = await repo.findById(orgId, id)
    if (!current) return toFailure(notFound())
    if (current.status === "CONVERTED") {
      return toFailure(
        stop(
          LeadErrorCode.CRM_LEAD_ALREADY_CONVERTED,
          "This lead has already been converted to a customer"
        )
      )
    }
    if (current.status !== "QUALIFIED") {
      return toFailure(
        stop(
          LeadErrorCode.CRM_CONVERSION_REQUIRES_QUALIFIED,
          "Only a qualified lead can be converted to a customer"
        )
      )
    }

    // Write order (D1): the Party is created FIRST, then the Lead is
    // marked CONVERTED. If the Party call fails the Lead stays QUALIFIED
    // and the conversion can be retried. If the Lead update fails after
    // the Party was created, an orphan Party exists and a retry would
    // create a second Party — the Neon HTTP driver has no transactions
    // to roll this back, so the failure is surfaced, not hidden.
    const partyInput = toCreatePartyInput(current)
    const created = await deps.party.createCustomer(actorId, orgId, partyInput)
    if (!created.success) {
      // Party create checks create:customer internally; lacking it
      // surfaces here as ROLE_PERMISSION_DENIED.
      if (created.error === RoleErrorCode.ROLE_PERMISSION_DENIED) {
        return toFailure(forbidden())
      }
      // Defensive: the only other Party create error is a duplicate
      // email inside the submission, unreachable for a Lead snapshot
      // (at most one email, no cross-party uniqueness).
      return toFailure(
        stop(
          LeadErrorCode.CRM_INVALID_TRANSITION,
          "The customer could not be created from this lead"
        )
      )
    }
    const partyId = created.data.id

    const active = await deps.party.assertActiveCustomer(orgId, partyId)
    if (!active.ok) {
      return toFailure(
        stop(
          mapPartyNotActiveReason(active.reason),
          "The created customer does not have an active CUSTOMER role"
        )
      )
    }

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<LeadDto>> => {
        // Re-check under lock: another convert may have landed while the
        // Party was being created.
        const latest = await repo.findById(orgId, id, tx, { lock: true })
        if (!latest) return notFound()
        if (latest.status === "CONVERTED") {
          return stop(
            LeadErrorCode.CRM_LEAD_ALREADY_CONVERTED,
            "This lead has already been converted to a customer"
          )
        }
        if (latest.status !== "QUALIFIED") {
          return stop(
            LeadErrorCode.CRM_CONVERSION_REQUIRES_QUALIFIED,
            "Only a qualified lead can be converted to a customer"
          )
        }
        // DEAL-P2-01 (issue #237): every open Deal of the Lead gets its
        // `party_id` set (SPEC §2.3). Linked BEFORE the Lead is marked
        // CONVERTED, so a link failure leaves the Lead QUALIFIED and
        // retryable — the same write order as the Party creation above.
        await deps.opportunities?.linkConvertedParty(orgId, id, partyId, tx)
        const updated = await repo.update(
          orgId,
          id,
          { status: "CONVERTED", convertedPartyId: partyId },
          tx
        )
        if (!updated) return notFound()
        return { ok: true, value: toLeadDto(updated) }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, LEAD_AUDIT_EVENTS.CONVERTED, id, {
      from: "QUALIFIED",
      to: "CONVERTED",
      convertedPartyId: partyId,
    })
    return ok({ data: outcome.value, msg: "Lead converted to customer" })
  }

  /* ------------------------------------------------- conversion report */

  /**
   * Lead conversion rate (LP4-01, SPEC §10): CONVERTED /
   * (CONVERTED + DISQUALIFIED) by source over an inclusive whole-day
   * period, derived live from crm_leads (no reporting table). Permission
   * is `list:lead` — a user who cannot list leads must not see the
   * values. This is a read, so it is NOT module-gated (LP2 decision:
   * reads stay open while crm is disabled, for retention and audit
   * visibility). No audit entry: reporting reads are not domain changes.
   */
  async function conversionReport(
    actorId: string,
    orgId: string,
    query: LeadConversionReportQuery
  ): Promise<Result<LeadConversionReport, Code>> {
    if (!(await can(actorId, P.LIST, orgId))) return toFailure(forbidden())

    const from = query.from ? new Date(`${query.from}T00:00:00Z`) : undefined
    const toExclusive = query.to
      ? new Date(`${query.to}T00:00:00Z`)
      : undefined
    if (toExclusive) toExclusive.setUTCDate(toExclusive.getUTCDate() + 1)

    const outcomes = await repo.countConversionOutcomes(orgId, {
      from,
      toExclusive,
      source: query.source,
    })

    const rateOf = (converted: number, disqualified: number): number | null =>
      converted + disqualified === 0
        ? null
        : converted / (converted + disqualified)

    const bySourceMap = new Map<string, LeadConversionRateRow>()
    let converted = 0
    let disqualified = 0
    for (const o of outcomes) {
      const key = o.source ?? ""
      const row = bySourceMap.get(key) ?? {
        source: o.source,
        converted: 0,
        disqualified: 0,
        rate: null,
      }
      if (o.status === "CONVERTED") {
        row.converted += o.count
        converted += o.count
      } else {
        row.disqualified += o.count
        disqualified += o.count
      }
      bySourceMap.set(key, row)
    }
    const bySource = [...bySourceMap.values()]
      .map((r) => ({ ...r, rate: rateOf(r.converted, r.disqualified) }))
      .sort((a, b) => (a.source ?? "").localeCompare(b.source ?? ""))

    return ok({
      data: {
        from: query.from ?? null,
        to: query.to ?? null,
        total: {
          converted,
          disqualified,
          rate: rateOf(converted, disqualified),
        },
        bySource,
      },
      msg: "Lead conversion report retrieved",
    })
  }

  /* ------------------------------------------------------------------ reopen */

  async function reopen(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<LeadDto, Code>> {
    if (!(await can(actorId, P.UPDATE, orgId))) return toFailure(forbidden())
    const gate = await assertModuleEnabled(orgId)
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<LeadDto>> => {
        const current = await repo.findById(orgId, id, tx, { lock: true })
        if (!current) return notFound()
        if (!canTransition(current.status as LeadStatus, "NEW")) {
          return stop(
            LeadErrorCode.CRM_INVALID_TRANSITION,
            "Only a disqualified lead can be reopened"
          )
        }
        const updated = await repo.update(
          orgId,
          id,
          { status: "NEW", disqualifiedReason: null },
          tx
        )
        if (!updated) return notFound()
        return { ok: true, value: toLeadDto(updated) }
      }
    )

    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, LEAD_AUDIT_EVENTS.REOPENED, id, {
      from: "DISQUALIFIED",
      to: "NEW",
    })
    return ok({ data: outcome.value, msg: "Lead reopened" })
  }

  return {
    create,
    get,
    list,
    listOptions,
    update,
    delete: remove,
    qualify,
    disqualify,
    convert,
    reopen,
    conversionReport,
  }
}

/**
 * Lead snapshot → Party create input (LP2 decision; SPEC §3.3 does not fix
 * the field mapping). ORGANIZATION when a company is known, else PERSON;
 * display name is the company or the contact name; the snapshot's email /
 * phone become the Party's primary contacts. Always roles ["CUSTOMER"]
 * (D-CRM-2 interim: always create a new Party, no matching, no linking).
 */
function toCreatePartyInput(lead: CrmLead): CreatePartyInput {
  const isOrg = lead.companyName !== null && lead.companyName.trim().length > 0
  return {
    roles: ["CUSTOMER"],
    partyType: isOrg ? "ORGANIZATION" : "PERSON",
    displayName: lead.companyName ?? lead.contactName,
    legalName: lead.companyName,
    emails: lead.email ? [{ email: lead.email, isPrimary: true }] : [],
    phones: lead.phone ? [{ phone: lead.phone, isPrimary: true }] : [],
    addresses: [],
  }
}

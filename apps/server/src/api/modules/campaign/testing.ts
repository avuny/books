import type {
  CrmCampaign,
  CrmCampaignRecipient,
  NewCrmCampaign,
  NewCrmCampaignRecipient,
  Tx,
} from "@avuny/db"
import type {
  CampaignAggregateRow,
  CampaignListFilters,
  CampaignOptionRow,
  CampaignOptionsFilters,
  CampaignPatch,
  CampaignRecipientListFilters,
  CampaignRecipientRow,
  CampaignReportRow,
  CampaignRepository,
} from "./campaign.repository.js"
import type {
  ActivityLog,
  ActivityLogEntry,
  ModuleGate,
  PartyPort,
  PermissionChecker,
} from "./campaign.types.js"

export const CAMPAIGN_TEST_NOW = new Date("2026-01-01T00:00:00Z")

export function makeCampaignRow(overrides: Partial<CrmCampaign> = {}): CrmCampaign {
  return {
    id: "campaign-1",
    orgId: "org-1",
    name: "Spring launch",
    channel: "EMAIL",
    status: "DRAFT",
    startDate: null,
    endDate: null,
    costMinor: null,
    currencyCode: null,
    ownerId: "owner-1",
    createdAt: CAMPAIGN_TEST_NOW,
    updatedAt: CAMPAIGN_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeCampaignRecipientRow(
  overrides: Partial<CrmCampaignRecipient> = {}
): CrmCampaignRecipient {
  return {
    id: "recipient-1",
    orgId: "org-1",
    campaignId: "campaign-1",
    leadId: "lead-1",
    partyId: null,
    createdAt: CAMPAIGN_TEST_NOW,
    ...overrides,
  }
}

/** Minimal lead shape the fake repository needs (enrolment + report). */
export type FakeLeadRow = {
  id: string
  orgId: string
  campaignId: string | null
  status: string
  companyName: string | null
  contactName: string
  deletedAt: Date | null
}

/** Minimal opportunity shape the fake repository needs (report). */
export type FakeOpportunityRow = {
  id: string
  orgId: string
  leadId: string
  stage: string
  amountMinor: number
  currencyCode: string
  deletedAt: Date | null
}

export type FakeCampaignSeed = {
  campaigns?: CrmCampaign[]
  recipients?: CrmCampaignRecipient[]
  leads?: FakeLeadRow[]
  opportunities?: FakeOpportunityRow[]
}

/**
 * In-memory CampaignRepository for unit tests: org-scoped, soft-delete
 * aware; list/options filtering and ordering mirror the Drizzle
 * repository. Leads and opportunities are seeded so the report and the
 * enrolment checks can be exercised without the lead/opportunity modules.
 */
export function createFakeCampaignRepository(
  seed: FakeCampaignSeed = {}
): CampaignRepository & {
  campaigns: Map<string, CrmCampaign>
  recipients: Map<string, CrmCampaignRecipient>
  leads: Map<string, FakeLeadRow>
  opportunities: Map<string, FakeOpportunityRow>
} {
  const campaigns = new Map<string, CrmCampaign>(
    (seed.campaigns ?? []).map((r) => [r.id, { ...r }])
  )
  const recipients = new Map<string, CrmCampaignRecipient>(
    (seed.recipients ?? []).map((r) => [r.id, { ...r }])
  )
  const leads = new Map<string, FakeLeadRow>(
    (seed.leads ?? []).map((r) => [r.id, { ...r }])
  )
  const opportunities = new Map<string, FakeOpportunityRow>(
    (seed.opportunities ?? []).map((r) => [r.id, { ...r }])
  )
  let seq = campaigns.size + 1
  let recipientSeq = recipients.size + 1

  const alive = (orgId: string): CrmCampaign[] =>
    [...campaigns.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const toAggregate = (row: CrmCampaign): CampaignAggregateRow => ({
    ...row,
    recipientCount: [...recipients.values()].filter(
      (r) => r.orgId === row.orgId && r.campaignId === row.id
    ).length,
    attributedLeadCount: [...leads.values()].filter(
      (l) =>
        l.orgId === row.orgId &&
        l.campaignId === row.id &&
        l.deletedAt === null
    ).length,
  })

  const repo: CampaignRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewCrmCampaign, "id" | "orgId">,
      _tx?: Tx
    ): Promise<CrmCampaign> {
      const row: CrmCampaign = {
        id: `campaign-${seq++}`,
        orgId,
        name: values.name,
        channel: values.channel,
        status: values.status ?? "DRAFT",
        startDate: values.startDate ?? null,
        endDate: values.endDate ?? null,
        costMinor: values.costMinor ?? null,
        currencyCode: values.currencyCode ?? null,
        ownerId: values.ownerId,
        createdAt: CAMPAIGN_TEST_NOW,
        updatedAt: CAMPAIGN_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      campaigns.set(row.id, row)
      return { ...row }
    },

    async findById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<CampaignAggregateRow | null> {
      const row = campaigns.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return toAggregate(row)
    },

    async list(
      orgId: string,
      filters: CampaignListFilters,
      _tx?: Tx
    ): Promise<{ rows: CampaignAggregateRow[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = alive(orgId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter((r) => !filters.channel || r.channel === filters.channel)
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
      return { rows: page.map(toAggregate), total }
    },

    async listOptions(
      orgId: string,
      filters: CampaignOptionsFilters,
      _tx?: Tx
    ): Promise<CampaignOptionRow[]> {
      const q = filters.search?.toLowerCase()
      const sorted = alive(orgId)
        .filter((r) => !q || r.name.toLowerCase().includes(q))
        .map((r) => ({
          id: r.id,
          name: r.name,
          sortKey: r.name.toLowerCase(),
        }))
        .sort(
          (a, b) =>
            a.sortKey.localeCompare(b.sortKey) || a.id.localeCompare(b.id)
        )
      const after = filters.after
      const windowed = after
        ? sorted.filter(
            (r) =>
              r.sortKey > after.name ||
              (r.sortKey === after.name && r.id > after.id)
          )
        : sorted
      return windowed.slice(0, filters.limit)
    },

    async update(
      orgId: string,
      id: string,
      patch: CampaignPatch,
      _tx?: Tx
    ): Promise<CrmCampaign | null> {
      const row = campaigns.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: CrmCampaign = {
        ...row,
        ...patch,
        updatedAt: CAMPAIGN_TEST_NOW,
      }
      campaigns.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<CrmCampaign | null> {
      const row = campaigns.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: CrmCampaign = {
        ...row,
        deletedAt: CAMPAIGN_TEST_NOW,
        updatedAt: CAMPAIGN_TEST_NOW,
      }
      campaigns.set(id, updated)
      return { ...updated }
    },

    async restore(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<CrmCampaign | null> {
      const row = campaigns.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt === null) return null
      const updated: CrmCampaign = {
        ...row,
        deletedAt: null,
        updatedAt: CAMPAIGN_TEST_NOW,
      }
      campaigns.set(id, updated)
      return { ...updated }
    },

    async findLeadById(
      orgId: string,
      leadId: string,
      _tx?: Tx
    ): Promise<{ id: string } | null> {
      const lead = leads.get(leadId)
      if (!lead || lead.orgId !== orgId || lead.deletedAt !== null)
        return null
      return { id: lead.id }
    },

    async listRecipients(
      orgId: string,
      campaignId: string,
      filters: CampaignRecipientListFilters,
      _tx?: Tx
    ): Promise<{ rows: CampaignRecipientRow[]; total: number }> {
      const filtered = [...recipients.values()]
        .filter((r) => r.orgId === orgId && r.campaignId === campaignId)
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
      return {
        rows: page.map((r) => {
          const lead = r.leadId ? leads.get(r.leadId) : undefined
          return {
            ...r,
            leadDisplayName: lead
              ? (lead.companyName ?? lead.contactName)
              : null,
          }
        }),
        total,
      }
    },

    async findRecipientById(
      orgId: string,
      campaignId: string,
      recipientId: string,
      _tx?: Tx
    ): Promise<CrmCampaignRecipient | null> {
      const row = recipients.get(recipientId)
      if (!row || row.orgId !== orgId || row.campaignId !== campaignId)
        return null
      return { ...row }
    },

    async findRecipientByAddressee(
      orgId: string,
      campaignId: string,
      addressee: { leadId?: string; partyId?: string },
      _tx?: Tx
    ): Promise<CrmCampaignRecipient | null> {
      for (const row of recipients.values()) {
        if (row.orgId !== orgId || row.campaignId !== campaignId) continue
        if (addressee.leadId && row.leadId === addressee.leadId)
          return { ...row }
        if (addressee.partyId && row.partyId === addressee.partyId)
          return { ...row }
      }
      return null
    },

    async insertRecipient(
      orgId: string,
      values: Omit<NewCrmCampaignRecipient, "id" | "orgId">,
      _tx?: Tx
    ): Promise<
      | { ok: true; row: CrmCampaignRecipient }
      | { ok: false; reason: "duplicate" }
    > {
      for (const row of recipients.values()) {
        if (row.orgId !== orgId || row.campaignId !== values.campaignId)
          continue
        if (values.leadId && row.leadId === values.leadId)
          return { ok: false as const, reason: "duplicate" as const }
        if (values.partyId && row.partyId === values.partyId)
          return { ok: false as const, reason: "duplicate" as const }
      }
      const row: CrmCampaignRecipient = {
        id: `recipient-${recipientSeq++}`,
        orgId,
        campaignId: values.campaignId,
        leadId: values.leadId ?? null,
        partyId: values.partyId ?? null,
        createdAt: CAMPAIGN_TEST_NOW,
      }
      recipients.set(row.id, row)
      return { ok: true as const, row: { ...row } }
    },

    async deleteRecipient(
      orgId: string,
      campaignId: string,
      recipientId: string,
      _tx?: Tx
    ): Promise<CrmCampaignRecipient | null> {
      const row = recipients.get(recipientId)
      if (!row || row.orgId !== orgId || row.campaignId !== campaignId)
        return null
      recipients.delete(recipientId)
      return { ...row }
    },

    async getReport(
      orgId: string,
      campaignId: string,
      _tx?: Tx
    ): Promise<CampaignReportRow> {
      const attributed = [...leads.values()].filter(
        (l) =>
          l.orgId === orgId &&
          l.campaignId === campaignId &&
          l.deletedAt === null
      )
      const leadsSourced = attributed.length
      const convertedLeads = attributed.filter(
        (l) => l.status === "CONVERTED"
      ).length
      const attributedIds = new Set(attributed.map((l) => l.id))
      const won = [...opportunities.values()].filter(
        (o) =>
          o.orgId === orgId &&
          o.stage === "WON" &&
          o.deletedAt === null &&
          attributedIds.has(o.leadId)
      )
      const byCurrency = new Map<string, number>()
      for (const o of won) {
        byCurrency.set(
          o.currencyCode,
          (byCurrency.get(o.currencyCode) ?? 0) + o.amountMinor
        )
      }
      return {
        leadsSourced,
        convertedLeads,
        opportunitiesWon: won.length,
        revenueByCurrency: [...byCurrency.entries()]
          .map(([currencyCode, amountMinor]) => ({
            currencyCode,
            amountMinor: String(amountMinor),
          }))
          .sort((a, b) => a.currencyCode.localeCompare(b.currencyCode)),
      }
    },
  }

  return { ...repo, campaigns, recipients, leads, opportunities }
}

export class FakeActivityLog implements ActivityLog {
  entries: ActivityLogEntry[] = []
  async log(entry: ActivityLogEntry): Promise<void> {
    this.entries.push(entry)
  }
}

export class FakePermissionChecker implements PermissionChecker {
  private _allow: boolean
  checks: { key: string; orgId?: string; resourceId?: string }[] = []
  constructor(allow = true) {
    this._allow = allow
  }
  setAllow(allow: boolean) {
    this._allow = allow
  }
  async check(
    _subject: { userId: string },
    key: Parameters<PermissionChecker["check"]>[1],
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean> {
    this.checks.push({ key, orgId: ctx?.orgId, resourceId: ctx?.resourceId })
    return this._allow
  }
}

export class FakeModuleGate implements ModuleGate {
  private _states: Record<string, string>
  constructor(states: Record<string, string> = { crm: "enabled" }) {
    this._states = states
  }
  setState(module: string, state: string) {
    this._states[module] = state
  }
  async getModuleStates(
    _orgId: string
  ): Promise<Partial<Record<string, "enabled">>> {
    return this._states as Partial<Record<string, "enabled">>
  }
}

export class FakePartyPort implements PartyPort {
  assertCalls: { orgId: string; partyId: string }[] = []
  displayNameCalls: { actorId: string; orgId: string; partyId: string }[] =
    []
  assertResult:
    | { ok: true }
    | {
        ok: false
        reason: "party_not_found" | "party_not_customer" | "party_inactive"
      } = { ok: true }
  displayName: string | null = "Acme Corp"

  async assertActiveCustomer(orgId: string, partyId: string) {
    this.assertCalls.push({ orgId, partyId })
    return this.assertResult
  }

  async getCustomerDisplayName(
    actorId: string,
    orgId: string,
    partyId: string
  ): Promise<string | null> {
    this.displayNameCalls.push({ actorId, orgId, partyId })
    return this.displayName
  }
}

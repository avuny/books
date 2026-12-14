import type { PartyErrorCode, CreatePartyInput } from "@avuny/contracts/party"
import { ok, type Result } from "@avuny/utils"
import type { CrmLead, NewCrmLead, Tx } from "@avuny/db"
import type { OpportunityLinkPort } from "../opportunity/opportunity.types.js"
import type {
  LeadConversionOutcomeFilters,
  LeadConversionOutcomeRow,
  LeadListFilters,
  LeadOptionRow,
  LeadOptionsFilters,
  LeadPatch,
  LeadRepository,
} from "./lead.repository.js"
import type {
  ActivityLog,
  ActivityLogEntry,
  ModuleGate,
  PartyPort,
  PermissionChecker,
} from "./lead.types.js"

export const LEAD_TEST_NOW = new Date("2026-01-01T00:00:00Z")

export function makeLeadRow(overrides: Partial<CrmLead> = {}): CrmLead {
  return {
    id: "lead-1",
    orgId: "org-1",
    ownerId: "owner-1",
    companyName: "Acme Corp",
    contactName: "Ada Lovelace",
    email: "ada@example.com",
    phone: "+201234567890",
    source: "WEBSITE",
    status: "NEW",
    disqualifiedReason: null,
    convertedPartyId: null,
    campaignId: null,
    createdAt: LEAD_TEST_NOW,
    updatedAt: LEAD_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

const optionNameOf = (row: CrmLead): string =>
  row.companyName ?? row.contactName

/**
 * In-memory LeadRepository for unit tests: org-scoped, soft-delete aware;
 * list/options filtering and ordering mirror the Drizzle repository.
 */
export function createFakeLeadRepository(
  initial: CrmLead[] = []
): LeadRepository & { rows: Map<string, CrmLead> } {
  const rows = new Map<string, CrmLead>(initial.map((r) => [r.id, { ...r }]))
  let seq = initial.length + 1

  const alive = (orgId: string): CrmLead[] =>
    [...rows.values()].filter((r) => r.orgId === orgId && r.deletedAt === null)

  const repo: LeadRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewCrmLead, "id" | "orgId">,
      _tx?: Tx
    ): Promise<CrmLead> {
      const row: CrmLead = {
        id: `lead-${seq++}`,
        orgId,
        ownerId: values.ownerId,
        companyName: values.companyName ?? null,
        contactName: values.contactName,
        email: values.email ?? null,
        phone: values.phone ?? null,
        source: values.source ?? null,
        status: values.status ?? "NEW",
        disqualifiedReason: values.disqualifiedReason ?? null,
        convertedPartyId: values.convertedPartyId ?? null,
        campaignId: values.campaignId ?? null,
        createdAt: LEAD_TEST_NOW,
        updatedAt: LEAD_TEST_NOW,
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
    ): Promise<CrmLead | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async list(
      orgId: string,
      filters: LeadListFilters,
      _tx?: Tx
    ): Promise<{ rows: CrmLead[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = alive(orgId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter((r) => !filters.ownerId || r.ownerId === filters.ownerId)
        .filter((r) => !filters.source || r.source === filters.source)
        .filter(
          (r) =>
            !q ||
            [r.contactName, r.companyName, r.email, r.phone].some((v) =>
              v?.toLowerCase().includes(q)
            )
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

    async listOptions(
      orgId: string,
      filters: LeadOptionsFilters,
      _tx?: Tx
    ): Promise<LeadOptionRow[]> {
      const q = filters.search?.toLowerCase()
      const sorted = alive(orgId)
        .filter(
          (r) =>
            !q ||
            [r.contactName, r.companyName, r.email, r.phone].some((v) =>
              v?.toLowerCase().includes(q)
            )
        )
        .map((r) => ({
          id: r.id,
          name: optionNameOf(r),
          sortKey: optionNameOf(r).toLowerCase(),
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
      patch: LeadPatch,
      _tx?: Tx
    ): Promise<CrmLead | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: CrmLead = {
        ...row,
        ...patch,
        updatedAt: LEAD_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<CrmLead | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: CrmLead = {
        ...row,
        deletedAt: LEAD_TEST_NOW,
        updatedAt: LEAD_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async countConversionOutcomes(
      orgId: string,
      filters: LeadConversionOutcomeFilters,
      _tx?: Tx
    ): Promise<LeadConversionOutcomeRow[]> {
      const grouped = new Map<string, LeadConversionOutcomeRow>()
      for (const r of alive(orgId)) {
        if (r.status !== "CONVERTED" && r.status !== "DISQUALIFIED") continue
        if (filters.source && r.source !== filters.source) continue
        if (filters.from && r.createdAt < filters.from) continue
        if (filters.toExclusive && r.createdAt >= filters.toExclusive) continue
        const key = `${r.source ?? ""}\n${r.status}`
        const row = grouped.get(key) ?? {
          source: r.source as LeadConversionOutcomeRow["source"],
          status: r.status as "CONVERTED" | "DISQUALIFIED",
          count: 0,
        }
        row.count += 1
        grouped.set(key, row)
      }
      return [...grouped.values()]
    },

    async countOpportunities(
      _orgId: string,
      _leadId: string,
      _tx?: Tx
    ): Promise<number> {
      // The real repository counts crm_opportunities (Deal split, issue
      // #237). This fake has no opportunity rows; override it in a test
      // that needs a non-zero count.
      return 0
    },
  }

  return { ...repo, rows }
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
  createdInputs: { actorId: string; orgId: string; input: CreatePartyInput }[] =
    []
  assertCalls: { orgId: string; partyId: string }[] = []
  createResult: Result<
    { id: string },
    PartyErrorCode | "ROLE_PERMISSION_DENIED"
  > = ok({ data: { id: "party-1" }, msg: "Party created" })
  assertResult:
    | { ok: true }
    | {
        ok: false
        reason: "party_not_found" | "party_not_customer" | "party_inactive"
      } = { ok: true }

  async createCustomer(
    actorId: string,
    orgId: string,
    input: CreatePartyInput
  ): Promise<
    Result<{ id: string }, PartyErrorCode | "ROLE_PERMISSION_DENIED">
  > {
    this.createdInputs.push({ actorId, orgId, input })
    return this.createResult
  }

  async assertActiveCustomer(orgId: string, partyId: string) {
    this.assertCalls.push({ orgId, partyId })
    return this.assertResult
  }
}

export class FakeOpportunityLink implements OpportunityLinkPort {
  calls: { orgId: string; leadId: string; partyId: string }[] = []
  async linkConvertedParty(
    orgId: string,
    leadId: string,
    partyId: string,
    _tx?: Tx
  ): Promise<void> {
    this.calls.push({ orgId, leadId, partyId })
  }
}

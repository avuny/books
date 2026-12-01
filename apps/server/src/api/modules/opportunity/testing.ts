import type { CrmOpportunity, NewCrmOpportunity, Tx } from "@avuny/db"
import type {
  OpportunityListFilters,
  OpportunityOptionRow,
  OpportunityOptionsFilters,
  OpportunityPatch,
  OpportunityReportData,
  OpportunityReportFilters,
  OpportunityRepository,
  PipelineStageSummary,
} from "./opportunity.repository.js"
import type {
  ActivityLog,
  ActivityLogEntry,
  LeadPort,
  ModuleGate,
  OpportunityLeadRow,
  PartyPort,
  PermissionChecker,
} from "./opportunity.types.js"

export const OPPORTUNITY_TEST_NOW = new Date("2026-01-01T00:00:00Z")

export function makeOpportunityRow(
  overrides: Partial<CrmOpportunity> = {}
): CrmOpportunity {
  return {
    id: "opportunity-1",
    orgId: "org-1",
    leadId: "lead-1",
    partyId: null,
    ownerId: "owner-1",
    title: "Acme Corp — annual plan",
    amountMinor: 12500,
    currencyCode: "EGP",
    stage: "PROSPECTING",
    expectedCloseDate: "2026-12-31",
    lostReason: null,
    wonAt: null,
    lostAt: null,
    createdAt: OPPORTUNITY_TEST_NOW,
    updatedAt: OPPORTUNITY_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

const optionNameOf = (row: CrmOpportunity): string => row.title

const STAGE_ORDER = [
  "PROSPECTING",
  "QUALIFICATION",
  "PROPOSAL",
  "NEGOTIATION",
  "WON",
  "LOST",
]

/**
 * In-memory OpportunityRepository for unit tests: org-scoped,
 * soft-delete aware; list/options filtering and ordering mirror the
 * Drizzle repository.
 */
export function createFakeOpportunityRepository(
  initial: CrmOpportunity[] = []
): OpportunityRepository & { rows: Map<string, CrmOpportunity> } {
  const rows = new Map<string, CrmOpportunity>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const alive = (orgId: string): CrmOpportunity[] =>
    [...rows.values()].filter((r) => r.orgId === orgId && r.deletedAt === null)

  const repo: OpportunityRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewCrmOpportunity, "id" | "orgId">,
      _tx?: Tx
    ): Promise<CrmOpportunity> {
      const row: CrmOpportunity = {
        id: `opportunity-${seq++}`,
        orgId,
        leadId: values.leadId,
        partyId: values.partyId ?? null,
        ownerId: values.ownerId,
        title: values.title,
        amountMinor: values.amountMinor ?? 0,
        currencyCode: values.currencyCode,
        stage: values.stage ?? "PROSPECTING",
        expectedCloseDate: values.expectedCloseDate ?? null,
        lostReason: values.lostReason ?? null,
        wonAt: values.wonAt ?? null,
        lostAt: values.lostAt ?? null,
        createdAt: OPPORTUNITY_TEST_NOW,
        updatedAt: OPPORTUNITY_TEST_NOW,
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
    ): Promise<CrmOpportunity | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async list(
      orgId: string,
      filters: OpportunityListFilters,
      _tx?: Tx
    ): Promise<{ rows: CrmOpportunity[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = alive(orgId)
        .filter((r) => !filters.stage || r.stage === filters.stage)
        .filter((r) => !filters.ownerId || r.ownerId === filters.ownerId)
        .filter((r) => !filters.leadId || r.leadId === filters.leadId)
        .filter((r) => !filters.partyId || r.partyId === filters.partyId)
        .filter(
          (r) =>
            !filters.closeFrom ||
            (r.expectedCloseDate !== null &&
              r.expectedCloseDate >= filters.closeFrom)
        )
        .filter(
          (r) =>
            !filters.closeTo ||
            (r.expectedCloseDate !== null &&
              r.expectedCloseDate <= filters.closeTo)
        )
        .filter((r) => !q || r.title.toLowerCase().includes(q))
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
      filters: OpportunityOptionsFilters,
      _tx?: Tx
    ): Promise<OpportunityOptionRow[]> {
      const q = filters.search?.toLowerCase()
      const sorted = alive(orgId)
        .filter((r) => !q || r.title.toLowerCase().includes(q))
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
      patch: OpportunityPatch,
      _tx?: Tx
    ): Promise<CrmOpportunity | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: CrmOpportunity = {
        ...row,
        ...patch,
        updatedAt: OPPORTUNITY_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<CrmOpportunity | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: CrmOpportunity = {
        ...row,
        deletedAt: OPPORTUNITY_TEST_NOW,
        updatedAt: OPPORTUNITY_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async pipeline(
      orgId: string,
      _tx?: Tx
    ): Promise<{
      summaries: PipelineStageSummary[]
      items: CrmOpportunity[]
    }> {
      const live = alive(orgId)
      const summaries: PipelineStageSummary[] = STAGE_ORDER.map((stage) => {
        const inStage = live.filter((r) => r.stage === stage)
        const totals = new Map<string, bigint>()
        for (const row of inStage) {
          totals.set(
            row.currencyCode,
            (totals.get(row.currencyCode) ?? 0n) + BigInt(row.amountMinor)
          )
        }
        return {
          stage: stage as PipelineStageSummary["stage"],
          count: inStage.length,
          totals: [...totals.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([currencyCode, amountMinor]) => ({
              currencyCode,
              amountMinor: amountMinor.toString(),
            })),
        }
      })
      const items = [...live].sort(
        (a, b) =>
          STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage) ||
          b.createdAt.getTime() - a.createdAt.getTime() ||
          b.id.localeCompare(a.id)
      )
      return { summaries, items: items.map((r) => ({ ...r })) }
    },

    /**
     * In-memory mirror of the real `report()`: closed counts + by-owner,
     * average WON size per currency, open deals. The fake has no audit
     * log, so `stageEnteredAt` is `createdAt` here; the audit-derived
     * stage clock is covered by the route integration test instead.
     */
    async report(
      orgId: string,
      filters: OpportunityReportFilters,
      _tx?: Tx
    ): Promise<OpportunityReportData> {
      const live = alive(orgId).filter(
        (r) => !filters.ownerId || r.ownerId === filters.ownerId
      )
      const closeAt = (r: CrmOpportunity): Date | null =>
        r.stage === "WON" ? r.wonAt : r.stage === "LOST" ? r.lostAt : null
      const inRange = (d: Date | null): boolean =>
        d !== null &&
        (!filters.from || d >= filters.from) &&
        (!filters.toExclusive || d < filters.toExclusive)
      const closed = live.filter(
        (r) => (r.stage === "WON" || r.stage === "LOST") && inRange(closeAt(r))
      )
      const won = closed.filter((r) => r.stage === "WON")
      const lost = closed.filter((r) => r.stage === "LOST")
      const byOwnerMap = new Map<
        string,
        { ownerId: string; won: number; lost: number }
      >()
      for (const row of closed) {
        const entry = byOwnerMap.get(row.ownerId) ?? {
          ownerId: row.ownerId,
          won: 0,
          lost: 0,
        }
        if (row.stage === "WON") entry.won += 1
        else entry.lost += 1
        byOwnerMap.set(row.ownerId, entry)
      }

      const sums = new Map<string, { total: bigint; count: number }>()
      for (const row of won) {
        const entry = sums.get(row.currencyCode) ?? { total: 0n, count: 0 }
        entry.total += BigInt(row.amountMinor)
        entry.count += 1
        sums.set(row.currencyCode, entry)
      }
      // Round-half-up on the exact BigInt quotient (the real repo rounds
      // in SQL; both round to the nearest minor unit).
      const averageDealSize = [...sums.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([currencyCode, { total, count }]) => {
          const divisor = BigInt(count)
          const rounded = (total * 2n + divisor) / (divisor * 2n)
          return {
            currencyCode,
            averageAmountMinor: rounded.toString(),
            count,
          }
        })

      return {
        closed: {
          won: won.length,
          lost: lost.length,
          byOwner: [...byOwnerMap.values()].sort((a, b) =>
            a.ownerId.localeCompare(b.ownerId)
          ),
        },
        averageDealSize,
        openDeals: live
          .filter((r) => r.stage !== "WON" && r.stage !== "LOST")
          .map((r) => ({
            createdAt: r.createdAt,
            stageEnteredAt: r.createdAt,
          })),
      }
    },

    async setPartyForLeadDeals(
      orgId: string,
      leadId: string,
      partyId: string,
      _tx?: Tx
    ): Promise<void> {
      for (const row of rows.values()) {
        if (
          row.orgId === orgId &&
          row.leadId === leadId &&
          row.deletedAt === null &&
          row.partyId === null
        ) {
          rows.set(row.id, {
            ...row,
            partyId,
            updatedAt: OPPORTUNITY_TEST_NOW,
          })
        }
      }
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

export class FakeLeadPort implements LeadPort {
  leads = new Map<string, OpportunityLeadRow>()
  constructor(initial: OpportunityLeadRow[] = []) {
    for (const lead of initial) this.leads.set(lead.id, { ...lead })
  }
  async findById(
    _orgId: string,
    leadId: string
  ): Promise<OpportunityLeadRow | null> {
    return this.leads.get(leadId) ?? null
  }
}

export class FakePartyPort implements PartyPort {
  assertCalls: { orgId: string; partyId: string }[] = []
  assertResult:
    | { ok: true }
    | {
        ok: false
        reason: "party_not_found" | "party_not_customer" | "party_inactive"
      } = { ok: true }

  async assertActiveCustomer(orgId: string, partyId: string) {
    this.assertCalls.push({ orgId, partyId })
    return this.assertResult
  }
}

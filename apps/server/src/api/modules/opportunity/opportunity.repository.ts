import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lt,
  lte,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  crmOpportunities,
  organizationActivityLogs,
  type CrmOpportunity,
  type DB,
  type NewCrmOpportunity,
  type Tx,
} from "@avuny/db"
import { ActivityLogResource } from "@avuny/contracts"
import {
  OPPORTUNITY_AUDIT_EVENTS,
  OPPORTUNITY_OPEN_STAGES,
  OPPORTUNITY_STAGES,
  type OpportunityStage,
} from "@avuny/contracts/opportunity"

// ── filter types ───────────────────────────────────────────────────────────

export type OpportunityListFilters = {
  stage?: OpportunityStage
  ownerId?: string
  leadId?: string
  partyId?: string
  closeFrom?: string
  closeTo?: string
  search?: string
  page: number
  pageSize: number
}

export type OpportunityOptionsFilters = {
  search?: string
  after: { name: string; id: string } | null
  limit: number
}

export type OpportunityOptionRow = { id: string; name: string; sortKey: string }

/** Fields the service may write through `update`. */
export type OpportunityPatch = Partial<
  Pick<
    NewCrmOpportunity,
    | "ownerId"
    | "title"
    | "amountMinor"
    | "currencyCode"
    | "stage"
    | "expectedCloseDate"
    | "lostReason"
    | "wonAt"
    | "lostAt"
    | "partyId"
  >
>

export type PipelineStageTotal = {
  currencyCode: string
  amountMinor: string
}

export type PipelineStageSummary = {
  stage: OpportunityStage
  count: number
  totals: PipelineStageTotal[]
}

/** Filters for the pipeline report (DEAL-P4-01, SPEC §10). */
export type OpportunityReportFilters = {
  /** Inclusive start of the closed-deal period (from `YYYY-MM-DD`). */
  from?: Date
  /** Exclusive end of the closed-deal period (day after `to`). */
  toExclusive?: Date
  /** Scope the whole report to one owner. */
  ownerId?: string
}

export type OpportunityReportData = {
  closed: {
    won: number
    lost: number
    byOwner: { ownerId: string; won: number; lost: number }[]
  }
  averageDealSize: {
    currencyCode: string
    averageAmountMinor: string
    count: number
  }[]
  /** Open deals with the moment they entered their current stage. */
  openDeals: { createdAt: Date; stageEnteredAt: Date }[]
}

/**
 * Audit actions that put a deal into a (new) stage. `updated` is excluded
 * on purpose: an amount/title edit does not restart the stage clock.
 * `deleted` is excluded: soft-deleted deals are not open.
 */
const STAGE_ENTRY_ACTIONS = [
  OPPORTUNITY_AUDIT_EVENTS.CREATED,
  OPPORTUNITY_AUDIT_EVENTS.ADVANCED,
  OPPORTUNITY_AUDIT_EVENTS.WON,
  OPPORTUNITY_AUDIT_EVENTS.LOST,
  OPPORTUNITY_AUDIT_EVENTS.REOPENED,
] as const

// ── helpers ────────────────────────────────────────────────────────────────

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`)

function searchCondition(search: string | undefined): SQL | undefined {
  if (!search) return undefined
  const pattern = `%${escapeLike(search)}%`
  return ilike(crmOpportunities.title, pattern)
}

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const alive = (orgId: string) =>
  and(eq(crmOpportunities.orgId, orgId), isNull(crmOpportunities.deletedAt))

/** Stage order for the pipeline board (SPEC §3.1, seeded fixed list). */
const stageOrder = sql<number>`array_position(ARRAY[${sql.raw(
  OPPORTUNITY_STAGES.map((s) => `'${s}'`).join(", ")
)}], ${crmOpportunities.stage})`

// ── factory ────────────────────────────────────────────────────────────────

export function createOpportunityRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  return {
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    async insert(
      orgId: string,
      values: Omit<NewCrmOpportunity, "id" | "orgId">,
      tx?: Tx
    ): Promise<CrmOpportunity> {
      const [row] = await exec(tx)
        .insert(crmOpportunities)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Opportunity insert returned no row")
      return row
    },

    async findById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<CrmOpportunity | null> {
      const baseQuery = exec(tx)
        .select()
        .from(crmOpportunities)
        .where(and(alive(orgId), eq(crmOpportunities.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    async list(
      orgId: string,
      filters: OpportunityListFilters,
      tx?: Tx
    ): Promise<{ rows: CrmOpportunity[]; total: number }> {
      const search = searchCondition(filters.search)
      const where = and(
        alive(orgId),
        filters.stage ? eq(crmOpportunities.stage, filters.stage) : undefined,
        filters.ownerId
          ? eq(crmOpportunities.ownerId, filters.ownerId)
          : undefined,
        filters.leadId
          ? eq(crmOpportunities.leadId, filters.leadId)
          : undefined,
        filters.partyId
          ? eq(crmOpportunities.partyId, filters.partyId)
          : undefined,
        filters.closeFrom
          ? gte(crmOpportunities.expectedCloseDate, filters.closeFrom)
          : undefined,
        filters.closeTo
          ? lte(crmOpportunities.expectedCloseDate, filters.closeTo)
          : undefined,
        search
      )

      const rows = await exec(tx)
        .select()
        .from(crmOpportunities)
        .where(where)
        .orderBy(desc(crmOpportunities.createdAt), desc(crmOpportunities.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)

      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(crmOpportunities)
        .where(where)

      return { rows, total: counted?.total ?? 0 }
    },

    async listOptions(
      orgId: string,
      filters: OpportunityOptionsFilters,
      tx?: Tx
    ): Promise<OpportunityOptionRow[]> {
      const sortKey = sql<string>`lower(${crmOpportunities.title})`
      const search = searchCondition(filters.search)
      const afterCursor = filters.after
        ? sql`(${sortKey}, ${crmOpportunities.id}) > (${filters.after.name}::text, ${filters.after.id}::uuid)`
        : undefined

      return exec(tx)
        .select({
          id: crmOpportunities.id,
          name: crmOpportunities.title,
          sortKey,
        })
        .from(crmOpportunities)
        .where(and(alive(orgId), search, afterCursor))
        .orderBy(asc(sortKey), asc(crmOpportunities.id))
        .limit(filters.limit)
    },

    async update(
      orgId: string,
      id: string,
      patch: OpportunityPatch,
      tx?: Tx
    ): Promise<CrmOpportunity | null> {
      const [row] = await exec(tx)
        .update(crmOpportunities)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(alive(orgId), eq(crmOpportunities.id, id)))
        .returning()
      return row ?? null
    },

    /**
     * Soft-delete: sets `deleted_at`, never removes the row. Returns null
     * when the row is missing or already soft-deleted.
     */
    async softDelete(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<CrmOpportunity | null> {
      const [row] = await exec(tx)
        .update(crmOpportunities)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(alive(orgId), eq(crmOpportunities.id, id)))
        .returning()
      return row ?? null
    },

    /**
     * Pipeline board data (SPEC §10): one summary row per (stage,
     * currency) with the count and the summed `amount_minor`, plus every
     * non-deleted deal in board order (stage order, then newest first).
     * Sums are grouped by currency and never mixed (DEAL-R3); the sums
     * come back as text so no bigint precision is lost.
     */
    async pipeline(
      orgId: string,
      tx?: Tx
    ): Promise<{
      summaries: PipelineStageSummary[]
      items: CrmOpportunity[]
    }> {
      const grouped = await exec(tx)
        .select({
          stage: crmOpportunities.stage,
          currencyCode: crmOpportunities.currencyCode,
          count: sql<number>`count(*)::int`,
          total: sql<string>`sum(${crmOpportunities.amountMinor})::text`,
        })
        .from(crmOpportunities)
        .where(alive(orgId))
        .groupBy(crmOpportunities.stage, crmOpportunities.currencyCode)

      const byStage = new Map<string, PipelineStageSummary>()
      for (const stage of OPPORTUNITY_STAGES) {
        byStage.set(stage, { stage, count: 0, totals: [] })
      }
      for (const row of grouped) {
        const summary = byStage.get(row.stage)
        if (!summary) continue
        summary.count += row.count
        summary.totals.push({
          currencyCode: row.currencyCode,
          amountMinor: row.total ?? "0",
        })
      }
      // Totals are deterministic: sorted by currency code.
      for (const summary of byStage.values()) {
        summary.totals.sort((a, b) =>
          a.currencyCode.localeCompare(b.currencyCode)
        )
      }

      const items = await exec(tx)
        .select()
        .from(crmOpportunities)
        .where(alive(orgId))
        .orderBy(
          asc(stageOrder),
          desc(crmOpportunities.createdAt),
          desc(crmOpportunities.id)
        )

      return { summaries: [...byStage.values()], items }
    },

    /**
     * Pipeline report data (SPEC §10, DEAL-P4-01). Win rate and average
     * deal size cover WON/LOST deals closed in the period (`won_at` for
     * WON, `lost_at` for LOST); aging is a snapshot of open deals now.
     * "Days in current stage" comes from the audit trail (DEAL-AC9): the
     * latest stage-entry audit event for the deal, falling back to
     * `created_at` when no audit row exists (e.g. a deal created before
     * audit logging). Sums are grouped by currency, never mixed (DEAL-R3);
     * the average is rounded to the nearest minor unit in SQL.
     */
    async report(
      orgId: string,
      filters: OpportunityReportFilters,
      tx?: Tx
    ): Promise<OpportunityReportData> {
      const owner = filters.ownerId
        ? eq(crmOpportunities.ownerId, filters.ownerId)
        : undefined
      // The close moment depends on the outcome: won_at for WON, lost_at
      // for LOST.
      const closeAt = sql<Date>`case when ${crmOpportunities.stage} = 'WON' then ${crmOpportunities.wonAt} else ${crmOpportunities.lostAt} end`
      const inRange = and(
        filters.from ? gte(closeAt, filters.from) : undefined,
        filters.toExclusive ? lt(closeAt, filters.toExclusive) : undefined
      )

      const closedRows = await exec(tx)
        .select({
          stage: crmOpportunities.stage,
          ownerId: crmOpportunities.ownerId,
          count: sql<number>`count(*)::int`,
        })
        .from(crmOpportunities)
        .where(
          and(
            alive(orgId),
            inArray(crmOpportunities.stage, ["WON", "LOST"]),
            inRange,
            owner
          )
        )
        .groupBy(crmOpportunities.stage, crmOpportunities.ownerId)

      let won = 0
      let lost = 0
      const byOwnerMap = new Map<
        string,
        { ownerId: string; won: number; lost: number }
      >()
      for (const row of closedRows) {
        const entry = byOwnerMap.get(row.ownerId) ?? {
          ownerId: row.ownerId,
          won: 0,
          lost: 0,
        }
        if (row.stage === "WON") {
          won += row.count
          entry.won += row.count
        } else {
          lost += row.count
          entry.lost += row.count
        }
        byOwnerMap.set(row.ownerId, entry)
      }
      const byOwner = [...byOwnerMap.values()].sort((a, b) =>
        a.ownerId.localeCompare(b.ownerId)
      )

      const averageDealSize = await exec(tx)
        .select({
          currencyCode: crmOpportunities.currencyCode,
          averageAmountMinor: sql<string>`round(avg(${crmOpportunities.amountMinor}))::text`,
          count: sql<number>`count(*)::int`,
        })
        .from(crmOpportunities)
        .where(
          and(
            alive(orgId),
            eq(crmOpportunities.stage, "WON"),
            filters.from
              ? gte(crmOpportunities.wonAt, filters.from)
              : undefined,
            filters.toExclusive
              ? lt(crmOpportunities.wonAt, filters.toExclusive)
              : undefined,
            owner
          )
        )
        .groupBy(crmOpportunities.currencyCode)
      averageDealSize.sort((a, b) =>
        a.currencyCode.localeCompare(b.currencyCode)
      )

      const openRows = await exec(tx)
        .select({
          id: crmOpportunities.id,
          createdAt: crmOpportunities.createdAt,
        })
        .from(crmOpportunities)
        .where(
          and(
            alive(orgId),
            inArray(crmOpportunities.stage, [...OPPORTUNITY_OPEN_STAGES]),
            owner
          )
        )

      // Latest stage-entry audit row per deal (newest first, so the first
      // row seen per resource wins). Bounded by the org's opportunity
      // transition events; the entity index covers the scan.
      const stageEntries = await exec(tx)
        .select({
          resourceId: organizationActivityLogs.resourceId,
          enteredAt: organizationActivityLogs.createdAt,
        })
        .from(organizationActivityLogs)
        .where(
          and(
            eq(organizationActivityLogs.orgId, orgId),
            eq(
              organizationActivityLogs.resource,
              ActivityLogResource.OPPORTUNITY
            ),
            inArray(organizationActivityLogs.action, [...STAGE_ENTRY_ACTIONS])
          )
        )
        .orderBy(
          asc(organizationActivityLogs.resourceId),
          desc(organizationActivityLogs.createdAt),
          desc(organizationActivityLogs.id)
        )
      const enteredAt = new Map<string, Date>()
      for (const entry of stageEntries) {
        if (!enteredAt.has(entry.resourceId)) {
          enteredAt.set(entry.resourceId, entry.enteredAt)
        }
      }

      return {
        closed: { won, lost, byOwner },
        averageDealSize,
        openDeals: openRows.map((row) => ({
          createdAt: row.createdAt,
          stageEnteredAt: enteredAt.get(row.id) ?? row.createdAt,
        })),
      }
    },

    /**
     * Lead conversion hook (SPEC §2.3): sets `party_id` on every
     * non-deleted Deal of the Lead that does not have one yet. Called
     * from `convertLead` before the Lead is marked CONVERTED. WON deals
     * already have a party (win requires it); LOST deals get one too, so
     * a reopened deal can be won after conversion.
     */
    async setPartyForLeadDeals(
      orgId: string,
      leadId: string,
      partyId: string,
      tx?: Tx
    ): Promise<void> {
      await exec(tx)
        .update(crmOpportunities)
        .set({ partyId, updatedAt: new Date() })
        .where(
          and(
            alive(orgId),
            eq(crmOpportunities.leadId, leadId),
            isNull(crmOpportunities.partyId)
          )
        )
    },
  }
}

export type OpportunityRepository = ReturnType<
  typeof createOpportunityRepository
>

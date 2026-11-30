import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  isNull,
  lte,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  crmOpportunities,
  type CrmOpportunity,
  type DB,
  type NewCrmOpportunity,
  type Tx,
} from "@avuny/db"
import {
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

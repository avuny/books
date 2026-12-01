import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  isNull,
  lt,
  or,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  crmLeads,
  crmOpportunities,
  type CrmLead,
  type DB,
  type NewCrmLead,
  type Tx,
} from "@avuny/db"
import type { LeadSource, LeadStatus } from "@avuny/contracts/lead"

// ── filter types ───────────────────────────────────────────────────────────

export type LeadListFilters = {
  status?: LeadStatus
  ownerId?: string
  source?: LeadSource
  search?: string
  page: number
  pageSize: number
}

export type LeadOptionsFilters = {
  search?: string
  after: { name: string; id: string } | null
  limit: number
}

export type LeadOptionRow = { id: string; name: string; sortKey: string }

/** One grouped outcome count for the conversion report (LP4-01). */
export type LeadConversionOutcomeRow = {
  source: LeadSource | null
  status: "CONVERTED" | "DISQUALIFIED"
  count: number
}

export type LeadConversionOutcomeFilters = {
  /** Inclusive lower bound on createdAt (start of the `from` day). */
  from?: Date
  /** Exclusive upper bound on createdAt (start of the day after `to`). */
  toExclusive?: Date
  source?: LeadSource
}

/** Fields the service may write through `update`. */
export type LeadPatch = Partial<
  Pick<
    NewCrmLead,
    | "ownerId"
    | "companyName"
    | "contactName"
    | "email"
    | "phone"
    | "source"
    | "status"
    | "disqualifiedReason"
    | "convertedPartyId"
  >
>

// ── helpers ────────────────────────────────────────────────────────────────

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`)

/** Options display name: the company when known, else the contact name. */
const optionName = sql<string>`coalesce(${crmLeads.companyName}, ${crmLeads.contactName})`

function searchCondition(search: string | undefined): SQL | undefined {
  if (!search) return undefined
  const pattern = `%${escapeLike(search)}%`
  return or(
    ilike(crmLeads.contactName, pattern),
    ilike(crmLeads.companyName, pattern),
    ilike(crmLeads.email, pattern),
    ilike(crmLeads.phone, pattern)
  )
}

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const alive = (orgId: string) =>
  and(eq(crmLeads.orgId, orgId), isNull(crmLeads.deletedAt))

// ── factory ────────────────────────────────────────────────────────────────

export function createLeadRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  return {
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    async insert(
      orgId: string,
      values: Omit<NewCrmLead, "id" | "orgId">,
      tx?: Tx
    ): Promise<CrmLead> {
      const [row] = await exec(tx)
        .insert(crmLeads)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Lead insert returned no row")
      return row
    },

    async findById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<CrmLead | null> {
      const baseQuery = exec(tx)
        .select()
        .from(crmLeads)
        .where(and(alive(orgId), eq(crmLeads.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      return row ?? null
    },

    async list(
      orgId: string,
      filters: LeadListFilters,
      tx?: Tx
    ): Promise<{ rows: CrmLead[]; total: number }> {
      const search = searchCondition(filters.search)
      const where = and(
        alive(orgId),
        filters.status ? eq(crmLeads.status, filters.status) : undefined,
        filters.ownerId ? eq(crmLeads.ownerId, filters.ownerId) : undefined,
        filters.source ? eq(crmLeads.source, filters.source) : undefined,
        search
      )

      const rows = await exec(tx)
        .select()
        .from(crmLeads)
        .where(where)
        .orderBy(desc(crmLeads.createdAt), desc(crmLeads.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)

      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(crmLeads)
        .where(where)

      return { rows, total: counted?.total ?? 0 }
    },

    async listOptions(
      orgId: string,
      filters: LeadOptionsFilters,
      tx?: Tx
    ): Promise<LeadOptionRow[]> {
      const sortKey = sql<string>`lower(${optionName})`
      const search = searchCondition(filters.search)
      const afterCursor = filters.after
        ? sql`(${sortKey}, ${crmLeads.id}) > (${filters.after.name}::text, ${filters.after.id}::uuid)`
        : undefined

      return exec(tx)
        .select({ id: crmLeads.id, name: optionName, sortKey })
        .from(crmLeads)
        .where(and(alive(orgId), search, afterCursor))
        .orderBy(asc(sortKey), asc(crmLeads.id))
        .limit(filters.limit)
    },

    async update(
      orgId: string,
      id: string,
      patch: LeadPatch,
      tx?: Tx
    ): Promise<CrmLead | null> {
      const [row] = await exec(tx)
        .update(crmLeads)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(alive(orgId), eq(crmLeads.id, id)))
        .returning()
      return row ?? null
    },

    /**
     * Soft-delete: sets `deleted_at`, never removes the row (first
     * soft-delete in the repo). Returns null when the row is missing or
     * already soft-deleted.
     */
    async softDelete(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<CrmLead | null> {
      const [row] = await exec(tx)
        .update(crmLeads)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(alive(orgId), eq(crmLeads.id, id)))
        .returning()
      return row ?? null
    },

    /**
     * Conversion outcomes for the report (LP4-01, SPEC §10): live counts
     * of CONVERTED / DISQUALIFIED leads grouped by source, over an
     * inclusive whole-day window on createdAt. Soft-deleted rows are
     * excluded; there is no reporting table, so the report always matches
     * crm_leads.
     */
    async countConversionOutcomes(
      orgId: string,
      filters: LeadConversionOutcomeFilters,
      tx?: Tx
    ): Promise<LeadConversionOutcomeRow[]> {
      const where = and(
        alive(orgId),
        or(
          eq(crmLeads.status, "CONVERTED"),
          eq(crmLeads.status, "DISQUALIFIED")
        ),
        filters.source ? eq(crmLeads.source, filters.source) : undefined,
        filters.from ? gte(crmLeads.createdAt, filters.from) : undefined,
        filters.toExclusive
          ? lt(crmLeads.createdAt, filters.toExclusive)
          : undefined
      )
      const rows = await exec(tx)
        .select({
          source: crmLeads.source,
          status: crmLeads.status,
          count: sql<number>`count(*)::int`,
        })
        .from(crmLeads)
        .where(where)
        .groupBy(crmLeads.source, crmLeads.status)
      return rows.map((r) => ({
        source: r.source as LeadSource | null,
        status: r.status as "CONVERTED" | "DISQUALIFIED",
        count: r.count,
      }))
    },

    /**
     * Count non-deleted Opportunities of this Lead (Deal split, issue
     * #237). Delete is blocked while the count is > 0 (SPEC §5.3).
     */
    async countOpportunities(
      orgId: string,
      leadId: string,
      tx?: Tx
    ): Promise<number> {
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(crmOpportunities)
        .where(
          and(
            eq(crmOpportunities.orgId, orgId),
            eq(crmOpportunities.leadId, leadId),
            isNull(crmOpportunities.deletedAt)
          )
        )
      return counted?.total ?? 0
    },
  }
}

export type LeadRepository = ReturnType<typeof createLeadRepository>

import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  ilike,
  inArray,
  isNull,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  crmCampaignRecipients,
  crmCampaigns,
  crmLeads,
  crmOpportunities,
  type CrmCampaign,
  type CrmCampaignRecipient,
  type DB,
  type NewCrmCampaign,
  type NewCrmCampaignRecipient,
  type Tx,
} from "@avuny/db"
import type {
  CampaignChannel,
  CampaignStatus,
} from "@avuny/contracts/campaign"

// ── filter types ───────────────────────────────────────────────────────────

export type CampaignListFilters = {
  status?: CampaignStatus
  channel?: CampaignChannel
  search?: string
  page: number
  pageSize: number
}

export type CampaignOptionsFilters = {
  search?: string
  after: { name: string; id: string } | null
  limit: number
}

export type CampaignOptionRow = { id: string; name: string; sortKey: string }

/** Fields the service may write through `update`. */
export type CampaignPatch = Partial<
  Pick<
    NewCrmCampaign,
    | "name"
    | "channel"
    | "startDate"
    | "endDate"
    | "costMinor"
    | "currencyCode"
    | "ownerId"
    | "status"
  >
>

/** A campaign row with its list/detail counts (SPEC §7). */
export type CampaignAggregateRow = CrmCampaign & {
  recipientCount: number
  attributedLeadCount: number
}

/** A recipient row with the Lead's display name when it enrols a Lead. */
export type CampaignRecipientRow = CrmCampaignRecipient & {
  leadDisplayName: string | null
}

export type CampaignRecipientListFilters = {
  page: number
  pageSize: number
}

/** Live report aggregates (SPEC §10): no reporting table. */
export type CampaignReportRow = {
  leadsSourced: number
  convertedLeads: number
  opportunitiesWon: number
  revenueByCurrency: { currencyCode: string; amountMinor: string }[]
}

// ── helpers ────────────────────────────────────────────────────────────────

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`)

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const alive = (orgId: string) =>
  and(eq(crmCampaigns.orgId, orgId), isNull(crmCampaigns.deletedAt))

/** Lead rows attributed to this campaign (first-touch, CAM-R2). */
const attributedLeads = (orgId: string, campaignId: string) =>
  and(
    eq(crmLeads.orgId, orgId),
    eq(crmLeads.campaignId, campaignId),
    isNull(crmLeads.deletedAt)
  )

function searchCondition(search: string | undefined): SQL | undefined {
  if (!search) return undefined
  return ilike(crmCampaigns.name, `%${escapeLike(search)}%`)
}

function constraintOf(err: unknown, sqlState: string): string | null {
  const e = err as {
    code?: string
    constraint?: string
    constraint_name?: string
    cause?: unknown
  }
  if (e && e.code === sqlState) return e.constraint ?? e.constraint_name ?? ""
  return e?.cause ? constraintOf(e.cause, sqlState) : null
}

// ── factory ────────────────────────────────────────────────────────────────

export function createCampaignRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  /**
   * Aggregate counts per campaign, as grouped queries (the `getReport`
   * pattern). A correlated `count(*)` subquery does NOT work here:
   * columns interpolated into a raw `sql` fragment render unqualified
   * (`"org_id" = "org_id"` compares a row to itself, `"campaign_id" =
   * "id"` never matches), so both counts silently came back 0 — caught
   * by the CAM-P2 integration suite (add-recipient returned
   * `recipientCount: 0`). Grouped queries keep the counts honest.
   */
  async function loadCounts(
    orgId: string,
    campaignIds: string[],
    tx?: Tx
  ): Promise<
    Map<string, { recipientCount: number; attributedLeadCount: number }>
  > {
    const counts = new Map<
      string,
      { recipientCount: number; attributedLeadCount: number }
    >()
    for (const id of campaignIds) {
      counts.set(id, { recipientCount: 0, attributedLeadCount: 0 })
    }
    if (campaignIds.length === 0) return counts

    const recipients = await exec(tx)
      .select({
        campaignId: crmCampaignRecipients.campaignId,
        n: sql<number>`count(*)::int`,
      })
      .from(crmCampaignRecipients)
      .where(
        and(
          eq(crmCampaignRecipients.orgId, orgId),
          inArray(crmCampaignRecipients.campaignId, campaignIds)
        )
      )
      .groupBy(crmCampaignRecipients.campaignId)
    for (const r of recipients) {
      const c = counts.get(r.campaignId)
      if (c) c.recipientCount = r.n
    }

    const leads = await exec(tx)
      .select({
        campaignId: crmLeads.campaignId,
        n: sql<number>`count(*)::int`,
      })
      .from(crmLeads)
      .where(
        and(
          eq(crmLeads.orgId, orgId),
          inArray(crmLeads.campaignId, campaignIds),
          isNull(crmLeads.deletedAt)
        )
      )
      .groupBy(crmLeads.campaignId)
    for (const l of leads) {
      if (!l.campaignId) continue
      const c = counts.get(l.campaignId)
      if (c) c.attributedLeadCount = l.n
    }
    return counts
  }

  return {
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    async insert(
      orgId: string,
      values: Omit<NewCrmCampaign, "id" | "orgId">,
      tx?: Tx
    ): Promise<CrmCampaign> {
      const [row] = await exec(tx)
        .insert(crmCampaigns)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("Campaign insert returned no row")
      return row
    },

    async findById(
      orgId: string,
      id: string,
      tx?: Tx,
      opts: { lock?: boolean } = {}
    ): Promise<CampaignAggregateRow | null> {
      const baseQuery = exec(tx)
        .select({
          ...getTableColumns(crmCampaigns),
        })
        .from(crmCampaigns)
        .where(and(alive(orgId), eq(crmCampaigns.id, id)))
        .limit(1)
      const [row] = opts.lock
        ? await baseQuery.for("no key update")
        : await baseQuery
      if (!row) return null
      const counts = await loadCounts(orgId, [row.id], tx)
      const c = counts.get(row.id) ?? {
        recipientCount: 0,
        attributedLeadCount: 0,
      }
      return { ...row, ...c }
    },

    async list(
      orgId: string,
      filters: CampaignListFilters,
      tx?: Tx
    ): Promise<{ rows: CampaignAggregateRow[]; total: number }> {
      const search = searchCondition(filters.search)
      const where = and(
        alive(orgId),
        filters.status ? eq(crmCampaigns.status, filters.status) : undefined,
        filters.channel
          ? eq(crmCampaigns.channel, filters.channel)
          : undefined,
        search
      )

      const rows = await exec(tx)
        .select({
          ...getTableColumns(crmCampaigns),
        })
        .from(crmCampaigns)
        .where(where)
        .orderBy(desc(crmCampaigns.createdAt), desc(crmCampaigns.id))
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)

      const counts = await loadCounts(
        orgId,
        rows.map((r) => r.id),
        tx
      )
      const aggregates = rows.map((r) => ({
        ...r,
        ...(counts.get(r.id) ?? {
          recipientCount: 0,
          attributedLeadCount: 0,
        }),
      }))

      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(crmCampaigns)
        .where(where)

      return { rows: aggregates, total: counted?.total ?? 0 }
    },

    async listOptions(
      orgId: string,
      filters: CampaignOptionsFilters,
      tx?: Tx
    ): Promise<CampaignOptionRow[]> {
      const sortKey = sql<string>`lower(${crmCampaigns.name})`
      const search = searchCondition(filters.search)
      const afterCursor = filters.after
        ? sql`(${sortKey}, ${crmCampaigns.id}) > (${filters.after.name}::text, ${filters.after.id}::uuid)`
        : undefined

      return exec(tx)
        .select({ id: crmCampaigns.id, name: crmCampaigns.name, sortKey })
        .from(crmCampaigns)
        .where(and(alive(orgId), search, afterCursor))
        .orderBy(asc(sortKey), asc(crmCampaigns.id))
        .limit(filters.limit)
    },

    async update(
      orgId: string,
      id: string,
      patch: CampaignPatch,
      tx?: Tx
    ): Promise<CrmCampaign | null> {
      const [row] = await exec(tx)
        .update(crmCampaigns)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(alive(orgId), eq(crmCampaigns.id, id)))
        .returning()
      return row ?? null
    },

    /**
     * Soft-delete: sets `deleted_at`, never removes the row. Returns null
     * when the row is missing or already soft-deleted. Recipients and
     * attributed Leads are retained (SPEC §8).
     */
    async softDelete(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<CrmCampaign | null> {
      const [row] = await exec(tx)
        .update(crmCampaigns)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(alive(orgId), eq(crmCampaigns.id, id)))
        .returning()
      return row ?? null
    },

    /**
     * Restore: clears `deleted_at`, restoring the exact prior state
     * (CAM-R6). Only a soft-deleted row can be restored.
     */
    async restore(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<CrmCampaign | null> {
      const [row] = await exec(tx)
        .update(crmCampaigns)
        .set({ deletedAt: null, updatedAt: new Date() })
        .where(
          and(
            eq(crmCampaigns.orgId, orgId),
            eq(crmCampaigns.id, id),
            sql`${crmCampaigns.deletedAt} IS NOT NULL`
          )
        )
        .returning()
      return row ?? null
    },

    /* ---------------------------------------------------------- recipients */

    /**
     * Lead existence check for enrolment (CAM-R3): a recipient Lead must
     * exist in this organization and not be soft-deleted. Party checks go
     * through the Party service, never through a table read here.
     */
    async findLeadById(
      orgId: string,
      leadId: string,
      tx?: Tx
    ): Promise<{ id: string } | null> {
      const [row] = await exec(tx)
        .select({ id: crmLeads.id })
        .from(crmLeads)
        .where(
          and(
            eq(crmLeads.orgId, orgId),
            eq(crmLeads.id, leadId),
            isNull(crmLeads.deletedAt)
          )
        )
        .limit(1)
      return row ?? null
    },

    async listRecipients(
      orgId: string,
      campaignId: string,
      filters: CampaignRecipientListFilters,
      tx?: Tx
    ): Promise<{ rows: CampaignRecipientRow[]; total: number }> {
      const where = and(
        eq(crmCampaignRecipients.orgId, orgId),
        eq(crmCampaignRecipients.campaignId, campaignId)
      )

      const rows = await exec(tx)
        .select({
          ...getTableColumns(crmCampaignRecipients),
          leadDisplayName:
            sql<string | null>`coalesce(${crmLeads.companyName}, ${crmLeads.contactName})`,
        })
        .from(crmCampaignRecipients)
        .leftJoin(
          crmLeads,
          and(
            eq(crmLeads.id, crmCampaignRecipients.leadId),
            eq(crmLeads.orgId, orgId)
          )
        )
        .where(where)
        .orderBy(
          desc(crmCampaignRecipients.createdAt),
          desc(crmCampaignRecipients.id)
        )
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize)

      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(crmCampaignRecipients)
        .where(where)

      return { rows, total: counted?.total ?? 0 }
    },

    async findRecipientById(
      orgId: string,
      campaignId: string,
      recipientId: string,
      tx?: Tx
    ): Promise<CrmCampaignRecipient | null> {
      const [row] = await exec(tx)
        .select()
        .from(crmCampaignRecipients)
        .where(
          and(
            eq(crmCampaignRecipients.orgId, orgId),
            eq(crmCampaignRecipients.campaignId, campaignId),
            eq(crmCampaignRecipients.id, recipientId)
          )
        )
        .limit(1)
      return row ?? null
    },

    /**
     * Duplicate pre-check (CAM-R3): the same addressee cannot be enrolled
     * twice in one campaign. The partial unique indexes are the final
     * guard; `insertRecipient` maps their violation to the same reason.
     */
    async findRecipientByAddressee(
      orgId: string,
      campaignId: string,
      addressee: { leadId?: string; partyId?: string },
      tx?: Tx
    ): Promise<CrmCampaignRecipient | null> {
      const [row] = await exec(tx)
        .select()
        .from(crmCampaignRecipients)
        .where(
          and(
            eq(crmCampaignRecipients.orgId, orgId),
            eq(crmCampaignRecipients.campaignId, campaignId),
            addressee.leadId
              ? eq(crmCampaignRecipients.leadId, addressee.leadId)
              : eq(crmCampaignRecipients.partyId, addressee.partyId as string)
          )
        )
        .limit(1)
      return row ?? null
    },

    async insertRecipient(
      orgId: string,
      values: Omit<NewCrmCampaignRecipient, "id" | "orgId">,
      tx?: Tx
    ): Promise<
      | { ok: true; row: CrmCampaignRecipient }
      | { ok: false; reason: "duplicate" }
    > {
      try {
        const [row] = await exec(tx)
          .insert(crmCampaignRecipients)
          .values({ ...values, orgId })
          .returning()
        if (!row) throw new Error("Recipient insert returned no row")
        return { ok: true as const, row }
      } catch (err) {
        const constraint = constraintOf(err, "23505")
        if (
          constraint === "ux_crm_campaign_recipient_campaign_lead" ||
          constraint === "ux_crm_campaign_recipient_campaign_party"
        ) {
          return { ok: false as const, reason: "duplicate" as const }
        }
        throw err
      }
    },

    /**
     * Hard delete of the recipient row only (SPEC §3.2): it deletes no
     * Lead, no Party and no campaign. Returns null when the row is
     * missing.
     */
    async deleteRecipient(
      orgId: string,
      campaignId: string,
      recipientId: string,
      tx?: Tx
    ): Promise<CrmCampaignRecipient | null> {
      const [row] = await exec(tx)
        .delete(crmCampaignRecipients)
        .where(
          and(
            eq(crmCampaignRecipients.orgId, orgId),
            eq(crmCampaignRecipients.campaignId, campaignId),
            eq(crmCampaignRecipients.id, recipientId)
          )
        )
        .returning()
      return row ?? null
    },

    /* -------------------------------------------------------------- report */

    /**
     * Per-campaign report (SPEC §10): live aggregates, no reporting table.
     * Leads sourced = Lead rows with campaign_id = this campaign
     * (first-touch, CAM-R2); converted = those with status CONVERTED.
     * Won opportunities = Opportunities whose Lead is attributed here and
     * whose stage is WON; revenue is summed per currency, never across
     * currencies (CAM-R8). Recipients are never counted as sourced leads.
     */
    async getReport(
      orgId: string,
      campaignId: string,
      tx?: Tx
    ): Promise<CampaignReportRow> {
      const leadCounts = await exec(tx)
        .select({
          status: crmLeads.status,
          count: sql<number>`count(*)::int`,
        })
        .from(crmLeads)
        .where(attributedLeads(orgId, campaignId))
        .groupBy(crmLeads.status)

      let leadsSourced = 0
      let convertedLeads = 0
      for (const row of leadCounts) {
        leadsSourced += row.count
        if (row.status === "CONVERTED") convertedLeads += row.count
      }

      const won = await exec(tx)
        .select({
          currencyCode: crmOpportunities.currencyCode,
          count: sql<number>`count(*)::int`,
          total: sql<string>`sum(${crmOpportunities.amountMinor})::text`,
        })
        .from(crmOpportunities)
        .innerJoin(
          crmLeads,
          and(
            eq(crmOpportunities.leadId, crmLeads.id),
            eq(crmOpportunities.orgId, crmLeads.orgId)
          )
        )
        .where(
          and(
            eq(crmOpportunities.orgId, orgId),
            eq(crmOpportunities.stage, "WON"),
            isNull(crmOpportunities.deletedAt),
            attributedLeads(orgId, campaignId)
          )
        )
        .groupBy(crmOpportunities.currencyCode)

      let opportunitiesWon = 0
      const revenueByCurrency: { currencyCode: string; amountMinor: string }[] =
        []
      for (const row of won) {
        opportunitiesWon += row.count
        revenueByCurrency.push({
          currencyCode: row.currencyCode,
          amountMinor: row.total ?? "0",
        })
      }
      revenueByCurrency.sort((a, b) =>
        a.currencyCode.localeCompare(b.currencyCode)
      )

      return { leadsSourced, convertedLeads, opportunitiesWon, revenueByCurrency }
    },
  }
}

export type CampaignRepository = ReturnType<typeof createCampaignRepository>

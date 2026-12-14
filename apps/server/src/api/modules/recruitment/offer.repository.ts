import {
  and,
  desc,
  eq,
  isNull,
  sql,
  type SQL,
} from "drizzle-orm"
import {
  hrOffers,
  type DB,
  type HrOffer,
  type NewHrOffer,
  type Tx,
} from "@avuny/db"
import type { OfferStatus } from "@avuny/contracts/recruitment"

export interface OfferListFilters {
  status?: OfferStatus
  applicationId?: string
  page: number
  pageSize: number
  /** Scope filter: only rows created by these users (undefined = all). */
  createdBy?: string[]
}

export type OfferPatch = Partial<
  Pick<
    NewHrOffer,
    | "salaryAmount"
    | "salaryCurrency"
    | "startDate"
    | "termsNote"
    | "expiresAt"
    | "status"
    | "decidedBy"
    | "decidedAt"
  >
>

/** A soft-deleted row is invisible to every read (get → 404, lists exclude). */
const alive = (orgId: string) =>
  and(eq(hrOffers.orgId, orgId), isNull(hrOffers.deletedAt))

export function createOfferRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function insert(
    orgId: string,
    values: Omit<NewHrOffer, "orgId">,
    tx?: Tx
  ): Promise<HrOffer> {
    const [row] = await exec(tx)
      .insert(hrOffers)
      .values({ ...values, orgId })
      .returning()
    if (!row) throw new Error("Offer insert returned no row")
    return row
  }

  async function findById(
    orgId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<HrOffer | null> {
    const query = exec(tx)
      .select()
      .from(hrOffers)
      .where(and(alive(orgId), eq(hrOffers.id, id)))
      .limit(1)
    if (opts?.lock) query.for("no key update")
    const [row] = await query
    return row ?? null
  }

  /**
   * List rows NEVER carry proposed terms (D-REC-4): the select list
   * excludes the terms columns entirely — the service never fetches a
   * row and deletes fields.
   */
  async function list(
    orgId: string,
    filters: OfferListFilters,
    tx?: Tx
  ): Promise<{ rows: HrOffer[]; total: number }> {
    const conditions: (SQL | undefined)[] = [alive(orgId)]
    if (filters.status) {
      conditions.push(eq(hrOffers.status, filters.status))
    }
    if (filters.applicationId) {
      conditions.push(eq(hrOffers.applicationId, filters.applicationId))
    }
    if (filters.createdBy) {
      conditions.push(
        sql`${hrOffers.createdBy} IN (${sql.join(
          filters.createdBy.map((id) => sql`${id}`),
          sql`, `
        )})`
      )
    }
    const where = and(...conditions)
    const rows = await exec(tx)
      .select()
      .from(hrOffers)
      .where(where)
      .orderBy(desc(hrOffers.createdAt), desc(hrOffers.id))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize)
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrOffers)
      .where(where)
    return { rows, total: counted?.count ?? 0 }
  }

  async function update(
    orgId: string,
    id: string,
    patch: OfferPatch,
    tx?: Tx
  ): Promise<HrOffer | null> {
    const [row] = await exec(tx)
      .update(hrOffers)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(alive(orgId), eq(hrOffers.id, id)))
      .returning()
    return row ?? null
  }

  async function softDelete(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<HrOffer | null> {
    const [row] = await exec(tx)
      .update(hrOffers)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(alive(orgId), eq(hrOffers.id, id)))
      .returning()
    return row ?? null
  }

  /** How many live offers does this application have. */
  async function countByApplication(
    orgId: string,
    applicationId: string,
    tx?: Tx
  ): Promise<number> {
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrOffers)
      .where(
        and(
          eq(hrOffers.orgId, orgId),
          eq(hrOffers.applicationId, applicationId),
          isNull(hrOffers.deletedAt)
        )
      )
    return counted?.count ?? 0
  }

  /** How many offers are still pending (DRAFT or SENT) — canDisable blocker. */
  async function countPending(orgId: string, tx?: Tx): Promise<number> {
    const [counted] = await exec(tx)
      .select({ count: sql<number>`count(*)::int` })
      .from(hrOffers)
      .where(
        and(
          alive(orgId),
          sql`${hrOffers.status} IN ('DRAFT', 'SENT')`
        )
      )
    return counted?.count ?? 0
  }

  return {
    transaction,
    insert,
    findById,
    list,
    update,
    softDelete,
    countByApplication,
    countPending,
  }
}

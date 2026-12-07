import {
  and,
  asc,
  count,
  desc,
  eq,
  type SQL,
} from "drizzle-orm"
import {
  hrProfileChangeRequests,
  type DB,
  type HrProfileChangeRequest,
  type NewHrProfileChangeRequest,
  type Tx,
} from "@avuny/db"
import type { ProfileChangeRequestStatus } from "@avuny/contracts/self-service"

// ── filter types ───────────────────────────────────────────────────────────

export type ProfileChangeRequestListFilters = {
  employeeId?: string
  status?: ProfileChangeRequestStatus
  page: number
  pageSize: number
}

/** Fields the service may write through `update`. */
export type ProfileChangeRequestPatch = Partial<
  Pick<
    NewHrProfileChangeRequest,
    "status" | "decidedBy" | "decisionNote" | "decidedAt"
  >
>

export function createSelfServiceRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx) => tx ?? db
  /** Rows are append-only history (H8): no deleted_at column, no alive filter. */
  const inOrg = (orgId: string, conditions: SQL[]) =>
    and(eq(hrProfileChangeRequests.orgId, orgId), ...conditions)

  return {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    async insertProfileChangeRequest(
      orgId: string,
      values: Omit<NewHrProfileChangeRequest, "id" | "orgId">,
      tx?: Tx
    ): Promise<HrProfileChangeRequest> {
      const [row] = await exec(tx)
        .insert(hrProfileChangeRequests)
        .values({ ...values, orgId })
        .returning()
      if (!row) throw new Error("insertProfileChangeRequest returned no row")
      return row
    },

    async findProfileChangeRequestById(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<HrProfileChangeRequest | null> {
      const [row] = await exec(tx)
        .select()
        .from(hrProfileChangeRequests)
        .where(
          inOrg(orgId, [eq(hrProfileChangeRequests.id, id)])
        )
        .limit(1)
      return row ?? null
    },

    async listProfileChangeRequests(
      orgId: string,
      filters: ProfileChangeRequestListFilters,
      tx?: Tx
    ): Promise<{ rows: HrProfileChangeRequest[]; total: number }> {
      const conditions: SQL[] = []
      if (filters.employeeId) {
        conditions.push(
          eq(hrProfileChangeRequests.employeeId, filters.employeeId)
        )
      }
      if (filters.status) {
        conditions.push(eq(hrProfileChangeRequests.status, filters.status))
      }
      const where = inOrg(orgId, conditions)
      const [rows, totalRows] = await Promise.all([
        exec(tx)
          .select()
          .from(hrProfileChangeRequests)
          .where(where)
          .orderBy(
            desc(hrProfileChangeRequests.createdAt),
            asc(hrProfileChangeRequests.id)
          )
          .limit(filters.pageSize)
          .offset((filters.page - 1) * filters.pageSize),
        exec(tx)
          .select({ value: count() })
          .from(hrProfileChangeRequests)
          .where(where),
      ])
      return { rows, total: totalRows[0]?.value ?? 0 }
    },

    async updateProfileChangeRequest(
      orgId: string,
      id: string,
      patch: ProfileChangeRequestPatch,
      tx?: Tx
    ): Promise<HrProfileChangeRequest | null> {
      const [row] = await exec(tx)
        .update(hrProfileChangeRequests)
        .set(patch)
        .where(
          inOrg(orgId, [eq(hrProfileChangeRequests.id, id)])
        )
        .returning()
      return row ?? null
    },

    /** DRAFT requests block disabling (FEATURES-SPEC §6 D4). */
    async countDraftChangeRequests(orgId: string, tx?: Tx): Promise<number> {
      const [row] = await exec(tx)
        .select({ value: count() })
        .from(hrProfileChangeRequests)
        .where(
          inOrg(orgId, [
            eq(hrProfileChangeRequests.status, "DRAFT"),
          ])
        )
      return row?.value ?? 0
    },

    /** PENDING (undecided) requests block disabling (SPEC §2). */
    async countPendingChangeRequests(
      orgId: string,
      tx?: Tx
    ): Promise<number> {
      const [row] = await exec(tx)
        .select({ value: count() })
        .from(hrProfileChangeRequests)
        .where(
          inOrg(orgId, [
            eq(hrProfileChangeRequests.status, "PENDING"),
          ])
        )
      return row?.value ?? 0
    },

    /** Pending requests for one employee (home profile-section summary). */
    async countPendingChangeRequestsForEmployee(
      orgId: string,
      employeeId: string,
      tx?: Tx
    ): Promise<number> {
      const [row] = await exec(tx)
        .select({ value: count() })
        .from(hrProfileChangeRequests)
        .where(
          inOrg(orgId, [
            eq(hrProfileChangeRequests.employeeId, employeeId),
            eq(hrProfileChangeRequests.status, "PENDING"),
          ])
        )
      return row?.value ?? 0
    },
  }
}

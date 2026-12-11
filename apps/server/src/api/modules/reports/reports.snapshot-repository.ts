import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm"
import {
  hrReportSnapshotEntries,
  hrReportSnapshots,
  type DB,
  type HrReportSnapshot,
  type Tx,
} from "@avuny/db"
import type { HeadcountCountedStatus } from "@avuny/contracts/reports"
import type { HeadcountAggregateRow } from "./reports.types.js"

/**
 * Snapshot repository (HR 14, #476, D-REP-2): the only tables the
 * reports module owns. Every query is organization-scoped and
 * soft-deleted rows are invisible. Entries carry employee /
 * department / HR-branch / manager soft references and the counted
 * status only — no sensitive fields (H7). History is append-only:
 * there is deliberately no update or delete path.
 */

export interface SnapshotEntryInput {
  employeeId: string
  departmentId: string | null
  branchId: string | null
  managerId: string | null
  status: HeadcountCountedStatus
}

export interface SnapshotScopeFilter {
  /**
   * Scope narrowing on frozen entries: "all" reads every entry;
   * "own" only the actor's employee entry; "direct-reports" the
   * actor's entry plus entries whose frozen manager is the actor.
   * A null employeeId with a narrowed scope reads nothing.
   */
  scope: "all" | "direct-reports" | "own"
  employeeId: string | null
  departmentId: string | null
  branchId: string | null
}

const aliveSnapshot = (orgId: string) =>
  and(eq(hrReportSnapshots.orgId, orgId), isNull(hrReportSnapshots.deletedAt))
const aliveEntry = (orgId: string) =>
  and(
    eq(hrReportSnapshotEntries.orgId, orgId),
    isNull(hrReportSnapshotEntries.deletedAt)
  )

/**
 * True when an insert failed on the (org_id, month, version) unique
 * constraint — a concurrent capture won the version race. Detected
 * by SQLSTATE 23505 or the constraint name in the driver message;
 * other unique failures (entry duplicates) are not swallowed.
 */
function isVersionConflict(error: unknown): boolean {
  const text =
    error instanceof Error ? `${error.message} ${String(error.cause ?? "")}` : ""
  const code = (error as { code?: unknown } | null)?.code
  return (
    text.includes("ux_hr_report_snapshot_org_month_version") ||
    (code === "23505" && text.includes("hr_report_snapshots"))
  )
}

export function createReportSnapshotRepository({ db }: { db: DB | Tx }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  const transaction = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
    db.transaction(fn)

  async function findLatestForMonth(
    orgId: string,
    month: string,
    tx?: Tx
  ): Promise<HrReportSnapshot | null> {
    const [row] = await exec(tx)
      .select()
      .from(hrReportSnapshots)
      .where(and(aliveSnapshot(orgId), eq(hrReportSnapshots.month, month)))
      .orderBy(desc(hrReportSnapshots.version))
      .limit(1)
    return row ?? null
  }

  /**
   * Capture one immutable version for a month (D-REP-2).
   *
   * Semantics: an explicit capture always creates the next version
   * (max + 1) with its entries, atomically in one transaction; it
   * never edits or reuses an earlier version, even when the counted
   * set is identical. The one exception is a concurrent capture of
   * the same month: the loser of the (org, month, version) unique
   * race returns the winner's latest version with `created: false`
   * instead of failing or writing a duplicate version, so a retried
   * or double-submitted capture is safe. The caller audits only
   * when `created` is true.
   *
   * Limit (named, training/employee precedent): the Neon HTTP
   * driver has no real multi-statement transactions, so atomicity
   * rests on the unique constraints as the backstop; a capture that
   * fails between the snapshot row and its entries can leave an
   * entry_count that disagrees with the entry rows, which the next
   * explicit capture supersedes with a new version.
   */
  async function capture(
    orgId: string,
    input: {
      month: string
      entries: readonly SnapshotEntryInput[]
      createdBy: string
      capturedAt: Date
    }
  ): Promise<{ snapshot: HrReportSnapshot; created: boolean }> {
    try {
      const snapshot = await transaction(async (tx) => {
        const [latest] = await exec(tx)
          .select({ version: hrReportSnapshots.version })
          .from(hrReportSnapshots)
          .where(
            and(aliveSnapshot(orgId), eq(hrReportSnapshots.month, input.month))
          )
          .orderBy(desc(hrReportSnapshots.version))
          .limit(1)
        const [row] = await exec(tx)
          .insert(hrReportSnapshots)
          .values({
            orgId,
            month: input.month,
            version: (latest?.version ?? 0) + 1,
            status: "CAPTURED",
            entryCount: input.entries.length,
            capturedAt: input.capturedAt,
            createdBy: input.createdBy,
          })
          .returning()
        if (!row) throw new Error("Snapshot insert returned no row")
        if (input.entries.length > 0) {
          await exec(tx)
            .insert(hrReportSnapshotEntries)
            .values(
              input.entries.map((entry) => ({
                orgId,
                snapshotId: row.id,
                employeeId: entry.employeeId,
                departmentId: entry.departmentId,
                branchId: entry.branchId,
                managerId: entry.managerId,
                status: entry.status,
                createdBy: input.createdBy,
              }))
            )
        }
        return row
      })
      return { snapshot, created: true }
    } catch (error) {
      if (!isVersionConflict(error)) throw error
      const latest = await findLatestForMonth(orgId, input.month)
      if (!latest) throw error
      return { snapshot: latest, created: false }
    }
  }

  async function listSnapshots(
    orgId: string,
    pagination: { page: number; pageSize: number },
    tx?: Tx
  ): Promise<{ rows: HrReportSnapshot[]; total: number }> {
    const where = aliveSnapshot(orgId)
    const rows = await exec(tx)
      .select()
      .from(hrReportSnapshots)
      .where(where)
      .orderBy(desc(hrReportSnapshots.month), desc(hrReportSnapshots.version))
      .limit(pagination.pageSize)
      .offset((pagination.page - 1) * pagination.pageSize)
    const [counted] = await exec(tx)
      .select({ total: sql<number>`count(*)::int` })
      .from(hrReportSnapshots)
      .where(where)
    return { rows, total: counted?.total ?? 0 }
  }

  /**
   * Frozen headcount grouped by department, HR branch and status
   * (AC1: a past month end answers from its snapshot, so later
   * employee changes never rewrite it).
   */
  async function aggregateEntries(
    orgId: string,
    snapshotId: string,
    filter: SnapshotScopeFilter,
    tx?: Tx
  ): Promise<HeadcountAggregateRow[]> {
    if (filter.scope !== "all" && filter.employeeId === null) return []
    const scopeCondition =
      filter.scope === "all"
        ? undefined
        : filter.scope === "own"
          ? eq(hrReportSnapshotEntries.employeeId, filter.employeeId as string)
          : sql`(${hrReportSnapshotEntries.employeeId} = ${filter.employeeId} OR ${hrReportSnapshotEntries.managerId} = ${filter.employeeId})`
    const rows = await exec(tx)
      .select({
        departmentId: hrReportSnapshotEntries.departmentId,
        branchId: hrReportSnapshotEntries.branchId,
        status: hrReportSnapshotEntries.status,
        count: sql<number>`count(*)::int`,
      })
      .from(hrReportSnapshotEntries)
      .where(
        and(
          aliveEntry(orgId),
          eq(hrReportSnapshotEntries.snapshotId, snapshotId),
          scopeCondition,
          filter.departmentId
            ? eq(hrReportSnapshotEntries.departmentId, filter.departmentId)
            : undefined,
          filter.branchId
            ? eq(hrReportSnapshotEntries.branchId, filter.branchId)
            : undefined
        )
      )
      .groupBy(
        hrReportSnapshotEntries.departmentId,
        hrReportSnapshotEntries.branchId,
        hrReportSnapshotEntries.status
      )
    return rows.map((row) => ({
      departmentId: row.departmentId,
      branchId: row.branchId,
      status: row.status as HeadcountCountedStatus,
      count: row.count,
    }))
  }

  /** Entry employee ids of one snapshot (scope checks in tests). */
  async function listEntryEmployeeIds(
    orgId: string,
    snapshotId: string,
    tx?: Tx
  ): Promise<string[]> {
    const rows = await exec(tx)
      .select({ employeeId: hrReportSnapshotEntries.employeeId })
      .from(hrReportSnapshotEntries)
      .where(
        and(
          aliveEntry(orgId),
          eq(hrReportSnapshotEntries.snapshotId, snapshotId),
          inArray(hrReportSnapshotEntries.status, [
            "ACTIVE",
            "ON_LEAVE",
            "SUSPENDED",
          ])
        )
      )
    return rows.map((row) => row.employeeId)
  }

  return {
    transaction,
    capture,
    findLatestForMonth,
    listSnapshots,
    aggregateEntries,
    listEntryEmployeeIds,
  }
}

import { and, asc, count, desc, eq, gt, gte, inArray, lt, lte, ne, notInArray, or, sql } from "drizzle-orm"
import { importJobs, importRows, type DB, type ImportJob, type Tx } from "@avuny/db"
import { IMPORT_JOB_FINAL_STATUSES } from "@avuny/contracts"
import { isUniqueViolation } from "../shared/pg-errors.js"
import type { DataExchangeRepository } from "./data-exchange.types.js"

const LOCK_INDEX = "ux_import_job_org_lock_processing"
/** A row is retried at most this many times (import.md section 10). */
export const IMPORT_ROW_MAX_ATTEMPTS = 3

export function createDataExchangeRepository({ db }: { db: DB }): DataExchangeRepository {
  const ex = (tx?: Tx) => tx ?? db
  return {
    async insertJob(values, tx) {
      const [row] = await ex(tx).insert(importJobs).values(values).returning()
      return row!
    },

    async findJob(orgId, jobId, tx) {
      const [row] = await ex(tx)
        .select()
        .from(importJobs)
        .where(and(eq(importJobs.orgId, orgId), eq(importJobs.id, jobId)))
        .limit(1)
      return row ?? null
    },

    async listJobs(orgId, visibility, query, tx) {
      const visible =
        visibility.entities.length > 0
          ? or(
              eq(importJobs.createdBy, visibility.actorId),
              inArray(importJobs.entity, [...visibility.entities])
            )
          : eq(importJobs.createdBy, visibility.actorId)
      const where = and(
        eq(importJobs.orgId, orgId),
        visible,
        query.status ? eq(importJobs.status, query.status) : undefined,
        query.entity ? eq(importJobs.entity, query.entity) : undefined,
        query.createdFrom ? gte(importJobs.createdAt, new Date(query.createdFrom)) : undefined,
        query.createdTo ? lte(importJobs.createdAt, new Date(query.createdTo)) : undefined
      )
      const [rows, [totalRow]] = await Promise.all([
        ex(tx)
          .select()
          .from(importJobs)
          .where(where)
          .orderBy(desc(importJobs.createdAt), desc(importJobs.id))
          .limit(query.pageSize)
          .offset((query.page - 1) * query.pageSize),
        ex(tx).select({ n: count() }).from(importJobs).where(where),
      ])
      return { rows, total: Number(totalRow?.n ?? 0) }
    },

    async countJobsByStatus(orgId, tx) {
      const rows = await ex(tx)
        .select({ status: importJobs.status, n: count() })
        .from(importJobs)
        .where(eq(importJobs.orgId, orgId))
        .groupBy(importJobs.status)
      return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]))
    },

    async countStalledJobs(orgId, cutoff, tx) {
      const [row] = await ex(tx)
        .select({ n: count() })
        .from(importJobs)
        .where(
          and(
            eq(importJobs.orgId, orgId),
            eq(importJobs.status, "PROCESSING"),
            sql`coalesce(${importJobs.lastAdvanceAt}, ${importJobs.startedAt}, ${importJobs.updatedAt}) < ${cutoff}`
          )
        )
      return Number(row?.n ?? 0)
    },

    async countOpenJobs(orgId, tx) {
      const [row] = await ex(tx)
        .select({ n: count() })
        .from(importJobs)
        .where(
          and(
            eq(importJobs.orgId, orgId),
            notInArray(importJobs.status, [...IMPORT_JOB_FINAL_STATUSES])
          )
        )
      return Number(row?.n ?? 0)
    },

    async transition(orgId, jobId, from, to, patch, tx) {
      let updated: ImportJob | undefined
      try {
        ;[updated] = await ex(tx)
          .update(importJobs)
          .set({ ...patch, status: to, updatedAt: new Date() })
          .where(
            and(
              eq(importJobs.orgId, orgId),
              eq(importJobs.id, jobId),
              inArray(importJobs.status, [...from])
            )
          )
          .returning()
      } catch (err) {
        if (isUniqueViolation(err, LOCK_INDEX)) return { ok: false, reason: "locked" }
        throw err
      }
      if (updated) return { ok: true, job: updated }
      const exists = await this.findJob(orgId, jobId, tx)
      return { ok: false, reason: exists ? "invalid_state" : "not_found" }
    },

    async insertRows(rows, tx) {
      if (rows.length === 0) return 0
      const inserted = await ex(tx)
        .insert(importRows)
        .values(rows)
        .onConflictDoNothing({ target: [importRows.jobId, importRows.rowNo] })
        .returning({ id: importRows.id })
      return inserted.length
    },

    async countRows(orgId, jobId, tx) {
      const [row] = await ex(tx)
        .select({ n: count() })
        .from(importRows)
        .where(and(eq(importRows.orgId, orgId), eq(importRows.jobId, jobId)))
      return Number(row?.n ?? 0)
    },

    async listStagedRows(orgId, jobId, limit, tx) {
      return ex(tx)
        .select()
        .from(importRows)
        .where(and(eq(importRows.orgId, orgId), eq(importRows.jobId, jobId)))
        .orderBy(asc(importRows.rowNo))
        .limit(limit)
    },

    async findJobByIdempotencyKey(orgId, key, tx) {
      const [row] = await ex(tx)
        .select()
        .from(importJobs)
        .where(and(eq(importJobs.orgId, orgId), eq(importJobs.idempotencyKey, key)))
        .limit(1)
      return row ?? null
    },

    async patchJob(orgId, jobId, patch, tx) {
      const [row] = await ex(tx)
        .update(importJobs)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(importJobs.orgId, orgId), eq(importJobs.id, jobId)))
        .returning()
      return row ?? null
    },

    async claimRows(orgId, jobId, limit, leaseSeconds, tx) {
      const executor = ex(tx)
      // One statement. The CTE is MATERIALIZED so the LIMIT and the row locks are evaluated once;
      // a plain IN (subquery) lets the planner re-run it per row and claim more than `limit`.
      const claimed = await executor.execute(sql`
        with candidates as materialized (
          select id from import_rows
          where org_id = ${orgId}
            and job_id = ${jobId}
            and attempt < ${IMPORT_ROW_MAX_ATTEMPTS}
            and (status in ('PENDING', 'RETRY') or (status = 'CLAIMED' and locked_until < now()))
          order by row_no
          limit ${limit}
          for update skip locked
        )
        update import_rows r
        set status = 'CLAIMED',
            locked_until = now() + make_interval(secs => ${leaseSeconds}),
            attempt = r.attempt + 1
        from candidates c
        where r.id = c.id
        returning r.id
      `)
      const list = (Array.isArray(claimed) ? claimed : (claimed as { rows: unknown[] }).rows) as { id: string }[]
      const ids = list.map((r) => r.id)
      if (ids.length === 0) return []
      return executor
        .select()
        .from(importRows)
        .where(and(eq(importRows.orgId, orgId), inArray(importRows.id, ids)))
        .orderBy(asc(importRows.rowNo))
    },

    async remainingRows(orgId, jobId, tx) {
      const [row] = await ex(tx)
        .select({ n: count() })
        .from(importRows)
        .where(
          and(
            eq(importRows.orgId, orgId),
            eq(importRows.jobId, jobId),
            inArray(importRows.status, ["PENDING", "RETRY", "CLAIMED"])
          )
        )
      return Number(row?.n ?? 0)
    },

    async listRowsAfter(orgId, jobId, afterRowNo, limit, tx) {
      return ex(tx)
        .select()
        .from(importRows)
        .where(and(eq(importRows.orgId, orgId), eq(importRows.jobId, jobId), gt(importRows.rowNo, afterRowNo)))
        .orderBy(asc(importRows.rowNo))
        .limit(limit)
    },

    async listAcceptedKeysBefore(orgId, jobId, rowNo, tx) {
      const rows = await ex(tx)
        .select({ match: importRows.match })
        .from(importRows)
        .where(
          and(
            eq(importRows.orgId, orgId),
            eq(importRows.jobId, jobId),
            lt(importRows.rowNo, rowNo),
            sql`${importRows.action} is not null`,
            ne(importRows.action, "REJECT")
          )
        )
      return rows.map((r) => String((r.match as { key?: string } | null)?.key ?? ""))
    },

    async saveValidation(orgId, jobId, results, tx) {
      for (const r of results) {
        await ex(tx)
          .update(importRows)
          .set({
            input: r.input,
            action: r.action,
            match: { key: r.key },
            issues: r.issues,
            status: r.action === "REJECT" || r.action === "SKIP" ? "SKIPPED" : "PENDING",
          })
          .where(and(eq(importRows.orgId, orgId), eq(importRows.jobId, jobId), eq(importRows.id, r.id)))
      }
    },

    async countByAction(orgId, jobId, tx) {
      const rows = await ex(tx)
        .select({ action: importRows.action, n: count() })
        .from(importRows)
        .where(and(eq(importRows.orgId, orgId), eq(importRows.jobId, jobId)))
        .groupBy(importRows.action)
      return Object.fromEntries(rows.map((r) => [r.action ?? "NONE", Number(r.n)]))
    },

    async saveExecution(orgId, jobId, results, tx) {
      let created = 0
      let updated = 0
      let unchanged = 0
      let failed = 0
      for (const r of results) {
        await ex(tx)
          .update(importRows)
          .set({
            status: r.ok ? "DONE" : "FAILED",
            action: r.action,
            issues: r.issues,
            resultEntity: r.resultEntity,
            resultId: r.resultId ?? null,
            resultNumber: r.resultNumber ?? null,
            traceId: r.traceId ?? null,
            executedAt: new Date(),
            lockedUntil: null,
          })
          .where(and(eq(importRows.orgId, orgId), eq(importRows.jobId, jobId), eq(importRows.id, r.id)))
        if (!r.ok) failed++
        else if (r.action === "CREATE") created++
        else if (r.action === "UNCHANGED") unchanged++
        else updated++
      }
      await ex(tx)
        .update(importJobs)
        .set({
          createdCount: sql`${importJobs.createdCount} + ${created}`,
          updatedCount: sql`${importJobs.updatedCount} + ${updated}`,
          unchangedCount: sql`${importJobs.unchangedCount} + ${unchanged}`,
          failedCount: sql`${importJobs.failedCount} + ${failed}`,
          lastAdvanceAt: new Date(),
          updatedAt: new Date(),
        })
        .where(and(eq(importJobs.orgId, orgId), eq(importJobs.id, jobId)))
    },

    async previewData(orgId, jobId, sampleLimit, tx) {
      const rows = await ex(tx)
        .select({ issues: importRows.issues })
        .from(importRows)
        .where(and(eq(importRows.orgId, orgId), eq(importRows.jobId, jobId)))
      const issueCounts: Record<string, number> = {}
      for (const r of rows) for (const i of r.issues) issueCounts[i.code] = (issueCounts[i.code] ?? 0) + 1
      const samples = await ex(tx)
        .select()
        .from(importRows)
        .where(and(eq(importRows.orgId, orgId), eq(importRows.jobId, jobId), sql`${importRows.action} is not null`))
        .orderBy(asc(importRows.rowNo))
        .limit(sampleLimit)
      return { issueCounts, samples }
    },

    async listRejectedRows(orgId, jobId, limit, tx) {
      return ex(tx)
        .select()
        .from(importRows)
        .where(
          and(
            eq(importRows.orgId, orgId),
            eq(importRows.jobId, jobId),
            or(eq(importRows.action, "REJECT"), eq(importRows.status, "FAILED"))
          )
        )
        .orderBy(asc(importRows.rowNo))
        .limit(limit)
    },

    async expireAbandonedJobs(cutoff, tx) {
      const rows = await ex(tx)
        .update(importJobs)
        .set({ status: "EXPIRED", finishedAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            notInArray(importJobs.status, [...IMPORT_JOB_FINAL_STATUSES, "PROCESSING"]),
            lt(importJobs.updatedAt, cutoff)
          )
        )
        .returning({ id: importJobs.id })
      return rows.length
    },

    async deleteStagedRowsOfOldJobs(cutoff, tx) {
      const old = ex(tx)
        .select({ id: importJobs.id })
        .from(importJobs)
        .where(and(inArray(importJobs.status, [...IMPORT_JOB_FINAL_STATUSES]), lt(importJobs.finishedAt, cutoff)))
      const rows = await ex(tx).delete(importRows).where(inArray(importRows.jobId, old)).returning({ id: importRows.id })
      return rows.length
    },
  }
}

import { and, asc, count, desc, eq, inArray, lt, notInArray, or, sql } from "drizzle-orm"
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
        query.entity ? eq(importJobs.entity, query.entity) : undefined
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
      const inserted = await ex(tx).insert(importRows).values(rows).returning({ id: importRows.id })
      return inserted.length
    },

    async claimRows(orgId, jobId, limit, leaseSeconds, tx) {
      const executor = ex(tx)
      const candidates = executor
        .select({ id: importRows.id })
        .from(importRows)
        .where(
          and(
            eq(importRows.orgId, orgId),
            eq(importRows.jobId, jobId),
            lt(importRows.attempt, IMPORT_ROW_MAX_ATTEMPTS),
            or(
              inArray(importRows.status, ["PENDING", "RETRY"]),
              and(eq(importRows.status, "CLAIMED"), lt(importRows.lockedUntil, sql`now()`))
            )
          )
        )
        .orderBy(asc(importRows.rowNo))
        .limit(limit)
        .for("update", { skipLocked: true })
      return executor
        .update(importRows)
        .set({
          status: "CLAIMED",
          lockedUntil: sql`now() + make_interval(secs => ${leaseSeconds})`,
          attempt: sql`${importRows.attempt} + 1`,
        })
        .where(and(eq(importRows.orgId, orgId), inArray(importRows.id, candidates)))
        .returning()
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
  }
}

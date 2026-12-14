import { and, asc, count, desc, eq, gte, inArray, lte, notInArray, or, sql } from "drizzle-orm"
import { exportFiles, exportJobs, type DB, type ExportJob, type NewExportJob, type Tx } from "@avuny/db"
import type { ExportJobStatus } from "@avuny/contracts"
import type { ExportFileStore } from "./export-file-store.js"

export interface ExportRepository {
  insertJob(values: NewExportJob, tx?: Tx): Promise<ExportJob>
  findJob(orgId: string, jobId: string, tx?: Tx): Promise<ExportJob | null>
  listJobs(
    orgId: string,
    visibility: { actorId: string; entities: readonly string[] },
    page: { page: number; pageSize: number; status?: string; entity?: string; createdFrom?: string; createdTo?: string },
    tx?: Tx
  ): Promise<{ rows: ExportJob[]; total: number }>
  /** Jobs that are not finished (QUEUED or GENERATING). */
  countActiveJobs(orgId: string, tx?: Tx): Promise<number>
  /** Diagnostics: number of the org's export jobs per status. */
  countJobsByStatus(orgId: string, tx?: Tx): Promise<Record<string, number>>
  /** Changes the status only when the job is in one of `from`. Returns the job, or null. */
  transition(
    orgId: string,
    jobId: string,
    from: readonly ExportJobStatus[],
    to: ExportJobStatus,
    patch?: Partial<NewExportJob>,
    tx?: Tx
  ): Promise<ExportJob | null>
  patchJob(orgId: string, jobId: string, patch: Partial<NewExportJob>, tx?: Tx): Promise<ExportJob | null>
  /** Stores one chunk. A chunk number that already exists is kept, so a retried call is safe. */
  appendChunk(orgId: string, jobId: string, chunkNo: number, bytes: Buffer, tx?: Tx): Promise<void>
  readChunk(orgId: string, jobId: string, chunkNo: number, tx?: Tx): Promise<Buffer | null>
  /** Deletes the file chunks of the jobs that finished before `cutoff` or expired. Returns the count. */
  deleteChunksOfExpiredJobs(now: Date, tx?: Tx): Promise<number>
  /**
   * True when chunks live in an object store (S3). Reading every chunk again at the end to hash the file would cost
   * one request per chunk, so the service then skips the hash (sha256 stays empty) and sums the size as it goes.
   */
  readonly external?: boolean
  /** Most chunks one file may have in an object store: a download reads them in one request (free plan: 50 subrequests). */
  readonly maxChunks?: number
}

export interface ExportRepositoryOptions {
  /** Object store for the file chunks. Absent: the `export_files` table (the default). */
  store?: ExportFileStore
  maxChunks?: number
}

/** Chunks deleted from an object store per cleanup run (one subrequest each, free plan allows 50). */
export const STORE_DELETES_PER_RUN = 35
export const STORE_MAX_CHUNKS_DEFAULT = 40

export function createExportRepository({ db, store, maxChunks }: { db: DB } & ExportRepositoryOptions): ExportRepository {
  const ex = (tx?: Tx) => tx ?? db
  return {
    external: !!store,
    maxChunks: store ? (maxChunks ?? STORE_MAX_CHUNKS_DEFAULT) : undefined,
    async insertJob(values, tx) {
      const [row] = await ex(tx).insert(exportJobs).values(values).returning()
      return row!
    },
    async findJob(orgId, jobId, tx) {
      const [row] = await ex(tx)
        .select()
        .from(exportJobs)
        .where(and(eq(exportJobs.orgId, orgId), eq(exportJobs.id, jobId)))
        .limit(1)
      return row ?? null
    },
    async listJobs(orgId, v, p, tx) {
      const visible =
        v.entities.length > 0
          ? or(eq(exportJobs.createdBy, v.actorId), inArray(exportJobs.entity, [...v.entities]))
          : eq(exportJobs.createdBy, v.actorId)
      const where = and(
        eq(exportJobs.orgId, orgId),
        visible,
        p.status ? eq(exportJobs.status, p.status as ExportJobStatus) : undefined,
        p.entity ? eq(exportJobs.entity, p.entity) : undefined,
        p.createdFrom ? gte(exportJobs.createdAt, new Date(p.createdFrom)) : undefined,
        p.createdTo ? lte(exportJobs.createdAt, new Date(p.createdTo)) : undefined
      )
      const [rows, [totalRow]] = await Promise.all([
        ex(tx)
          .select()
          .from(exportJobs)
          .where(where)
          .orderBy(desc(exportJobs.createdAt), desc(exportJobs.id))
          .limit(p.pageSize)
          .offset((p.page - 1) * p.pageSize),
        ex(tx).select({ n: count() }).from(exportJobs).where(where),
      ])
      return { rows, total: Number(totalRow?.n ?? 0) }
    },
    async countJobsByStatus(orgId, tx) {
      const rows = await ex(tx)
        .select({ status: exportJobs.status, n: count() })
        .from(exportJobs)
        .where(eq(exportJobs.orgId, orgId))
        .groupBy(exportJobs.status)
      return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]))
    },

    async countActiveJobs(orgId, tx) {
      const [row] = await ex(tx)
        .select({ n: count() })
        .from(exportJobs)
        .where(and(eq(exportJobs.orgId, orgId), inArray(exportJobs.status, ["QUEUED", "GENERATING"])))
      return Number(row?.n ?? 0)
    },
    async transition(orgId, jobId, from, to, patch, tx) {
      const [row] = await ex(tx)
        .update(exportJobs)
        .set({ ...patch, status: to, updatedAt: new Date() })
        .where(and(eq(exportJobs.orgId, orgId), eq(exportJobs.id, jobId), inArray(exportJobs.status, [...from])))
        .returning()
      return row ?? null
    },
    async patchJob(orgId, jobId, patch, tx) {
      const [row] = await ex(tx)
        .update(exportJobs)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(exportJobs.orgId, orgId), eq(exportJobs.id, jobId)))
        .returning()
      return row ?? null
    },
    async appendChunk(orgId, jobId, chunkNo, bytes, tx) {
      if (store) return store.putChunk(orgId, jobId, chunkNo, bytes)
      await ex(tx)
        .insert(exportFiles)
        .values({ orgId, ownerKind: "EXPORT", ownerId: jobId, kind: "data", chunkNo, bytes, byteLength: bytes.length })
        .onConflictDoNothing()
    },
    async readChunk(orgId, jobId, chunkNo, tx) {
      if (store) {
        const got = await store.getChunk(orgId, jobId, chunkNo)
        return got ? Buffer.from(got) : null
      }
      const [row] = await ex(tx)
        .select({ bytes: exportFiles.bytes })
        .from(exportFiles)
        .where(
          and(
            eq(exportFiles.orgId, orgId),
            eq(exportFiles.ownerId, jobId),
            eq(exportFiles.kind, "data"),
            eq(exportFiles.chunkNo, chunkNo)
          )
        )
        .orderBy(asc(exportFiles.chunkNo))
        .limit(1)
      return row?.bytes ?? null
    },
    async deleteChunksOfExpiredJobs(now, tx) {
      const isExpired = or(
        eq(exportJobs.status, "EXPIRED"),
        and(notInArray(exportJobs.status, ["QUEUED", "GENERATING"]), sql`${exportJobs.expiresAt} < ${now}`)
      )
      let storeDeleted = 0
      if (store) {
        // Object store: delete from the last chunk down and record what is left in chunk_count, so the next
        // run continues where this one stopped. No listing is needed because the keys follow the chunk numbers.
        const jobs = await ex(tx)
          .select({ id: exportJobs.id, orgId: exportJobs.orgId, chunkCount: exportJobs.chunkCount })
          .from(exportJobs)
          .where(and(isExpired, sql`${exportJobs.chunkCount} > 0`))
          .orderBy(asc(exportJobs.updatedAt))
          .limit(STORE_DELETES_PER_RUN)
        for (const j of jobs) {
          let left = j.chunkCount
          while (left > 0 && storeDeleted < STORE_DELETES_PER_RUN) {
            await store.deleteChunk(j.orgId, j.id, left - 1)
            left--
            storeDeleted++
          }
          if (left !== j.chunkCount) await ex(tx).update(exportJobs).set({ chunkCount: left }).where(eq(exportJobs.id, j.id))
          if (storeDeleted >= STORE_DELETES_PER_RUN) break
        }
      }
      // Rows in export_files (from before a switch to the object store, or the default store) go the same way.
      const expired = ex(tx)
        .select({ id: exportJobs.id })
        .from(exportJobs)
        .where(
          or(
            eq(exportJobs.status, "EXPIRED"),
            and(notInArray(exportJobs.status, ["QUEUED", "GENERATING"]), sql`${exportJobs.expiresAt} < ${now}`)
          )
        )
      const rows = await ex(tx)
        .delete(exportFiles)
        .where(and(eq(exportFiles.ownerKind, "EXPORT"), inArray(exportFiles.ownerId, expired)))
        .returning({ id: exportFiles.id })
      return rows.length + storeDeleted
    },
  }
}

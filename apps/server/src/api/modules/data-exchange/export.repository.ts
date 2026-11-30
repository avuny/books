import { and, asc, count, desc, eq, inArray, notInArray, or, sql } from "drizzle-orm"
import { exportFiles, exportJobs, type DB, type ExportJob, type NewExportJob, type Tx } from "@avuny/db"
import type { ExportJobStatus } from "@avuny/contracts"

export interface ExportRepository {
  insertJob(values: NewExportJob, tx?: Tx): Promise<ExportJob>
  findJob(orgId: string, jobId: string, tx?: Tx): Promise<ExportJob | null>
  listJobs(
    orgId: string,
    visibility: { actorId: string; entities: readonly string[] },
    page: { page: number; pageSize: number },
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
}

export function createExportRepository({ db }: { db: DB }): ExportRepository {
  const ex = (tx?: Tx) => tx ?? db
  return {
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
      const where = and(eq(exportJobs.orgId, orgId), visible)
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
      await ex(tx)
        .insert(exportFiles)
        .values({ orgId, ownerKind: "EXPORT", ownerId: jobId, kind: "data", chunkNo, bytes, byteLength: bytes.length })
        .onConflictDoNothing()
    },
    async readChunk(orgId, jobId, chunkNo, tx) {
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
      return rows.length
    },
  }
}

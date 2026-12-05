import { createHash } from "node:crypto"
import {
  DataExchangeErrorCode as Err,
  dataExchangeTranslationsEn,
  type AdvanceExportResponse,
  type ExportJobDto,
  type ExportSyncBody,
  type ListExportJobsQuery,
  type TargetField,
} from "@avuny/contracts"
import type { ExportJob } from "@avuny/db"
import { fail, ok } from "@avuny/utils"
import { exportKey } from "./data-exchange.permissions.js"
import { csvHeader, csvLine, exportFileName, jsonRecord, lineEnd, type CsvOptions, type ExportColumn } from "./export-format.js"
import type { ExportReader } from "./export-read.js"
import type { ExportRepository } from "./export.repository.js"
import type { DataExchangeServiceDeps } from "./data-exchange.types.js"
import { moduleNotEnabledFailure } from "./suite-gate.js"

export const DELIMITERS = { comma: ",", semicolon: ";", tab: "\t" } as const

/** Job limits (export.md section 6). */
export const EXPORT_JOB_LIMITS = {
  maxRows: 100_000,
  maxBytes: 50 * 1024 * 1024,
  activePerOrg: 2,
  rowsPerAdvance: 2_000,
  page: 500,
  chunkBytes: 250_000,
  expiryHours: 24,
} as const

const failWith = (code: Err) => fail({ error: code, msg: dataExchangeTranslationsEn.errors[code] })

/** Columns for the chosen fields in order (all fields when none are chosen), or null when a field is not allowed. */
export function resolveColumns(allTargets: readonly TargetField[], fields: readonly string[]): ExportColumn[] | null {
  const targets = allTargets.filter((t) => t.exportable !== false)
  const byKey = new Map(targets.map((t) => [t.key, t]))
  const keys = fields.length > 0 ? fields : targets.map((t) => t.key)
  if (new Set(keys).size !== keys.length || keys.some((k) => !byKey.has(k))) return null
  return keys.map((k) => {
    const t = byKey.get(k)!
    const type = t.type === "integer" || t.type === "decimal" || t.type === "boolean" || t.type === "date" || t.type === "enum" ? t.type : "text"
    return { key: k, header: k, type }
  })
}

export const toCsvOptions = (c: ExportSyncBody["csv"]): CsvOptions => ({
  delimiter: DELIMITERS[c.delimiter],
  bom: c.bom,
  lineEnding: c.lineEnding,
  quoteAll: c.quoteAll,
})

const iso = (d: Date | null) => (d ? d.toISOString() : null)

export function toExportJobDto(j: ExportJob): ExportJobDto {
  return {
    id: j.id,
    entity: j.entity,
    format: j.format,
    status: j.status,
    rowCount: j.rowCount,
    fileName: j.fileName,
    fileSize: j.fileSize,
    sha256: j.sha256,
    errorCode: j.errorCode,
    createdBy: j.createdBy,
    createdAt: j.createdAt.toISOString(),
    startedAt: iso(j.startedAt),
    finishedAt: iso(j.finishedAt),
    expiresAt: iso(j.expiresAt),
  }
}

/** Job files: CSV as is, JSON as NDJSON (one object per line). */
const fileInfo = (format: string) =>
  format === "json"
    ? { ext: "ndjson", contentType: "application/x-ndjson; charset=utf-8" }
    : { ext: "csv", contentType: "text/csv; charset=utf-8" }

type Deps = Pick<DataExchangeServiceDeps, "permissions" | "entities" | "targets" | "exportRows" | "now"> & {
  exportRepository?: ExportRepository
  heldExportEntities: (actorId: string, orgId: string) => Promise<string[]>
  /** Is the suite that owns the entity effective for the organization? Absent means yes. */
  suiteOn?: (orgId: string, entity: string) => Promise<boolean>
}

export function createExportJobMethods(deps: Deps) {
  const now = deps.now ?? (() => new Date())
  const can = (actorId: string, entity: string, orgId: string) =>
    deps.permissions.check({ userId: actorId }, exportKey(entity), { resourceId: orgId, orgId })

  /** The creator, or a holder of export:<entity>, sees a job. Anyone else gets "not found". */
  const loadVisible = async (actorId: string, orgId: string, jobId: string) => {
    const repo = deps.exportRepository!
    const job = await repo.findJob(orgId, jobId)
    if (!job) return null
    if (job.createdBy !== actorId && !(await can(actorId, job.entity, orgId))) return null
    return job
  }

  return {
    async createExport(actorId: string, orgId: string, body: ExportSyncBody) {
      const repo = deps.exportRepository
      const targets = deps.targets?.(body.entity) ?? []
      if (!repo || !deps.exportRows || !deps.entities.some((e) => e.key === body.entity) || targets.length === 0) {
        return failWith(Err.EXPORT_ENTITY_UNSUPPORTED)
      }
      if (!(await can(actorId, body.entity, orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      if (deps.suiteOn && !(await deps.suiteOn(orgId, body.entity))) return moduleNotEnabledFailure()
      // XLSX is built in memory, so it stays on the synchronous path (up to 2,000 rows) until phase 10.
      if (body.format === "xlsx") return failWith(Err.EXPORT_TOO_LARGE)
      const columns = resolveColumns(targets, body.fields)
      if (!columns) return failWith(Err.EXPORT_FIELD_FORBIDDEN)
      if ((await repo.countActiveJobs(orgId)) >= EXPORT_JOB_LIMITS.activePerOrg) return failWith(Err.EXPORT_TOO_MANY_JOBS)
      const job = await repo.insertJob({
        orgId,
        createdBy: actorId,
        entity: body.entity,
        format: body.format,
        scope: { all: true },
        fields: columns.map((c) => c.key),
        options: { csv: body.csv, includeInactive: body.includeInactive },
      })
      return ok({ data: toExportJobDto(job) })
    },

    /** One step: reads up to 2,000 rows after the cursor, appends the bytes, and finishes the file on the last page. */
    async advanceExport(actorId: string, orgId: string, jobId: string) {
      const repo = deps.exportRepository
      if (!repo || !deps.exportRows) return failWith(Err.EXPORT_ENTITY_UNSUPPORTED)
      const seen = await loadVisible(actorId, orgId, jobId)
      if (!seen || seen.createdBy !== actorId) return failWith(Err.DATA_EXCHANGE_JOB_NOT_FOUND)
      if (!(await can(actorId, seen.entity, orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      const job = await repo.transition(orgId, jobId, ["QUEUED", "GENERATING"], "GENERATING", {
        startedAt: seen.startedAt ?? now(),
      })
      if (!job) return failWith(Err.EXPORT_INVALID_STATE)

      const targets = deps.targets?.(job.entity) ?? []
      const columns = resolveColumns(targets, job.fields as string[])
      if (!columns) {
        const failed = await repo.transition(orgId, jobId, ["GENERATING"], "FAILED", { errorCode: Err.EXPORT_FIELD_FORBIDDEN, finishedAt: now() })
        return ok({ data: { job: toExportJobDto(failed ?? job), done: true } as AdvanceExportResponse })
      }
      const opts = job.options as { csv: ExportSyncBody["csv"]; includeInactive: boolean }
      const csv = toCsvOptions(opts.csv)
      const eol = lineEnd(csv)
      const isJson = job.format === "json"

      const rows: Record<string, unknown>[] = []
      let lastKey = job.lastKey ?? undefined
      let more = true
      while (rows.length < EXPORT_JOB_LIMITS.rowsPerAdvance) {
        const limit = Math.min(EXPORT_JOB_LIMITS.page, EXPORT_JOB_LIMITS.rowsPerAdvance - rows.length)
        const page = await deps.exportRows(job.entity, orgId, { afterId: lastKey, limit, includeInactive: opts.includeInactive })
        rows.push(...page)
        if (page.length > 0) lastKey = String(page[page.length - 1]!.id)
        if (page.length < limit) {
          more = false
          break
        }
      }

      const total = job.rowCount + rows.length
      if (total > EXPORT_JOB_LIMITS.maxRows) {
        const failed = await repo.transition(orgId, jobId, ["GENERATING"], "FAILED", { errorCode: Err.EXPORT_TOO_LARGE, finishedAt: now() })
        return ok({ data: { job: toExportJobDto(failed ?? job), done: true } as AdvanceExportResponse })
      }

      let text = ""
      if (isJson) text = rows.map((r) => JSON.stringify(jsonRecord(columns, r)) + "\n").join("")
      else {
        if (job.chunkCount === 0 && job.rowCount === 0) text += (csv.bom ? "\uFEFF" : "") + csvHeader(columns, csv) + eol
        text += rows.map((r) => csvLine(columns, r, csv) + eol).join("")
      }
      const bytes = Buffer.from(text, "utf8")
      let chunkNo = job.chunkCount
      for (let at = 0; at < bytes.length; at += EXPORT_JOB_LIMITS.chunkBytes) {
        await repo.appendChunk(orgId, jobId, chunkNo++, bytes.subarray(at, at + EXPORT_JOB_LIMITS.chunkBytes))
      }
      // Object store: a file may have at most `maxChunks` chunks (a download reads them all in one request).
      if (repo.maxChunks !== undefined && chunkNo > repo.maxChunks) {
        const failed = await repo.transition(orgId, jobId, ["GENERATING"], "FAILED", { errorCode: Err.EXPORT_TOO_LARGE, finishedAt: now() })
        return ok({ data: { job: toExportJobDto(failed ?? job), done: true } as AdvanceExportResponse })
      }
      // Object store: the size is summed here, because reading every chunk back at the end would cost a request each.
      const progress = {
        lastKey: lastKey ?? null,
        rowCount: total,
        chunkCount: chunkNo,
        ...(repo.external ? { fileSize: (job.fileSize ?? 0) + bytes.length } : {}),
      }
      if (more) {
        const saved = await repo.patchJob(orgId, jobId, progress)
        return ok({ data: { job: toExportJobDto(saved ?? job), done: false } as AdvanceExportResponse })
      }

      const hash = createHash("sha256")
      let size = 0
      if (repo.external) {
        size = progress.fileSize ?? bytes.length
      } else {
        for (let n = 0; n < chunkNo; n++) {
          const chunk = await repo.readChunk(orgId, jobId, n)
          if (!chunk) break
          hash.update(chunk)
          size += chunk.length
        }
      }
      const at = now()
      if (size > EXPORT_JOB_LIMITS.maxBytes) {
        const failed = await repo.transition(orgId, jobId, ["GENERATING"], "FAILED", { ...progress, errorCode: Err.EXPORT_TOO_LARGE, finishedAt: at })
        return ok({ data: { job: toExportJobDto(failed ?? job), done: true } as AdvanceExportResponse })
      }
      const ready = await repo.transition(orgId, jobId, ["GENERATING"], "READY", {
        ...progress,
        fileName: exportFileName(job.entity, fileInfo(job.format).ext, at),
        fileSize: size,
        sha256: repo.external ? null : hash.digest("hex"),
        finishedAt: at,
        expiresAt: new Date(at.getTime() + EXPORT_JOB_LIMITS.expiryHours * 3600 * 1000),
      })
      return ok({ data: { job: toExportJobDto(ready ?? job), done: true } as AdvanceExportResponse })
    },

    async getExport(actorId: string, orgId: string, jobId: string) {
      if (!deps.exportRepository) return failWith(Err.EXPORT_ENTITY_UNSUPPORTED)
      const job = await loadVisible(actorId, orgId, jobId)
      return job ? ok({ data: toExportJobDto(job) }) : failWith(Err.DATA_EXCHANGE_JOB_NOT_FOUND)
    },

    async listExports(actorId: string, orgId: string, query: ListExportJobsQuery) {
      const repo = deps.exportRepository
      if (!repo) return failWith(Err.EXPORT_ENTITY_UNSUPPORTED)
      const entities = await deps.heldExportEntities(actorId, orgId)
      const { rows, total } = await repo.listJobs(orgId, { actorId, entities }, query)
      return ok({ data: { items: rows.map(toExportJobDto), page: query.page, pageSize: query.pageSize, total } })
    },

    async cancelExport(actorId: string, orgId: string, jobId: string) {
      const repo = deps.exportRepository
      if (!repo) return failWith(Err.EXPORT_ENTITY_UNSUPPORTED)
      const seen = await loadVisible(actorId, orgId, jobId)
      if (!seen || seen.createdBy !== actorId) return failWith(Err.DATA_EXCHANGE_JOB_NOT_FOUND)
      const job = await repo.transition(orgId, jobId, ["QUEUED", "GENERATING"], "CANCELLED", { finishedAt: now() })
      return job ? ok({ data: toExportJobDto(job) }) : failWith(Err.EXPORT_INVALID_STATE)
    },

    /**
     * Download (AC24): the job must belong to the organization and to the caller (or an export key
     * holder), be READY, and not be expired. The route streams the chunks in order.
     */
    async prepareDownload(actorId: string, orgId: string, jobId: string) {
      const repo = deps.exportRepository
      if (!repo) return failWith(Err.EXPORT_ENTITY_UNSUPPORTED)
      const job = await loadVisible(actorId, orgId, jobId)
      if (!job) return failWith(Err.DATA_EXCHANGE_JOB_NOT_FOUND)
      if (!(await can(actorId, job.entity, orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      const expired = job.status === "EXPIRED" || (job.status === "READY" && job.expiresAt !== null && job.expiresAt.getTime() <= now().getTime())
      if (expired) {
        if (job.status === "READY") await repo.transition(orgId, jobId, ["READY"], "EXPIRED")
        return failWith(Err.EXPORT_EXPIRED)
      }
      if (job.status !== "READY") return failWith(Err.EXPORT_NOT_READY)
      return ok({
        data: {
          fileName: job.fileName ?? exportFileName(job.entity, fileInfo(job.format).ext, now()),
          contentType: fileInfo(job.format).contentType,
          fileSize: job.fileSize ?? 0,
          chunkCount: job.chunkCount,
          readChunk: (n: number) => repo.readChunk(orgId, jobId, n),
        },
      })
    },

    /** Retention: marks READY jobs past their expiry as EXPIRED and deletes the chunks of expired jobs. */
    async runExportRetention(at: Date = now()) {
      const repo = deps.exportRepository
      if (!repo) return { chunksDeleted: 0 }
      return { chunksDeleted: await repo.deleteChunksOfExpiredJobs(at) }
    },
  }
}

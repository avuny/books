import {
  DataExchangeErrorCode as Err,
  dataExchangeTranslationsEn,
  type DataExchangeEntityDto,
  type ImportJobDto,
  type ListImportJobsQuery,
} from "@avuny/contracts"
import { fail, ok } from "@avuny/utils"
import { toImportJobDto } from "./data-exchange.mapper.js"
import { DATA_EXCHANGE_MODULES, exportKey, importKey } from "./data-exchange.permissions.js"
import type { DataExchangeServiceDeps } from "./data-exchange.types.js"

const failWith = (code: Err) => fail({ error: code, msg: dataExchangeTranslationsEn.errors[code] })

export function createDataExchangeService(deps: DataExchangeServiceDeps) {
  const repo = deps.repository
  const now = deps.now ?? (() => new Date())

  const can = (actorId: string, key: ReturnType<typeof importKey>, orgId: string) =>
    deps.permissions.check({ userId: actorId }, key, { resourceId: orgId, orgId })

  /** Entities (registry modules) for which the actor holds the import or the export key. */
  const heldKeys = async (actorId: string, orgId: string) => {
    const rows = await Promise.all(
      DATA_EXCHANGE_MODULES.map(async (key) => ({
        key: key as string,
        canImport: await can(actorId, importKey(key), orgId),
        canExport: await can(actorId, exportKey(key), orgId),
      }))
    )
    return rows.filter((r) => r.canImport || r.canExport)
  }

  return {
    /** Descriptors the actor may use. Needs at least one import or export key (security.md section 1). */
    async listEntities(actorId: string, orgId: string) {
      const held = await heldKeys(actorId, orgId)
      if (held.length === 0) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      const byKey = new Map(held.map((h) => [h.key, h]))
      const items: DataExchangeEntityDto[] = deps.entities.flatMap((e) => {
        const h = byKey.get(e.key)
        return h ? [{ key: e.key, label: e.label, canImport: h.canImport, canExport: h.canExport }] : []
      })
      return ok({ data: { items } })
    },

    /** The creator, or a holder of import:<entity>, sees a job. Anyone else gets "not found". */
    async getJob(actorId: string, orgId: string, jobId: string) {
      const held = await heldKeys(actorId, orgId)
      if (held.length === 0) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      const job = await repo.findJob(orgId, jobId)
      if (!job) return failWith(Err.DATA_EXCHANGE_JOB_NOT_FOUND)
      const holdsEntity = held.some((h) => h.canImport && h.key === job.entity)
      if (job.createdBy !== actorId && !holdsEntity) return failWith(Err.DATA_EXCHANGE_JOB_NOT_FOUND)
      return ok({ data: toImportJobDto(job, now()) })
    },

    async listJobs(actorId: string, orgId: string, query: ListImportJobsQuery) {
      const held = await heldKeys(actorId, orgId)
      if (held.length === 0) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      const entities = held.filter((h) => h.canImport).map((h) => h.key)
      const { rows, total } = await repo.listJobs(orgId, { actorId, entities }, query)
      const t = now()
      const items: ImportJobDto[] = rows.map((r) => toImportJobDto(r, t))
      return ok({ data: { items, page: query.page, pageSize: query.pageSize, total } })
    },
  }
}

export type DataExchangeService = ReturnType<typeof createDataExchangeService>

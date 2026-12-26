import { reconciliationJobWarnings } from "./reconciliation-warning.js"
import {
  DataExchangeErrorCode as Err,
  dataExchangeTranslationsEn,
  type DataExchangeEntityDto,
  type AppendImportRowsBody,
  MappingDefinitionSchema,
  type SaveImportMappingBody,
  profileHeaderNames,
  suggestMapping,
  validateMapping,
  type CreateImportJobBody,
  DATA_EXCHANGE_LIMITS,
  type ImportJobDto,
  type ListImportJobsQuery,
  type ExportSyncBody,
  type ExportSyncResponse,
  type ExportPackageBody,
  type ExportPackageResponse,
  IMPORT_STALLED_AFTER_MS,
  IMPORT_UPDATE_ENTITIES,
  canAccess,
  parsePermissionKey,
  type PermissionKey,
} from "@avuny/contracts"
import type { ImportJob } from "@avuny/db"
import { fail, ok } from "@avuny/utils"
import { getDescriptor } from "./descriptors/index.js"
import {
  buildCsv,
  buildJson,
  exportFileName,
} from "./export-format.js"
import { buildXlsx } from "./export-xlsx.js"
import { openMigrationPackage } from "./package-open.js"
import { buildMigrationPackage, PACKAGE_SCOPES, type PackageEntity } from "./migration-package.js"
import { createExportJobMethods, EXPORT_JOB_LIMITS, resolveColumns, toCsvOptions } from "./export-jobs.service.js"
import { buildRejectedCsv } from "./import-report.js"
import { createOpeningBalanceMethods } from "./opening-balances.service.js"
import { createStockReconciliationMethods } from "./stock-reconciliation.service.js"
import { createStockOnHandMethods } from "./stock-on-hand.service.js"
import { createTemplateMethods } from "./template.service.js"
import { validateRow } from "./import-validate.js"
import type { ReferenceIndex } from "./reference-resolve.js"
import { analyzeRows } from "./import-analysis.js"
import { toImportJobDto } from "./data-exchange.mapper.js"
import { ALIAS_ENTITIES, DATA_EXCHANGE_MODULES, exportKey, importKey, permissionResource } from "./data-exchange.permissions.js"
import { createSuiteCheck, moduleNotEnabledFailure } from "./suite-gate.js"
import { statusesAllowingTransitionTo } from "./import-job.state.js"
import type { DataExchangeServiceDeps, RowExecution, WriteOutcome } from "./data-exchange.types.js"

const VALIDATE_CHUNK = 200
const ADVANCE_CHUNK = 25
const LEASE_SECONDS = 60

/** Synchronous exports stop here (export.md section 6); larger ones need the job path. */
export const EXPORT_SYNC_MAX_ROWS = 2_000
const EXPORT_PAGE = 500

const failWith = (code: Err) => fail({ error: code, msg: dataExchangeTranslationsEn.errors[code] })

/** Staged rows and abandoned jobs are kept this long. */
export const IMPORT_RETENTION_DAYS = 7

export function createDataExchangeService(deps: DataExchangeServiceDeps) {
  const repo = deps.repository
  const now = deps.now ?? (() => new Date())

  const suiteOn = createSuiteCheck(deps.moduleEnabled)

  const can = (actorId: string, key: ReturnType<typeof importKey>, orgId: string) =>
    deps.permissions.check({ userId: actorId }, key, { resourceId: orgId, orgId })

  /**
   * Entities (registry modules) for which the actor holds the import or the export key.
   *
   * This asks one question per registry key, thirty-three of them. Answered through `check` that was
   * thirty-three membership reads (sixty-six queries for a managed member, which is over the Worker
   * subrequest budget on its own, #1594). The caller's effective permissions are resolved once and the
   * keys are evaluated against them with the same `canAccess` the checker uses, so every decision is the
   * one the per-key path would have returned. Nothing is cached beyond this call.
   */
  const heldKeys = async (actorId: string, orgId: string) => {
    const effective = await deps.permissions.resolveEffective?.(orgId, actorId)
    if (effective) {
      const decide = (key: PermissionKey) => {
        const { action, resource } = parsePermissionKey(key)
        return canAccess(effective, { action, resource, resourceId: orgId })
      }
      const rows = DATA_EXCHANGE_MODULES.map((key) => ({
        key: key as string,
        canImport: decide(importKey(key)),
        canExport: decide(exportKey(key)),
      }))
      const aliases = Object.keys(ALIAS_ENTITIES).map((key) => ({
        key,
        canImport: decide(importKey(key)),
        canExport: false,
      }))
      return [...rows, ...aliases].filter((r) => r.canImport || r.canExport)
    }
    // A checker without `resolveEffective` (test doubles) keeps the per-key path.
    const rows = await Promise.all(
      DATA_EXCHANGE_MODULES.map(async (key) => ({
        key: key as string,
        canImport: await can(actorId, importKey(key), orgId),
        canExport: await can(actorId, exportKey(key), orgId),
      }))
    )
    const aliases = await Promise.all(
      Object.keys(ALIAS_ENTITIES).map(async (key) => ({ key, canImport: await can(actorId, importKey(key), orgId), canExport: false }))
    )
    return [...rows, ...aliases].filter((r) => r.canImport || r.canExport)
  }

  /** Job the actor may see (creator or import key holder), else a failure code. */
  type Visible = { ok: true; job: ImportJob } | { ok: false; code: Err }
  const loadVisible = async (actorId: string, orgId: string, jobId: string): Promise<Visible> => {
    const held = await heldKeys(actorId, orgId)
    if (held.length === 0) return { ok: false, code: Err.DATA_EXCHANGE_FORBIDDEN }
    const job = await repo.findJob(orgId, jobId)
    if (!job) return { ok: false, code: Err.DATA_EXCHANGE_JOB_NOT_FOUND }
    const holdsEntity = held.some((h) => h.canImport && h.key === job.entity)
    if (job.createdBy !== actorId && !holdsEntity) return { ok: false, code: Err.DATA_EXCHANGE_JOB_NOT_FOUND }
    return { ok: true, job }
  }

  const exportJobs = createExportJobMethods({
    permissions: deps.permissions,
    entities: deps.entities,
    targets: deps.targets,
    exportRows: deps.exportRows,
    exportRepository: deps.exportRepository,
    now: deps.now,
    suiteOn,
    heldExportEntities: async (actorId, orgId) => (await heldKeys(actorId, orgId)).filter((h) => h.canExport).map((h) => h.key),
  })

  const openingBalances = createOpeningBalanceMethods({
    repo,
    now,
    can,
    loadVisible,
    postOpeningBalances: deps.postOpeningBalances,
  })

  const stockReconciliation = createStockReconciliationMethods({ repo, can, loadVisible, postedOpeningTotals: deps.postedOpeningTotals, postedOpening: deps.postedOpening, currencyExponent: deps.currencyExponent, names: deps.names, reconciliation: deps.reconciliation })

  const stockOnHandReports = createStockOnHandMethods({ can, stockOnHand: deps.stockOnHand, getTrialBalance: deps.getTrialBalance, now })

  const templates = createTemplateMethods({ permissions: deps.permissions, entities: deps.entities, templateRepository: deps.templateRepository })

  return {
    ...exportJobs,
    ...templates,
    ...openingBalances,
    ...stockReconciliation,
    ...stockOnHandReports,
    /**
     * Counts of jobs per status for the organization, stalled imports, and the limits in force.
     * Counts only, never row data. Import numbers need an import key, export numbers an export key.
     */
    async getDiagnostics(actorId: string, orgId: string) {
      const held = await heldKeys(actorId, orgId)
      const canImport = held.some((h) => h.canImport)
      const canExport = held.some((h) => h.canExport)
      if (!canImport && !canExport) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      const at = now()
      const imports = canImport
        ? {
            byStatus: await repo.countJobsByStatus(orgId),
            stalled: await repo.countStalledJobs(orgId, new Date(at.getTime() - IMPORT_STALLED_AFTER_MS)),
          }
        : null
      const exports = canExport && deps.exportRepository ? { byStatus: await deps.exportRepository.countJobsByStatus(orgId) } : null
      return ok({
        data: {
          imports,
          exports,
          limits: {
            openImportJobs: DATA_EXCHANGE_LIMITS.openJobsPerOrg,
            activeExportJobs: EXPORT_JOB_LIMITS.activePerOrg,
            importRetentionDays: IMPORT_RETENTION_DAYS,
            stalledAfterMinutes: Math.round(IMPORT_STALLED_AFTER_MS / 60000),
          },
        },
      })
    },

    /** Retention cleanup (import.md section 10): expires abandoned jobs, then drops staged rows of old final jobs. */
    async runRetention(now: Date = new Date()) {
      const cutoff = new Date(now.getTime() - IMPORT_RETENTION_DAYS * 24 * 3600 * 1000)
      const expired = await repo.expireAbandonedJobs(cutoff)
      const rowsDeleted = await repo.deleteStagedRowsOfOldJobs(cutoff)
      return { expired, rowsDeleted }
    },

    /**
     * Small export, answered in the same request (up to 2,000 rows). Needs export:<entity>.
     * Only fields the descriptor lists can be chosen; anything else is rejected.
     */
    async exportSync(actorId: string, orgId: string, body: ExportSyncBody) {
      const targets = deps.targets?.(body.entity) ?? []
      if (!deps.entities.some((e) => e.key === body.entity) || !deps.exportRows || targets.length === 0) {
        return failWith(Err.EXPORT_ENTITY_UNSUPPORTED)
      }
      if (!(await can(actorId, exportKey(body.entity), orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      if (!(await suiteOn(orgId, body.entity))) return moduleNotEnabledFailure()
      const columns = resolveColumns(targets, body.fields)
      if (!columns) return failWith(Err.EXPORT_FIELD_FORBIDDEN)
      const rows: Record<string, unknown>[] = []
      let afterId: string | undefined
      for (;;) {
        const limit = Math.min(EXPORT_PAGE, EXPORT_SYNC_MAX_ROWS + 1 - rows.length)
        const page = await deps.exportRows(body.entity, orgId, { afterId, limit, includeInactive: body.includeInactive })
        rows.push(...page)
        if (rows.length > EXPORT_SYNC_MAX_ROWS) return failWith(Err.EXPORT_TOO_LARGE)
        if (page.length < limit) break
        afterId = String(page[page.length - 1]!.id)
      }
      const csvOptions = toCsvOptions(body.csv)
      const at = now()
      const meta = { rowCount: rows.length }
      let data: ExportSyncResponse
      if (body.format === "json") {
        data = { ...meta, fileName: exportFileName(body.entity, "json", at), contentType: "application/json", encoding: "utf8", content: buildJson(columns, rows) }
      } else if (body.format === "xlsx") {
        data = {
          ...meta,
          fileName: exportFileName(body.entity, "xlsx", at),
          contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          encoding: "base64",
          content: buildXlsx(columns, rows, body.entity).toString("base64"),
        }
      } else {
        data = { ...meta, fileName: exportFileName(body.entity, "csv", at), contentType: "text/csv; charset=utf-8", encoding: "utf8", content: buildCsv(columns, rows, csvOptions) }
      }
      return ok({ data })
    },

    /**
     * Migration package of the caller's own data (export.md section 5): one CSV per entity in
     * dependency order plus a manifest. Each entity is read with the caller's export permission, so an
     * entity they may not export is left out and listed as skipped. An entity above the sync row limit
     * fails the whole package: a silently incomplete migration is worse than an error.
     */
    async exportPackage(actorId: string, orgId: string, body: ExportPackageBody) {
      if (!deps.exportRows) return failWith(Err.EXPORT_ENTITY_UNSUPPORTED)
      const inputs: { entity: PackageEntity; csv: Buffer; rowCount: number }[] = []
      const skipped: ExportPackageResponse["skipped"] = []
      for (const entity of PACKAGE_SCOPES[body.scope]) {
        const targets = deps.targets?.(entity) ?? []
        if (!deps.entities.some((e) => e.key === entity) || targets.length === 0) {
          skipped.push({ entity, reason: "NOT_SUPPORTED" })
          continue
        }
        if (!(await can(actorId, exportKey(entity), orgId))) {
          skipped.push({ entity, reason: "NOT_ALLOWED" })
          continue
        }
        // A suite the organization does not have is left out like an entity the caller may not export.
        if (!(await suiteOn(orgId, entity))) {
          skipped.push({ entity, reason: "NOT_ALLOWED" })
          continue
        }
        const columns = resolveColumns(targets, [])
        if (!columns) return failWith(Err.EXPORT_FIELD_FORBIDDEN)
        const rows: Record<string, unknown>[] = []
        let afterId: string | undefined
        for (;;) {
          const limit = Math.min(EXPORT_PAGE, EXPORT_SYNC_MAX_ROWS + 1 - rows.length)
          const page = await deps.exportRows(entity, orgId, { afterId, limit, includeInactive: false })
          rows.push(...page)
          if (rows.length > EXPORT_SYNC_MAX_ROWS) return failWith(Err.EXPORT_TOO_LARGE)
          if (page.length < limit) break
          afterId = String(page[page.length - 1]!.id)
        }
        const csv = buildCsv(columns, rows, { delimiter: ",", bom: false, lineEnding: "lf", quoteAll: false })
        inputs.push({ entity, csv: Buffer.from(csv, "utf8"), rowCount: rows.length })
      }
      if (inputs.length === 0) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      const at = now()
      const built = buildMigrationPackage(body.scope, inputs, at)
      if (!built.ok) return failWith(Err.EXPORT_ENTITY_UNSUPPORTED)
      const data: ExportPackageResponse = {
        fileName: exportFileName("migration-package", "zip", at),
        contentType: "application/zip",
        encoding: "base64",
        content: built.zip.toString("base64"),
        entities: built.manifest.entities.map((e) => ({ entity: e.entity, rowCount: e.rowCount })),
        skipped,
      }
      return ok({ data })
    },

    /** Descriptors the actor may use. Needs at least one import or export key (security.md section 1). */
    async listEntities(actorId: string, orgId: string) {
      const held = await heldKeys(actorId, orgId)
      if (held.length === 0) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      const byKey = new Map(held.map((h) => [h.key, h]))
      const items: DataExchangeEntityDto[] = deps.entities.flatMap((e) => {
        const h = byKey.get(e.key)
        return h
          ? [
              {
                key: e.key,
                label: e.label,
                canImport: h.canImport,
                canExport: h.canExport,
                fields: (deps.targets?.(e.key) ?? []).map((t) => ({
                  key: t.key,
                  label: t.label,
                  required: t.required,
                  importable: t.importable,
                  exportable: t.exportable !== false,
                  type: t.type,
                  ...(t.money ? { money: t.money } : {}),
                })),
              },
            ]
          : []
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
      const dto = toImportJobDto(job, now())
      // Read only: the latest stored reconciliation run of an opening stock job becomes a job warning.
      if (job.entity === "item_opening_stock" && deps.reconciliation) {
        const run = await deps.reconciliation.latestRun(orgId, "import_job", jobId)
        const warnings = reconciliationJobWarnings(run)
        if (warnings.length > 0) return ok({ data: { ...dto, warnings } })
      }
      return ok({ data: dto })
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

    /**
     * Step 2 of the wizard: a job in UPLOADED with file metadata. Needs import:<entity> and
     * create:<entity>. The same Idempotency-Key returns the same job.
     */
    async createJob(actorId: string, orgId: string, body: CreateImportJobBody, idempotencyKey?: string) {
      if (!deps.entities.some((e) => e.key === body.entity)) return failWith(Err.IMPORT_ENTITY_UNSUPPORTED)
      const allowed =
        (await can(actorId, importKey(body.entity), orgId)) &&
        (await can(actorId, `create:${permissionResource(body.entity)}` as ReturnType<typeof importKey>, orgId))
      if (!allowed) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      if (!(await suiteOn(orgId, body.entity))) return moduleNotEnabledFailure()
      const mode = body.mode ?? "CREATE_ONLY"
      if (mode !== "CREATE_ONLY") {
        if (!(IMPORT_UPDATE_ENTITIES as readonly string[]).includes(body.entity)) return failWith(Err.IMPORT_MODE_UNSUPPORTED)
        // Changing existing records needs the update key of the owning module, not only create.
        if (!(await can(actorId, `update:${permissionResource(body.entity)}` as ReturnType<typeof importKey>, orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      }
      if (idempotencyKey) {
        const existing = await repo.findJobByIdempotencyKey(orgId, idempotencyKey)
        if (existing && existing.createdBy === actorId) return ok({ data: toImportJobDto(existing, now()) })
      }
      if ((await repo.countOpenJobs(orgId)) >= DATA_EXCHANGE_LIMITS.openJobsPerOrg) {
        return failWith(Err.IMPORT_TOO_MANY_OPEN_JOBS)
      }
      const job = await repo.insertJob({
        orgId,
        entity: body.entity,
        createdBy: actorId,
        sourceSystem: body.sourceSystem,
        mode,
        fileName: sanitizeFileName(body.fileName),
        fileSize: body.fileSize,
        fileSha256: body.fileSha256,
        parseSettings: body.parseSettings,
        lockKey: body.entity,
        idempotencyKey: idempotencyKey ?? null,
        expiresAt: new Date(now().getTime() + 7 * 24 * 3600 * 1000),
      })
      return ok({ data: toImportJobDto(job, now()) })
    },

    /**
     * Opens an uploaded migration package: strict ZIP read, manifest check, ordered plan. Nothing is
     * stored. CSV text is returned only for entities the caller may import, so the wizard can stage
     * each one through the normal job flow (create job, append rows, map, validate, start).
     */
    async openPackage(actorId: string, orgId: string, bytes: Uint8Array | null) {
      const held = await heldKeys(actorId, orgId)
      if (!held.some((h) => h.canImport)) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      if (bytes === null) return failWith(Err.IMPORT_FILE_TOO_LARGE)
      if (bytes.length === 0) return failWith(Err.IMPORT_FILE_EMPTY)
      const opened = openMigrationPackage(bytes)
      if (!opened.ok) {
        return failWith(opened.code === "ZIP_TOO_LARGE" || opened.code === "ZIP_BOMB" ? Err.IMPORT_FILE_TOO_LARGE : Err.IMPORT_FILE_UNREADABLE)
      }
      const entities = await Promise.all(
        opened.steps.map(async (s) => {
          const allowed = (await can(actorId, importKey(s.entity), orgId)) && (await suiteOn(orgId, s.entity))
          return {
            entity: s.entity as string,
            rowCount: s.rowCount,
            omittedCount: s.omittedCount,
            missingRelations: s.missingRelations,
            allowed,
            csv: allowed ? s.csv.toString("utf8") : null,
          }
        })
      )
      return ok({ data: { scope: opened.manifest.scope as string, entities } })
    },

    /** Stages one page of rows. Safe to repeat. `done` moves the job to ANALYZED. */
    async appendRows(actorId: string, orgId: string, jobId: string, body: AppendImportRowsBody) {
      const found = await loadVisible(actorId, orgId, jobId)
      if (!found.ok) return failWith(found.code)
      let job = found.job
      if (!(await can(actorId, importKey(job.entity), orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      if (job.status !== "UPLOADED") return failWith(Err.IMPORT_INVALID_STATE)
      const lastRowNo = body.startRowNo + body.rows.length - 1
      if (lastRowNo > DATA_EXCHANGE_LIMITS.totalRows) return failWith(Err.IMPORT_FILE_TOO_LARGE)

      if (body.headers) {
        const patched = await repo.patchJob(orgId, jobId, {
          parseSettings: { ...job.parseSettings, headers: body.headers },
        })
        if (patched) job = patched
      }
      const received = await repo.insertRows(
        body.rows.map((cells, i) => ({
          orgId,
          jobId,
          rowNo: body.startRowNo + i,
          source: { cells },
        }))
      )
      const total = await repo.countRows(orgId, jobId)
      if (!body.done) {
        await repo.patchJob(orgId, jobId, { totalRows: total })
        return ok({ data: { received, total, status: job.status } })
      }
      if (total === 0) return failWith(Err.IMPORT_FILE_EMPTY)
      const headers = (job.parseSettings as { headers?: string[] }).headers
      if (!headers || headers.length === 0) return failWith(Err.IMPORT_FILE_UNREADABLE)
      const moved = await repo.transition(orgId, jobId, ["UPLOADED"], "ANALYZED", { totalRows: total })
      if (!moved.ok) return failWith(Err.IMPORT_INVALID_STATE)
      return ok({ data: { received, total, status: moved.job.status } })
    },

    /**
     * Stores the mapping (version + 1, status MAPPED). A mapping with issues is not stored:
     * the issues come back so the wizard can show them. A READY job goes back to MAPPED, so the
     * validation done earlier is stale (R2).
     */
    async saveMapping(actorId: string, orgId: string, jobId: string, raw: SaveImportMappingBody) {
      const parsed = MappingDefinitionSchema.safeParse(raw)
      if (!parsed.success) return failWith(Err.IMPORT_MAPPING_INVALID)
      const body = parsed.data
      const found = await loadVisible(actorId, orgId, jobId)
      if (!found.ok) return failWith(found.code)
      const job = found.job
      if (!(await can(actorId, importKey(job.entity), orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      if (!["ANALYZED", "MAPPED", "READY"].includes(job.status) || body.entity !== job.entity) {
        return failWith(Err.IMPORT_INVALID_STATE)
      }
      const headers = (job.parseSettings as { headers?: string[] }).headers ?? []
      const issues = validateMapping(body, deps.targets?.(job.entity) ?? [], { headers })
      if (issues.length > 0) return ok({ data: { saved: false, issues, job: toImportJobDto(job, now()) } })
      const moved = await repo.transition(orgId, jobId, ["ANALYZED", "MAPPED", "READY"], "MAPPED", {
        mapping: { ...body, version: job.mappingVersion + 1 },
        mappingVersion: job.mappingVersion + 1,
      })
      if (!moved.ok) return failWith(Err.IMPORT_INVALID_STATE)
      return ok({ data: { saved: true, issues: [], job: toImportJobDto(moved.job, now()) } })
    },

    /** Deterministic suggestion from the file headers and the entity's destination fields. */
    async suggestMapping(actorId: string, orgId: string, jobId: string) {
      const found = await loadVisible(actorId, orgId, jobId)
      if (!found.ok) return failWith(found.code)
      const job = found.job
      if (!(await can(actorId, importKey(job.entity), orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      if (!["ANALYZED", "MAPPED", "READY"].includes(job.status)) return failWith(Err.IMPORT_INVALID_STATE)
      const headers = (job.parseSettings as { headers?: string[] }).headers ?? []
      const targets = deps.targets?.(job.entity) ?? []
      const suggestions = suggestMapping(headers, targets, { profileNames: profileHeaderNames(job.sourceSystem, job.entity) })
      const used = new Set(suggestions.map((s) => s.header))
      const mapped = new Set(suggestions.map((s) => s.rule.target))
      return ok({
        data: {
          rules: suggestions.map((s) => ({
            target: s.rule.target,
            column: s.header.trim(),
            confidence: s.rule.confidence ?? 0,
            confirmed: s.rule.confirmed ?? false,
            tied: s.tied,
          })),
          unmatchedHeaders: headers.filter((h) => !used.has(h)),
          missingRequired: targets.filter((t) => t.required && t.importable && !mapped.has(t.key)).map((t) => t.key),
        },
      })
    },

    /**
     * Validates one chunk of staged rows (mapping, schema, duplicates) and stores the result.
     * The caller repeats with the returned cursor until it is null; then the job is READY.
     */
    async validateImport(actorId: string, orgId: string, jobId: string, cursor = 0) {
      const found = await loadVisible(actorId, orgId, jobId)
      if (!found.ok) return failWith(found.code)
      let job = found.job
      if (!(await can(actorId, importKey(job.entity), orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      const descriptor = getDescriptor(job.entity)
      const parsed = MappingDefinitionSchema.safeParse(job.mapping)
      if (!descriptor || !parsed.success) return failWith(Err.IMPORT_INVALID_STATE)
      const headers = (job.parseSettings as { headers?: string[] }).headers ?? []

      if (job.status !== "VALIDATING") {
        const moved = await repo.transition(orgId, jobId, ["MAPPED", "READY"], "VALIDATING")
        if (!moved.ok) return failWith(Err.IMPORT_INVALID_STATE)
        job = moved.job
        cursor = 0
      }
      const existing = (await deps.existingKeys?.(job.entity, orgId)) ?? new Set<string>()
      const matchIds = (await deps.matchIds?.(job.entity, orgId)) ?? undefined
      const existingValues = (await deps.existingUpdatableValues?.(job.entity, orgId)) ?? undefined
      const referenceIndexes: Record<string, ReferenceIndex> = {}
      const ownIndex = await deps.referenceIndex?.(job.entity, orgId)
      if (ownIndex) referenceIndexes[job.entity] = ownIndex
      for (const ref of descriptor.references ?? []) {
        if (referenceIndexes[ref.entity]) continue
        const index = await deps.referenceIndex?.(ref.entity, orgId)
        if (index) referenceIndexes[ref.entity] = index
      }
      const currencyExponent = (await deps.currencyExponent?.(orgId)) ?? 2
      const rows = await repo.listRowsAfter(orgId, jobId, cursor, VALIDATE_CHUNK)
      const seen = new Set(rows.length > 0 ? await repo.listAcceptedKeysBefore(orgId, jobId, rows[0]!.rowNo) : [])
      const results = rows.map((row) => {
        const r = validateRow({
          descriptor,
          mapping: parsed.data,
          headers,
          cells: ((row.source as { cells?: string[] }).cells ?? []) as string[],
          mode: job.mode,
          seenKeys: seen,
          existingKeys: existing,
          referenceIndexes,
          currencyExponent,
          externalIds: ownIndex?.external,
          matchIds,
          existingValues,
        })
        if (r.action !== "REJECT") seen.add(r.key)
        return { id: row.id, ...r }
      })
      await repo.saveValidation(orgId, jobId, results)
      if (rows.length === VALIDATE_CHUNK) {
        return ok({ data: { cursor: rows[rows.length - 1]!.rowNo as number | null, job: toImportJobDto(job, now()) } })
      }
      const counts = await repo.countByAction(orgId, jobId)
      const invalid = counts.REJECT ?? 0
      const total = Object.values(counts).reduce((a, b) => a + b, 0)
      const done = await repo.transition(orgId, jobId, ["VALIDATING"], "READY", {
        validRows: total - invalid,
        invalidRows: invalid,
        validatedMappingVersion: job.mappingVersion,
      })
      if (!done.ok) return failWith(Err.IMPORT_INVALID_STATE)
      return ok({ data: { cursor: null, job: toImportJobDto(done.job, now()) } })
    },

    /** Counts per action, issue counts per code and 20 sample rows (import.md section 7). */
    async getPreview(actorId: string, orgId: string, jobId: string) {
      const found = await loadVisible(actorId, orgId, jobId)
      if (!found.ok) return failWith(found.code)
      const job = found.job
      if (!(await can(actorId, importKey(job.entity), orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      if (!["READY", "PROCESSING", "PAUSED", "COMPLETED", "COMPLETED_WITH_ERRORS"].includes(job.status)) {
        return failWith(Err.IMPORT_INVALID_STATE)
      }
      const [actions, data] = await Promise.all([repo.countByAction(orgId, jobId), repo.previewData(orgId, jobId, 20)])
      return ok({
        data: {
          actions,
          issueCounts: data.issueCounts,
          samples: data.samples.map((r) => ({
            rowNo: r.rowNo,
            action: r.action,
            input: (r.input ?? {}) as Record<string, unknown>,
            issues: r.issues,
          })),
          stale: job.validatedMappingVersion !== job.mappingVersion,
          job: toImportJobDto(job, now()),
        },
      })
    },

    /** Rejected and failed rows as a CSV that can be fixed and imported again (import.md section 9). */
    async getRejectedReport(actorId: string, orgId: string, jobId: string) {
      const found = await loadVisible(actorId, orgId, jobId)
      if (!found.ok) return failWith(found.code)
      const job = found.job
      if (!(await can(actorId, importKey(job.entity), orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      if (["UPLOADED", "ANALYZED", "MAPPED", "EXPIRED"].includes(job.status)) return failWith(Err.IMPORT_INVALID_STATE)
      const settings = job.parseSettings as { headers?: string[]; delimiter?: string }
      const rows = await repo.listRejectedRows(orgId, jobId, DATA_EXCHANGE_LIMITS.totalRows)
      const csv = buildRejectedCsv(
        settings.headers ?? [],
        rows.map((r) => ({ cells: ((r.source as { cells?: string[] }).cells ?? []) as string[], issues: r.issues })),
        settings.delimiter && settings.delimiter.length === 1 ? settings.delimiter : ","
      )
      return ok({ data: { fileName: `rejected-${job.entity}-${job.id.slice(0, 8)}.csv`, rowCount: rows.length, csv } })
    },

    /** READY -> PROCESSING. The validation must be current (R2) and, with STOP_ON_ERROR, free of invalid rows. */
    async startImport(actorId: string, orgId: string, jobId: string) {
      const found = await loadVisible(actorId, orgId, jobId)
      if (!found.ok) return failWith(found.code)
      const job = found.job
      if (!(await can(actorId, importKey(job.entity), orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      if (!deps.writers?.[job.entity]) return failWith(Err.IMPORT_ENTITY_UNSUPPORTED)
      if (job.status !== "READY") return failWith(Err.IMPORT_INVALID_STATE)
      if (job.validatedMappingVersion !== job.mappingVersion) return failWith(Err.IMPORT_VALIDATION_STALE)
      if (job.errorPolicy === "STOP_ON_ERROR" && job.invalidRows > 0) return failWith(Err.IMPORT_VALIDATION_STALE)
      const moved = await repo.transition(orgId, jobId, ["READY"], "PROCESSING", { startedAt: now(), lastAdvanceAt: now() })
      if (!moved.ok) return failWith(moved.reason === "locked" ? Err.IMPORT_LOCKED : Err.IMPORT_INVALID_STATE)
      return ok({ data: { job: toImportJobDto(moved.job, now()) } })
    },

    /** Executes one chunk. Safe to call from two tabs: claimed rows are split, never repeated (R10). */
    async advanceImport(actorId: string, orgId: string, jobId: string) {
      const found = await loadVisible(actorId, orgId, jobId)
      if (!found.ok) return failWith(found.code)
      const job = found.job
      if (!(await can(actorId, importKey(job.entity), orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      const writer = deps.writers?.[job.entity]
      if (!writer) return failWith(Err.IMPORT_ENTITY_UNSUPPORTED)
      if (job.status !== "PROCESSING") return failWith(Err.IMPORT_INVALID_STATE)

      const claimed = await repo.claimRows(orgId, jobId, ADVANCE_CHUNK, LEASE_SECONDS)
      // Crash recovery (import.md "Crash recovery", R10): a reclaimed row (attempt > 1) whose
      // external id is already recorded was written by the interrupted attempt, so re-running it
      // would hit the external id unique constraint. Mark it DONE with the found reference and
      // flag it RECOVERED instead of re-writing it. A row validated as CREATE can only meet an
      // already-recorded external id from this job's own earlier attempt: validation matches a
      // known external id as an update, never a create.
      const reclaimed = claimed.filter((r) => r.attempt > 1)
      const recoveredIndex = reclaimed.length > 0 ? (await deps.referenceIndex?.(job.entity, orgId))?.external : undefined
      const results: RowExecution[] = []
      for (const row of claimed) {
        const action = row.action === "UNCHANGED" ? "UNCHANGED" : row.action === "UPDATE" ? "UPDATE" : "CREATE"
        if (action === "UNCHANGED") {
          // A no-change update skips the write entirely: no service call, no activity event, no
          // `updated_at` bump, and no external id recording (import.md "Upsert update rules", AC9).
          results.push({ id: row.id, ok: true, action, resultEntity: job.entity, issues: [] })
          continue
        }
        const rawExt = (row.input as Record<string, unknown> | null)?.externalId
        const extId = typeof rawExt === "string" ? rawExt.trim() : ""
        const recoveredId = extId && row.attempt > 1 ? recoveredIndex?.get(extId)?.[0] : undefined
        if (recoveredId) {
          results.push({
            id: row.id,
            ok: true,
            action,
            resultEntity: job.entity,
            resultId: recoveredId,
            issues: [{ field: null, code: "IMPORT_RECOVERED", severity: "warning" }],
          })
          continue
        }
        let out: WriteOutcome
        try {
          out = await writer({ actorId, orgId, jobId, sourceSystem: job.sourceSystem }, action, (row.input ?? {}) as Record<string, unknown>)
        } catch {
          out = { ok: false, code: "IMPORT_ROW_ERROR", message: "Unexpected error" }
        }
        results.push(
          out.ok
            ? {
                id: row.id,
                ok: true,
                action,
                resultEntity: job.entity,
                resultId: out.id,
                resultNumber: out.number,
                issues: (out.warnings ?? []).map((w) => ({ field: null, code: w.code, severity: "warning", params: w.params })),
              }
            : {
                id: row.id,
                ok: false,
                action,
                resultEntity: job.entity,
                issues: [{ field: null, code: out.code, severity: "error", params: { message: out.message } }],
              }
        )
      }
      if (results.length > 0) await repo.saveExecution(orgId, jobId, results)
      const remaining = await repo.remainingRows(orgId, jobId)
      if (remaining > 0) {
        const fresh = (await repo.findJob(orgId, jobId)) ?? job
        return ok({ data: { processed: results.length, remaining, job: toImportJobDto(fresh, now()) } })
      }
      const current = (await repo.findJob(orgId, jobId)) ?? job
      const finished = await repo.transition(
        orgId,
        jobId,
        ["PROCESSING"],
        current.failedCount > 0 ? "COMPLETED_WITH_ERRORS" : "COMPLETED",
        { finishedAt: now() }
      )
      const final = finished.ok ? finished.job : current
      return ok({ data: { processed: results.length, remaining: 0, job: toImportJobDto(final, now()) } })
    },

    async cancelImport(actorId: string, orgId: string, jobId: string) {
      const found = await loadVisible(actorId, orgId, jobId)
      if (!found.ok) return failWith(found.code)
      const job = found.job
      if (!(await can(actorId, importKey(job.entity), orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      const moved = await repo.transition(orgId, jobId, statusesAllowingTransitionTo("CANCELLED"), "CANCELLED", {
        cancelledBy: actorId,
        finishedAt: now(),
      })
      if (!moved.ok) return failWith(Err.IMPORT_INVALID_STATE)
      return ok({ data: { job: toImportJobDto(moved.job, now()) } })
    },

    async getAnalysis(actorId: string, orgId: string, jobId: string) {
      const found = await loadVisible(actorId, orgId, jobId)
      if (!found.ok) return failWith(found.code)
      const { job } = found
      const headers = (job.parseSettings as { headers?: string[] }).headers
      if (!headers || job.status === "UPLOADED") return failWith(Err.IMPORT_INVALID_STATE)
      const staged = await repo.listStagedRows(orgId, jobId, 200)
      const rows = staged.map((r) => ((r.source as { cells?: string[] }).cells ?? []) as string[])
      return ok({ data: analyzeRows(headers, rows, job.totalRows) })
    },
  }
}

/** Metadata only: no path separators or control characters, at most 120 characters. */
export function sanitizeFileName(name: string): string {
  // eslint-disable-next-line no-control-regex
  const clean = name.replace(/[\\/\u0000-\u001f\u007f]/g, "_").trim()
  return clean.slice(0, DATA_EXCHANGE_LIMITS.fileNameMaxLength) || "file"
}

export type DataExchangeService = ReturnType<typeof createDataExchangeService>

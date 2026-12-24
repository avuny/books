import type {
  AdvanceImportResponse,
  ImportAnalysis,
  ImportJobDto,
  SaveImportMappingResponse,
  SuggestImportMappingResponse,
  ValidateImportResponse,
} from "@avuny/contracts"
import {
  blockers,
  buildMappingDefinition,
  mappableFields,
  picksFromSuggestion,
  type FieldDto,
  type NumberOptions,
} from "./mapping-model"

export interface ChainEntity {
  key: string
  fields: readonly FieldDto[]
}

export interface ChainJob {
  entity: string
  jobId: string
}

export interface ChainApi {
  analysis(jobId: string): Promise<ImportAnalysis>
  suggestion(jobId: string): Promise<SuggestImportMappingResponse>
  saveMapping(
    jobId: string,
    definition: Record<string, unknown>
  ): Promise<SaveImportMappingResponse>
  validate(jobId: string, cursor?: number): Promise<ValidateImportResponse>
  begin(jobId: string): Promise<{ job: ImportJobDto }>
  advance(jobId: string): Promise<AdvanceImportResponse>
  wait(ms: number): Promise<void>
}

export type ChainStop =
  | { reason: "mapping-needs-you"; fields: string[] }
  | { reason: "mapping-rejected" }
  | { reason: "rows-rejected"; invalid: number }
  | { reason: "nothing-valid" }
  | { reason: "error" }

export type ChainResult =
  | { entity: string; jobId: string; status: "imported"; rows: number }
  | ({ entity: string; jobId: string; status: "stopped" } & ChainStop)
  | { entity: string; jobId: string; status: "not-reached" }

/** The files of an Avuny package use Avuny's own column names, so the standard number format applies. */
const NUM: NumberOptions = { decimalSeparator: ".", thousands: "" }

/**
 * One job, from mapping to the end of the run. It stops, without writing anything, whenever a person
 * has to look: a mapping that is not fully confirmed, a mapping the server refuses, any rejected row, or
 * nothing valid. Only a job with every row valid is started.
 */
async function runOne(
  api: ChainApi,
  entity: ChainEntity,
  jobId: string,
  onProgress: (p: string) => void
): Promise<{ ok: true; rows: number } | ({ ok: false } & ChainStop)> {
  onProgress("mapping")
  const analysis = await api.analysis(jobId)
  const picks = picksFromSuggestion(
    await api.suggestion(jobId),
    analysis,
    entity.fields
  )
  const missing = mappableFields(entity.fields)
    .filter((f) => f.required && !picks[f.key]?.column)
    .map((f) => f.key)
  const unsure = blockers(picks, entity.fields, analysis)
  if (missing.length > 0 || unsure.length > 0)
    return {
      ok: false,
      reason: "mapping-needs-you",
      fields: [...missing, ...unsure],
    }
  const saved = await api.saveMapping(
    jobId,
    buildMappingDefinition(entity.key, entity.fields, picks, NUM)
  )
  if (!saved.saved) return { ok: false, reason: "mapping-rejected" }

  onProgress("validating")
  let cursor: number | undefined
  let job: ImportJobDto
  for (;;) {
    const r = await api.validate(jobId, cursor)
    job = r.job
    if (r.cursor === null) break
    cursor = r.cursor
  }
  if (job.invalidRows > 0)
    return { ok: false, reason: "rows-rejected", invalid: job.invalidRows }
  if (job.validRows === 0) return { ok: false, reason: "nothing-valid" }

  onProgress("importing")
  await api.begin(jobId)
  let backoff = 0
  for (;;) {
    try {
      const r = await api.advance(jobId)
      backoff = 0
      if (r.remaining === 0) return { ok: true, rows: r.job.validRows }
    } catch (e) {
      backoff += 1
      if (backoff > 3) throw e
      await api.wait(2000 * 2 ** (backoff - 1))
    }
  }
}

/**
 * Runs staged package jobs in the order given (dependency order). Stops at the first job that needs a
 * person and leaves every later job staged and untouched, because later entities may refer to earlier ones.
 */
export async function runPackageChain(
  api: ChainApi,
  entities: readonly ChainEntity[],
  jobs: readonly ChainJob[],
  onProgress: (entity: string, phase: string) => void = () => {}
): Promise<ChainResult[]> {
  const out: ChainResult[] = []
  let stopped = false
  for (const j of jobs) {
    if (stopped) {
      out.push({ ...j, status: "not-reached" })
      continue
    }
    const entity = entities.find((e) => e.key === j.entity)
    if (!entity) {
      out.push({ ...j, status: "stopped", reason: "error" })
      stopped = true
      continue
    }
    try {
      const r = await runOne(api, entity, j.jobId, (p) =>
        onProgress(j.entity, p)
      )
      if (r.ok) out.push({ ...j, status: "imported", rows: r.rows })
      else {
        const { ok: _ok, ...stop } = r
        out.push({ ...j, status: "stopped", ...(stop as ChainStop) })
        stopped = true
      }
    } catch {
      out.push({ ...j, status: "stopped", reason: "error" })
      stopped = true
    }
  }
  return out
}

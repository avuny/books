/** The only file of the import wizard that knows the generated API client shape. */
import {
  advanceImport,
  appendImportRows,
  cancelImport,
  createImportJob,
  createMappingTemplate,
  matchMappingTemplates,
  getImportAnalysis,
  getImportJob,
  getImportReconciliation,
  verifyImportReconciliation,
  listImportJobs,
  getImportPreview,
  getOpeningBalancesPreview,
  postOpeningBalancesImport,
  getImportRejected,
  saveImportMapping,
  startImport,
  suggestImportMapping,
  validateImport,
  useListDataExchangeEntities,
} from "@/api"
import { unwrap } from "@workspace/ui/lib/api-error"
import type {
  AppendImportRowsBody,
  CreateImportJobBody,
  DataExchangeEntityDto,
  ImportAnalysis,
  MappingTemplateDto,
  AdvanceImportResponse,
  ImportJobDto,
  ImportReconciliationResponse,
  ImportPreviewResponse,
  OpeningBalancesPreview,
  ImportRejectedReport,
  ValidateImportResponse,
  SaveImportMappingResponse,
  SuggestImportMappingResponse,
} from "@avuny/contracts"

export function useImportEntities(orgId: string) {
  const q = useListDataExchangeEntities(orgId)
  const items = q.data
    ? unwrap<{ items: DataExchangeEntityDto[] }>(q.data).items
    : []
  return { entities: items.filter((e) => e.canImport), isLoading: q.isLoading }
}

/** `mode` is optional: the server defaults it to create-only. */
export async function startImportJob(
  orgId: string,
  body: Omit<CreateImportJobBody, "mode"> & {
    mode?: CreateImportJobBody["mode"]
  }
) {
  return unwrap<ImportJobDto>(await createImportJob(orgId, body as never))
}

export async function sendImportPage(
  orgId: string,
  jobId: string,
  body: AppendImportRowsBody
) {
  return unwrap<{ received: number; total: number; status: string }>(
    await appendImportRows(orgId, jobId, body as never)
  )
}

export async function fetchImportAnalysis(orgId: string, jobId: string) {
  return unwrap<ImportAnalysis>(await getImportAnalysis(orgId, jobId))
}

export async function fetchMappingSuggestion(orgId: string, jobId: string) {
  return unwrap<SuggestImportMappingResponse>(
    await suggestImportMapping(orgId, jobId, {} as never)
  )
}

export async function storeMapping(
  orgId: string,
  jobId: string,
  definition: Record<string, unknown>
) {
  return unwrap<SaveImportMappingResponse>(
    await saveImportMapping(orgId, jobId, definition as never)
  )
}

export async function runValidation(
  orgId: string,
  jobId: string,
  cursor?: number
) {
  return unwrap<ValidateImportResponse>(
    await validateImport(
      orgId,
      jobId,
      (cursor === undefined ? {} : { cursor }) as never
    )
  )
}

export async function beginImport(orgId: string, jobId: string) {
  return unwrap<{ job: ImportJobDto }>(await startImport(orgId, jobId))
}

export async function advanceImportJob(orgId: string, jobId: string) {
  return unwrap<AdvanceImportResponse>(await advanceImport(orgId, jobId))
}

export async function cancelImportJob(orgId: string, jobId: string) {
  return unwrap<{ job: ImportJobDto }>(await cancelImport(orgId, jobId))
}

export async function fetchImportPreview(orgId: string, jobId: string) {
  return unwrap<ImportPreviewResponse>(await getImportPreview(orgId, jobId))
}

export async function fetchRejectedReport(orgId: string, jobId: string) {
  return unwrap<ImportRejectedReport>(await getImportRejected(orgId, jobId))
}

export async function fetchImportJobList(
  orgId: string,
  params: {
    page: number
    pageSize: number
    status?: string
    entity?: string
    createdFrom?: string
    createdTo?: string
  }
) {
  return unwrap<{
    items: ImportJobDto[]
    page: number
    pageSize: number
    total: number
  }>((await listImportJobs(orgId, params as never)) as never)
}

export async function fetchImportJob(orgId: string, jobId: string) {
  return unwrap<ImportJobDto>((await getImportJob(orgId, jobId)) as never)
}

export async function findTemplatesForHeaders(
  orgId: string,
  entity: string,
  headers: string[]
) {
  return unwrap<{ items: MappingTemplateDto[] }>(
    (await matchMappingTemplates(orgId, {
      kind: "IMPORT",
      entity,
      headers,
    } as never)) as never
  ).items
}

export async function saveMappingTemplate(
  orgId: string,
  body: {
    entity: string
    name: string
    visibility: "PRIVATE" | "ORG"
    definition: Record<string, unknown>
    headers: string[]
  }
) {
  return unwrap<MappingTemplateDto>(
    (await createMappingTemplate(orgId, {
      kind: "IMPORT",
      ...body,
    } as never)) as never
  )
}

export async function fetchOpeningBalancesPreview(
  orgId: string,
  jobId: string
) {
  return unwrap<OpeningBalancesPreview>(
    await getOpeningBalancesPreview(orgId, jobId)
  )
}

export async function postOpeningBalances(
  orgId: string,
  jobId: string,
  body: { date: string; confirmation: string }
) {
  return unwrap<{ journalEntryId: string; job: ImportJobDto }>(
    await postOpeningBalancesImport(orgId, jobId, body as never)
  )
}

/** The newest stored reconciliation run of an opening stock job, or null when none was run. */
export async function fetchImportReconciliation(orgId: string, jobId: string) {
  return unwrap<ImportReconciliationResponse>(
    (await getImportReconciliation(orgId, jobId)) as never
  ).run
}

/** Runs the read only verification and stores the result as a new run. Never changes stock or the journal. */
export async function runImportReconciliation(orgId: string, jobId: string) {
  return unwrap<ImportReconciliationResponse>(
    (await verifyImportReconciliation(orgId, jobId)) as never
  ).run
}

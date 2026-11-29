/** The only file of the import wizard that knows the generated API client shape. */
import {
  appendImportRows,
  createImportJob,
  getImportAnalysis,
  saveImportMapping,
  suggestImportMapping,
  useListDataExchangeEntities,
} from "@/api"
import { unwrap } from "@workspace/ui/lib/api-error"
import type {
  AppendImportRowsBody,
  CreateImportJobBody,
  DataExchangeEntityDto,
  ImportAnalysis,
  ImportJobDto,
  SaveImportMappingResponse,
  SuggestImportMappingResponse,
} from "@avuny/contracts"

export function useImportEntities(orgId: string) {
  const q = useListDataExchangeEntities(orgId)
  const items = q.data ? unwrap<{ items: DataExchangeEntityDto[] }>(q.data).items : []
  return { entities: items.filter((e) => e.canImport), isLoading: q.isLoading }
}

export async function startImportJob(orgId: string, body: CreateImportJobBody) {
  return unwrap<ImportJobDto>(await createImportJob(orgId, body as never))
}

export async function sendImportPage(orgId: string, jobId: string, body: AppendImportRowsBody) {
  return unwrap<{ received: number; total: number; status: string }>(
    await appendImportRows(orgId, jobId, body as never)
  )
}

export async function fetchImportAnalysis(orgId: string, jobId: string) {
  return unwrap<ImportAnalysis>(await getImportAnalysis(orgId, jobId))
}

export async function fetchMappingSuggestion(orgId: string, jobId: string) {
  return unwrap<SuggestImportMappingResponse>(await suggestImportMapping(orgId, jobId, {} as never))
}

export async function storeMapping(orgId: string, jobId: string, definition: Record<string, unknown>) {
  return unwrap<SaveImportMappingResponse>(await saveImportMapping(orgId, jobId, definition as never))
}

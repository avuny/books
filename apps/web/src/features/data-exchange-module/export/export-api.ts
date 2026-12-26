/** The only file of the export screens that knows the generated API client shape. */
import {
  advanceExport,
  cancelExport,
  createExport,
  downloadExport,
  exportSync,
  listExports,
  useListDataExchangeEntities,
} from "@/api"
import { unwrap } from "@workspace/ui/lib/api-error"
import type {
  AdvanceExportResponse,
  DataExchangeEntityDto,
  ExportJobDto,
  ExportSyncBody,
  ExportSyncResponse,
} from "@avuny/contracts"

export function useExportEntities(orgId: string) {
  const q = useListDataExchangeEntities(orgId)
  const items = q.data
    ? unwrap<{ items: DataExchangeEntityDto[] }>(q.data).items
    : []
  return { entities: items.filter((e) => e.canExport), isLoading: q.isLoading }
}

export async function runSyncExport(orgId: string, body: ExportSyncBody) {
  return unwrap<ExportSyncResponse>(await exportSync(orgId, body as never))
}

export async function startExportJob(orgId: string, body: ExportSyncBody) {
  return unwrap<ExportJobDto>(await createExport(orgId, body as never))
}

export async function advanceExportJob(orgId: string, jobId: string) {
  return unwrap<AdvanceExportResponse>(
    await advanceExport(orgId, jobId, {} as never)
  )
}

export async function cancelExportJob(orgId: string, jobId: string) {
  return unwrap<ExportJobDto>(await cancelExport(orgId, jobId, {} as never))
}

export async function fetchExportList(
  orgId: string,
  params: {
    page: number
    pageSize: number
    status?: ExportJobDto["status"]
    entity?: string
    createdFrom?: string
    createdTo?: string
  }
) {
  return unwrap<{
    items: ExportJobDto[]
    page: number
    pageSize: number
    total: number
  }>((await listExports(orgId, params)) as never)
}

/** The file text of a finished job. The response is kept raw so NDJSON is not parsed as JSON. */
export async function fetchExportFile(
  orgId: string,
  jobId: string
): Promise<string> {
  return (await downloadExport(orgId, jobId, {
    transformResponse: [(d: unknown) => d],
  } as never)) as unknown as string
}

import { IMPORT_STALLED_AFTER_MS, type ImportJobDto } from "@avuny/contracts"
import type { ImportJob } from "@avuny/db"

const iso = (d: Date | null) => (d ? d.toISOString() : null)

export function toImportJobDto(job: ImportJob, now: Date): ImportJobDto {
  const stalled =
    job.status === "PROCESSING" &&
    now.getTime() - (job.lastAdvanceAt ?? job.startedAt ?? job.updatedAt).getTime() > IMPORT_STALLED_AFTER_MS
  return {
    id: job.id,
    entity: job.entity,
    status: job.status,
    mode: job.mode,
    errorPolicy: job.errorPolicy,
    sourceSystem: job.sourceSystem,
    fileName: job.fileName,
    fileSize: job.fileSize,
    createdBy: job.createdBy,
    mappingVersion: job.mappingVersion,
    validatedMappingVersion: job.validatedMappingVersion,
    lastErrorCode: job.lastErrorCode,
    stalled,
    lastAdvanceAt: iso(job.lastAdvanceAt),
    startedAt: iso(job.startedAt),
    finishedAt: iso(job.finishedAt),
    expiresAt: iso(job.expiresAt),
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
    totalRows: job.totalRows,
    validRows: job.validRows,
    invalidRows: job.invalidRows,
    createdCount: job.createdCount,
    updatedCount: job.updatedCount,
    unchangedCount: job.unchangedCount,
    skippedCount: job.skippedCount,
    failedCount: job.failedCount,
    warningCount: job.warningCount,
  }
}

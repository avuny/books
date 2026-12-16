import type { ExportRepository } from "./export.repository.js"
import type { ExportReader } from "./export-read.js"
import type {
  ActivityLogAction,
  TargetField,
  DataExchangeErrorCode,
  ImportJobStatus,
  ListImportJobsQuery,
  PermissionKey,
  EffectivePermissions,
  ProductModuleKey,
  RoleErrorCode,
} from "@avuny/contracts"
import type { ImportJob, ImportRow, NewImportJob, NewImportRow, Tx } from "@avuny/db"

export type Code = DataExchangeErrorCode | RoleErrorCode

/** Who may see which jobs: their own, plus every job of an entity whose key they hold. */
export interface JobVisibility {
  actorId: string
  entities: readonly string[]
}

export type TransitionResult =
  | { ok: true; job: ImportJob }
  | { ok: false; reason: "not_found" | "invalid_state" | "locked" }

export interface DataExchangeRepository {
  insertJob(values: NewImportJob, tx?: Tx): Promise<ImportJob>
  /** Always filtered by organization: a job of another organization is not found. */
  findJob(orgId: string, jobId: string, tx?: Tx): Promise<ImportJob | null>
  listJobs(
    orgId: string,
    visibility: JobVisibility,
    query: Pick<ListImportJobsQuery, "page" | "pageSize" | "status" | "entity" | "createdFrom" | "createdTo">,
    tx?: Tx
  ): Promise<{ rows: ImportJob[]; total: number }>
  countOpenJobs(orgId: string, tx?: Tx): Promise<number>
  /**
   * Compare-and-set on status: moves the job only while its status is one of `from`.
   * Entering PROCESSING while another job holds the lock key reports `locked` (R12).
   */
  transition(
    orgId: string,
    jobId: string,
    from: readonly ImportJobStatus[],
    to: ImportJobStatus,
    patch?: Partial<NewImportJob>,
    tx?: Tx
  ): Promise<TransitionResult>
  /** Stages rows. A row_no that already exists is skipped, so re-sending a page is safe. Returns the new rows. */
  insertRows(rows: NewImportRow[], tx?: Tx): Promise<number>
  countRows(orgId: string, jobId: string, tx?: Tx): Promise<number>
  /** First rows in row order (source cells only), for the analysis. */
  listStagedRows(orgId: string, jobId: string, limit: number, tx?: Tx): Promise<ImportRow[]>
  findJobByIdempotencyKey(orgId: string, key: string, tx?: Tx): Promise<ImportJob | null>
  /** Plain field update, no status change. */
  patchJob(orgId: string, jobId: string, patch: Partial<NewImportJob>, tx?: Tx): Promise<ImportJob | null>
  /**
   * Claims up to `limit` rows (PENDING, RETRY, or CLAIMED with an expired lease) in row order
   * with FOR UPDATE SKIP LOCKED, so two workers split the work and never repeat it.
   */
  claimRows(
    orgId: string,
    jobId: string,
    limit: number,
    leaseSeconds: number,
    tx?: Tx
  ): Promise<ImportRow[]>
  remainingRows(orgId: string, jobId: string, tx?: Tx): Promise<number>
  /** Rows after `afterRowNo` in row order (validation pages through the staged rows). */
  listRowsAfter(orgId: string, jobId: string, afterRowNo: number, limit: number, tx?: Tx): Promise<ImportRow[]>
  /** Natural keys of rows validated before `rowNo` that were not rejected (duplicate in file). */
  listAcceptedKeysBefore(orgId: string, jobId: string, rowNo: number, tx?: Tx): Promise<string[]>
  /** Writes the validation result of staged rows. */
  saveValidation(orgId: string, jobId: string, results: RowValidation[], tx?: Tx): Promise<void>
  countByAction(orgId: string, jobId: string, tx?: Tx): Promise<Record<string, number>>
  /** Issue counts by code over all rows, and the first rows with their transformed input. */
  previewData(orgId: string, jobId: string, sampleLimit: number, tx?: Tx): Promise<{ issueCounts: Record<string, number>; samples: ImportRow[] }>
  /** Rows that failed validation or execution, in row order (for the rejected rows report). */
  listRejectedRows(orgId: string, jobId: string, limit: number, tx?: Tx): Promise<ImportRow[]>
  /** Stores the outcome of executed rows and adds them to the job counters. */
  saveExecution(orgId: string, jobId: string, results: RowExecution[], tx?: Tx): Promise<void>
  /** Retention: marks jobs that were not touched since `cutoff` and are not running as EXPIRED. Returns the count. */
  expireAbandonedJobs(cutoff: Date, tx?: Tx): Promise<number>
  /** Retention: deletes the staged rows of final jobs that finished before `cutoff`. Returns the count. */
  deleteStagedRowsOfOldJobs(cutoff: Date, tx?: Tx): Promise<number>
  /** Diagnostics: number of the org's import jobs per status. */
  countJobsByStatus(orgId: string, tx?: Tx): Promise<Record<string, number>>
  /** Diagnostics: PROCESSING jobs with no advance since `cutoff`. */
  countStalledJobs(orgId: string, cutoff: Date, tx?: Tx): Promise<number>
}

export interface RowExecution {
  id: string
  ok: boolean
  action: "CREATE" | "UPDATE" | "UNCHANGED"
  resultEntity: string
  resultId?: string
  resultNumber?: string
  issues: { field: string | null; code: string; severity: string; params?: Record<string, unknown> }[]
  traceId?: string
}

export type WriteOutcome =
  | { ok: true; id: string; number?: string; warnings?: { code: string; params?: Record<string, unknown> }[] }
  | { ok: false; code: string; message: string }

/** Writes one validated row through the owning module service, as the user. */
export type EntityWriter = (
  ctx: { actorId: string; orgId: string; jobId?: string; sourceSystem?: string },
  action: "CREATE" | "UPDATE",
  input: Record<string, unknown>
) => Promise<WriteOutcome>

export interface RowValidation {
  id: string
  input: Record<string, unknown>
  action: "CREATE" | "UPDATE" | "SKIP" | "UNCHANGED" | "REJECT"
  key: string
  issues: { field: string | null; code: string; severity: string; params?: Record<string, unknown> }[]
}

export interface DataExchangeServiceDeps {
  repository: DataExchangeRepository
  /**
   * Is a suite effective for the organization? The route group gate lets a request in when any of the
   * group's suites is on, so the service asks again for the suite of the entity it acts on. When
   * absent (unit tests), every suite counts as on.
   */
  moduleEnabled?: (orgId: string, suite: ProductModuleKey) => Promise<boolean>
  permissions: {
    check(
      actor: { userId: string },
      action: PermissionKey,
      scope: { resourceId: string; orgId: string }
    ): Promise<boolean>
    /**
     * The caller's effective permissions in the organization, resolved once. When present the registry
     * sweep evaluates every key against it instead of asking `check` thirty-three times (#1594); absent
     * (test doubles), the per-key path runs.
     */
    resolveEffective?(orgId: string, userId: string): Promise<EffectivePermissions>
  }
  /** Entities that have a descriptor. Empty until phase 4. */
  entities: readonly { key: string; label: { en: string; ar: string } }[]
  /** Destination fields of an entity, from its descriptor. Empty until phase 4 registers descriptors. */
  targets?: (entity: string) => readonly TargetField[]
  /** Natural keys (descriptor keyOf format) that already exist in the organization. */
  existingKeys?: (entity: string, orgId: string) => Promise<ReadonlySet<string>>
  /** Updatable field values of existing records, for no-change update detection (AC9). */
  existingUpdatableValues?: (entity: string, orgId: string) => Promise<ReadonlyMap<string, Record<string, unknown>> | null>
  /** Match key to record id for entities with several match keys (items). */
  matchIds?: (entity: string, orgId: string) => Promise<ReadonlyMap<string, string> | null>
  /** Lookup tables to resolve a reference field against one entity of the organization. */
  /** Minor unit exponent of the organization currency (2 for EGP, 0 for JPY, 3 for KWD). Money imports convert with it. Defaults to 2. */
  currencyExponent?: (orgId: string) => Promise<number>
  referenceIndex?: (entity: string, orgId: string) => Promise<import("./reference-resolve.js").ReferenceIndex | null>
  /** Posts the opening balances of an import job as one journal entry (accounting service). */
  postOpeningBalances?: (
    actorId: string,
    orgId: string,
    input: { date: string; description?: string; lines: { accountId: string; debit: string; credit: string }[] }
  ) => Promise<{ success: true; data: { id: string } } | { success: false; error: string; msg: string }>
  /** Read only: what the books posted for opening stock imports (for the stock reconciliation report). */
  postedOpeningTotals?: (orgId: string, sourceIds: readonly string[]) => Promise<Map<string, import("./stock-reconciliation.js").PostedTotals>>
  /** Read only: the books' stock on hand per item per location (migration package reconciliation report). */
  stockOnHand?: (
    orgId: string,
    warehouseId?: string
  ) => Promise<{ rows: import("@avuny/contracts").StockOnHandRow[]; totalValueMinor: string | null }>
  /** Read only: trial balance from posted journal entries (accounting service). */
  getTrialBalance?: (
    orgId: string,
    query: import("@avuny/contracts").TrialBalanceQuery
  ) => Promise<
    | { success: true; data: import("@avuny/contracts").TrialBalanceResponse }
    | { success: false; error: string; msg: string }
  >
  /** Read only: stock lines and journal entries of opening stock postings, for the persisted verification. */
  postedOpening?: (orgId: string, sourceIds: readonly string[]) => Promise<Map<string, import("./opening-stock-verify.js").PostedOpening>>
  /** Read only display names for the lines of a reconciliation run. */
  names?: import("./reconciliation-names.js").NameReader
  /** Append only storage of reconciliation runs (accounting/reconciliation.repository.ts). */
  reconciliation?: {
    insertRun: (run: import("../accounting/reconciliation.repository.js").NewReconciliationRun) => Promise<import("@avuny/contracts").ReconciliationRun>
    latestRun: (orgId: string, subjectType: string, subjectId: string) => Promise<import("@avuny/contracts").ReconciliationRun | null>
  }
  /** Per entity: how a validated row is written. Only entities with a writer can be started. */
  writers?: Readonly<Record<string, EntityWriter>>
  /** Per entity: one keyset page of rows for export. Entities without a reader cannot be exported. */
  exportRows?: ExportReader
  /** Saved mapping templates. Without it the template routes return empty lists. */
  templateRepository?: import("./template.repository.js").TemplateRepository
  /** Export jobs and their file chunks. Without it only the synchronous export works. */
  exportRepository?: ExportRepository
  now?: () => Date
}

export type { ActivityLogAction }

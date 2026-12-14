import { eq } from "drizzle-orm"
import { organizations } from "@avuny/db"
import { currencyMinorUnitExponent } from "@avuny/contracts/accounting"
import { accountingService } from "../accounting/index.js"
import { db } from "../../db.js"
import { permissionChecker } from "../role/index.js"
import { config } from "../../config.js"
import { isModuleEnabled } from "../../module-gate.js"
import { DESCRIPTORS, descriptorTargets } from "./descriptors/index.js"
import { createEntityWriters } from "./writers.js"
import { createExportRepository, STORE_MAX_CHUNKS_DEFAULT } from "./export.repository.js"
import { createS3FileStore } from "./export-file-store.js"
import { createS3Client, s3ConfigFromEnv } from "./s3-client.js"
import { createPostedStockReader } from "./posted-stock-reader.js"
import { createStockOnHandReader } from "./stock-on-hand-reader.js"
import { createNameReader } from "./reconciliation-names.js"
import { createPostedOpeningReader } from "./posted-opening-reader.js"
import { createReconciliationRepository } from "../accounting/reconciliation.repository.js"
import { createExportReader } from "./export-read.js"
import { createReferenceIndexes } from "./reference-index.js"
import { createTemplateRepository } from "./template.repository.js"
import { createExistingKeys, createExistingUpdatableValues, createMatchIds } from "./existing-keys.js"
import { createDataExchangeRepository } from "./data-exchange.repository.js"
import { createDataExchangeService, type DataExchangeService } from "./data-exchange.service.js"
import type { DataExchangeRepository } from "./data-exchange.types.js"

/**
 * Export file storage: S3-compatible when the S3_* settings are present, the database otherwise. A half
 * configured S3 setting is reported loudly and falls back to the database, so an export never fails for it.
 */
export function createConfiguredExportRepository() {
  const env = config as unknown as Record<string, string | undefined>
  const s3 = s3ConfigFromEnv(env)
  if (s3 && "error" in s3) console.error(JSON.stringify({ event: "data-exchange.storage.s3-misconfigured", error: s3.error }))
  if (!s3 || "error" in s3) return createExportRepository({ db })
  const parsed = Number.parseInt(env.S3_MAX_CHUNKS_PER_FILE ?? "", 10)
  return createExportRepository({
    db,
    store: createS3FileStore(createS3Client(s3.config)),
    maxChunks: Number.isInteger(parsed) && parsed > 0 ? parsed : STORE_MAX_CHUNKS_DEFAULT,
  })
}

let _repo: DataExchangeRepository | undefined
let _service: DataExchangeService | undefined

export function getDataExchangeRepository(): DataExchangeRepository {
  return (_repo ??= createDataExchangeRepository({ db }))
}

export function getDataExchangeService(): DataExchangeService {
  return (_service ??= createDataExchangeService({
    repository: getDataExchangeRepository(),
    permissions: permissionChecker,
    // Same switch as the route-group gate: off in tests and local, so existing suites keep their
    // behaviour. On in production (config.ts default).
    moduleEnabled: async (orgId, suite) =>
      config.API_MODULE_GATE === "off" ? true : isModuleEnabled(orgId, suite),
    entities: DESCRIPTORS.map((d) => ({ key: d.key, label: d.label })),
    targets: descriptorTargets,
    existingKeys: createExistingKeys(db),
    existingUpdatableValues: createExistingUpdatableValues(db),
    matchIds: createMatchIds(db),
    referenceIndex: createReferenceIndexes(db),
    currencyExponent: async (orgId) => {
      const [row] = await db.select({ c: organizations.defaultCurrency }).from(organizations).where(eq(organizations.id, orgId)).limit(1)
      return row?.c ? currencyMinorUnitExponent(row.c) : 2
    },
    writers: createEntityWriters(),
    postOpeningBalances: (a, o, i) => accountingService.postOpeningBalances(a, o, i as never) as never,
    postedOpeningTotals: createPostedStockReader(db),
    stockOnHand: createStockOnHandReader(db),
    getTrialBalance: (orgId, q) => accountingService.getTrialBalance(orgId, q) as never,
    postedOpening: createPostedOpeningReader(db),
    names: createNameReader(db),
    reconciliation: createReconciliationRepository(db),
    exportRows: createExportReader(db),
    exportRepository: createConfiguredExportRepository(),
    templateRepository: createTemplateRepository({ db }),
  }))
}

/** Lazy singleton: safe to import at module load before the db is configured. */
export const dataExchangeService = new Proxy({} as DataExchangeService, {
  get(_target, prop) {
    return (getDataExchangeService() as any)[prop]
  },
})

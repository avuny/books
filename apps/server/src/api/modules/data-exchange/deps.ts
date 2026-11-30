import { accountingService } from "../accounting/index.js"
import { db } from "../../db.js"
import { permissionChecker } from "../role/index.js"
import { DESCRIPTORS, descriptorTargets } from "./descriptors/index.js"
import { createEntityWriters } from "./writers.js"
import { createExportRepository } from "./export.repository.js"
import { createExportReader } from "./export-read.js"
import { createReferenceIndexes } from "./reference-index.js"
import { createTemplateRepository } from "./template.repository.js"
import { createExistingKeys, createMatchIds } from "./existing-keys.js"
import { createDataExchangeRepository } from "./data-exchange.repository.js"
import { createDataExchangeService, type DataExchangeService } from "./data-exchange.service.js"
import type { DataExchangeRepository } from "./data-exchange.types.js"

let _repo: DataExchangeRepository | undefined
let _service: DataExchangeService | undefined

export function getDataExchangeRepository(): DataExchangeRepository {
  return (_repo ??= createDataExchangeRepository({ db }))
}

export function getDataExchangeService(): DataExchangeService {
  return (_service ??= createDataExchangeService({
    repository: getDataExchangeRepository(),
    permissions: permissionChecker,
    entities: DESCRIPTORS.map((d) => ({ key: d.key, label: d.label })),
    targets: descriptorTargets,
    existingKeys: createExistingKeys(db),
    matchIds: createMatchIds(db),
    referenceIndex: createReferenceIndexes(db),
    writers: createEntityWriters(),
    postOpeningBalances: (a, o, i) => accountingService.postOpeningBalances(a, o, i as never) as never,
    exportRows: createExportReader(db),
    exportRepository: createExportRepository({ db }),
    templateRepository: createTemplateRepository({ db }),
  }))
}

/** Lazy singleton: safe to import at module load before the db is configured. */
export const dataExchangeService = new Proxy({} as DataExchangeService, {
  get(_target, prop) {
    return (getDataExchangeService() as any)[prop]
  },
})

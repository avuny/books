import { db } from "../../../db.js"
import { permissionChecker } from "../../role/index.js"
import { createAssemblyReconciliationRepository } from "./reconciliation.repository.js"
import { createAssemblyReconciliation, type AssemblyReconciliation } from "./reports.service.js"

let _reconciliation: AssemblyReconciliation | undefined

export function getAssemblyReconciliation(): AssemblyReconciliation {
  return (_reconciliation ??= createAssemblyReconciliation({
    reconciliation: createAssemblyReconciliationRepository({ db }),
    permissions: permissionChecker,
  }))
}

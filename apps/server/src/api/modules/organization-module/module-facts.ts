import type {
  ModuleFactsProvider,
  ModuleInUseBlocker,
} from "@avuny/entitlements"
import type { ProductModuleKey } from "@avuny/contracts/modules"
import type { DB, Tx } from "@avuny/db"
import { CAPTURE_MODULE_FACTS } from "./module-facts.capture.js"

/**
 * Facts a module reports before it may be switched off (#979), one entry per module key, supplied by
 * the module that owns it. A key with no entry has no known blockers, which is the plain switch the
 * organization module screen shipped with.
 *
 * The registry is deliberately empty: what counts as "in use" is a product rule per module, and the
 * first one (inventory, meaning the organization holds at least one document in the module's
 * collections) waits for the owner's answer rather than being invented here.
 */
export type ModuleFactsFn = (
  tx: DB | Tx,
  orgId: string
) => Promise<ModuleInUseBlocker[]>

export const MODULE_FACTS: Partial<Record<ProductModuleKey, ModuleFactsFn>> = {}

/**
 * The capture harness's flag. It exists so the UI capture job can photograph the refusal state the
 * screen has to handle, and it can never be on in production: a production build that carries it
 * refuses to boot rather than shipping facts nobody asked for.
 */
const CAPTURE_FIXTURE = process.env.MODULE_FACTS_FIXTURE === "capture"
if (CAPTURE_FIXTURE && process.env.NODE_ENV === "production") {
  throw new Error(
    "MODULE_FACTS_FIXTURE is a capture-harness flag and cannot be set in production"
  )
}

export const moduleFactsProvider: ModuleFactsProvider = {
  async facts(tx, orgId, key) {
    if (CAPTURE_FIXTURE) return CAPTURE_MODULE_FACTS[key] ?? []
    const entry = MODULE_FACTS[key]
    return entry ? entry(tx, orgId) : []
  },
}

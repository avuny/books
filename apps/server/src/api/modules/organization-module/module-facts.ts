import type {
  ModuleFactsProvider,
  ModuleInUseBlocker,
} from "@avuny/entitlements"
import type { ProductModuleKey } from "@avuny/contracts/modules"
import type { DB, Tx } from "@avuny/db"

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

export const moduleFactsProvider: ModuleFactsProvider = {
  async facts(tx, orgId, key) {
    const entry = MODULE_FACTS[key]
    return entry ? entry(tx, orgId) : []
  },
}

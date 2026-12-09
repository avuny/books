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
 * The capture harness's flag, default-deny: the fixture exists only in an environment that says by
 * name that it is a capture or dev environment. `MODULE_FACTS_FIXTURE=capture` is set by
 * `apps/web/playwright.captures.config.ts`, whose server runs with `NODE_ENV=test`
 * (`test-support/env.ts`); `plan.seed.ts` takes the same shape from the other side.
 *
 * Anything else that carries the flag refuses to boot rather than quietly serving facts nobody asked
 * for. That covers production, and it covers a runtime that never set `NODE_ENV` at all, which is
 * what a Worker looks like unless someone defines it: silence is not permission.
 */
const CAPTURE_ENVIRONMENTS = new Set(["test", "development"])
const CAPTURE_FLAG = process.env.MODULE_FACTS_FIXTURE === "capture"
const CAPTURE_FIXTURE =
  CAPTURE_FLAG && CAPTURE_ENVIRONMENTS.has(process.env.NODE_ENV ?? "")
if (CAPTURE_FLAG && !CAPTURE_FIXTURE) {
  throw new Error(
    `MODULE_FACTS_FIXTURE is a capture-harness flag and runs only with NODE_ENV=test or development; this process has NODE_ENV=${process.env.NODE_ENV ?? "(unset)"}`
  )
}

export const moduleFactsProvider: ModuleFactsProvider = {
  async facts(tx, orgId, key) {
    if (CAPTURE_FIXTURE) return CAPTURE_MODULE_FACTS[key] ?? []
    const entry = MODULE_FACTS[key]
    return entry ? entry(tx, orgId) : []
  },
}

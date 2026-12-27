import { app } from "./api/index.js"
import { assertProductionConfig, assertProductionSecrets } from "./api/config.js"
import { dataExchangeWorker } from "./api/modules/data-exchange/worker-wiring.js"
import { inventoryCostingWorker } from "./api/modules/inventory-costing/worker-wiring.js"
import { assemblyOrderWorker } from "./api/modules/assembly-order/worker-wiring.js"
import { entitlementLifecycleWorker } from "./api/modules/entitlement-lifecycle/worker-wiring.js"

assertProductionSecrets()
assertProductionConfig()

export { app } // for openapi spec generation and testing
// Cloudflare Workers entry point: HTTP (`fetch`), the data exchange queue consumer (`queue`) and the
// cron triggers (`scheduled`, see wrangler.jsonc). Hono's `app.fetch` is an arrow property, so it can be passed on.
// The costing and assembly reconciliations handle their own crons and fall through to the data exchange jobs otherwise.
// The subscription lifecycle sweep (#2239) shares the quarter-hour tick with the data-exchange queue sweep: it runs
// first and never claims the cron, so the data-exchange jobs still run after it.
export default {
  fetch: app.fetch,
  queue: dataExchangeWorker.queue,
  scheduled: async (controller: { cron: string; scheduledTime?: number }, env: Parameters<typeof dataExchangeWorker.scheduled>[1]) => {
    if (await inventoryCostingWorker.scheduled(controller)) return
    if (await assemblyOrderWorker.scheduled(controller)) return
    await entitlementLifecycleWorker.scheduled(controller)
    return dataExchangeWorker.scheduled(controller, env)
  },
}

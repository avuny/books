import { app } from "./api/index.js"
import { dataExchangeWorker } from "./api/modules/data-exchange/worker-wiring.js"

export { app } // for openapi spec generation and testing
// Cloudflare Workers entry point: HTTP (`fetch`), the data exchange queue consumer (`queue`) and the
// cron triggers (`scheduled`, see wrangler.jsonc). Hono's `app.fetch` is an arrow property, so it can be passed on.
export default {
  fetch: app.fetch,
  queue: dataExchangeWorker.queue,
  scheduled: dataExchangeWorker.scheduled,
}

import { app } from "./api/index.js"
import { getDb } from "./api/db.js"
import {
  platformJobRegistry,
  runDueJobs,
} from "./api/modules/platform-job/index.js"

export { app } // for openapi spec generation and testing
// Cloudflare Workers entry point: `fetch` serves the API, `scheduled` runs one dispatcher tick
// (wrangler.jsonc cron trigger). Which jobs are due is data, decided by the dispatcher (A6-01).
export default {
  fetch: app.fetch,
  scheduled: async (
    _event: unknown,
    _env: unknown,
    ctx: { waitUntil: (p: Promise<unknown>) => void }
  ) => {
    ctx.waitUntil(
      runDueJobs(getDb(), platformJobRegistry).then(() => undefined)
    )
  },
}

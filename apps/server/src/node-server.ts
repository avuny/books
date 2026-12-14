import { serve } from "@hono/node-server"
import { app } from "./api/index.js"
import { assertProductionConfig, assertProductionSecrets } from "./api/config.js"

assertProductionSecrets()
assertProductionConfig()

serve(
  {
    fetch: app.fetch,
    port: Number(process.env.PORT ?? 4000),
  },
  (info) => {
    console.log(`Server running on http://localhost:${info.port}`)
  }
)

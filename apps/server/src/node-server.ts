import { serve } from "@hono/node-server"
import { app, config } from "./api/index.js"
import { assertProductionSecrets } from "./api/config.js"

assertProductionSecrets(config)

serve(
  {
    fetch: app.fetch,
    port: Number(process.env.PORT ?? 4000),
  },
  (info) => {
    console.log(`Server running on http://localhost:${info.port}`)
  }
)

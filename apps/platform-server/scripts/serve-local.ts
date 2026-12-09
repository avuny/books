import { createServer } from "node:http"

import { loadTestEnv } from "../src/api/test-support/env.js"

/**
 * Runs the platform Worker's Hono app on a plain Node HTTP server, for the UI capture job
 * (`docs/ops/ui-captures.md`). `wrangler dev` would also work, but it needs a Worker build and a
 * local binding config; the app itself has no Workers-only imports, so `app.fetch` on node:http is
 * enough and starts in a second.
 *
 * `loadTestEnv` is the same entry the integration suites use: it points DATABASE_URL at the
 * throw-away test database, fixes the auth secrets and lowers the bcrypt cost. The capture admin
 * is seeded through the same function, so the TOTP secret it writes is one this server can decrypt.
 */
loadTestEnv()

const { app } = await import("../src/index.js")

const port = Number(process.env.PORT ?? 8788)

const server = createServer(async (req, res) => {
  try {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(chunk as Buffer)
    const hasBody = req.method !== "GET" && req.method !== "HEAD"

    const headers = new Headers()
    for (const [key, value] of Object.entries(req.headers)) {
      if (Array.isArray(value)) for (const item of value) headers.append(key, item)
      else if (value !== undefined) headers.set(key, value)
    }

    const request = new Request(
      `http://${req.headers.host ?? `localhost:${port}`}${req.url ?? "/"}`,
      {
        method: req.method,
        headers,
        body: hasBody && chunks.length > 0 ? Buffer.concat(chunks) : undefined,
      }
    )

    const response = await app.fetch(request)

    res.statusCode = response.status
    response.headers.forEach((value, key) => {
      // Set-Cookie repeats, so it is copied separately below.
      if (key.toLowerCase() !== "set-cookie") res.setHeader(key, value)
    })
    const cookies = response.headers.getSetCookie()
    if (cookies.length > 0) res.setHeader("set-cookie", cookies)
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch (error) {
    console.error("serve-local: request failed", error)
    res.statusCode = 500
    res.setHeader("content-type", "application/json")
    res.end(JSON.stringify({ success: false, error: "internal" }))
  }
})

server.listen(port, () => {
  console.log(`platform API listening on http://localhost:${port}`)
})

import { describe, it } from "vitest"
import os from "node:os"
import dns from "node:dns/promises"
import { sql } from "drizzle-orm"
import {
  ApiClient,
  createOrganization,
  createTestApp,
  expectOk,
  getCaptureOutbox,
} from "./test-support/index.js"

/** Diagnostic for issue #284 (temporary): where does the time go in CI? Prints timings, asserts nothing. */
const ms = async (label: string, n: number, fn: () => Promise<unknown>) => {
  const t: number[] = []
  for (let i = 0; i < n; i++) {
    const s = performance.now()
    await fn()
    t.push(performance.now() - s)
  }
  t.sort((a, b) => a - b)
  const sum = t.reduce((a, b) => a + b, 0)
  console.log(`TIMING ${label} n=${n} avg=${(sum / n).toFixed(1)}ms median=${t[Math.floor(n / 2)]!.toFixed(1)}ms max=${t[n - 1]!.toFixed(1)}ms`)
}

describe("ci timing (diagnostic)", { timeout: 300_000 }, () => {
  it("measures", async () => {
    console.log(`TIMING env cpus=${os.cpus().length} loadavg=${os.loadavg().map((x) => x.toFixed(2)).join("/")} freemem=${(os.freemem() / 1e9).toFixed(1)}GB ws=${process.env.LOCAL_NEON_WS_PORT ?? "none"}`)
    const t = await createTestApp()
    const db = (await import("./db.js")).db
    await ms("dns db.localtest.me", 10, () => dns.lookup("db.localtest.me"))
    await ms("select 1 (http)", 30, () => db.execute(sql`select 1`))
    await ms("transaction select 1 (ws)", 15, () => db.transaction(async (tx) => { await tx.execute(sql`select 1`) }))
    const { createRequire } = await import("node:module")
    const req = createRequire(new URL("../../../../packages/db/package.json", import.meta.url))
    const neon = req("@neondatabase/serverless")
    const { Pool, neonConfig } = neon
    neonConfig.wsProxy = (host: string) => `${host}:5433/v1`
    neonConfig.useSecureWebSocket = false
    neonConfig.pipelineTLS = false
    neonConfig.pipelineConnect = false
    const { config } = await import("./config.js")
    const pool = new Pool({ connectionString: config.DATABASE_URL })
    let s0 = performance.now()
    await pool.query("select 1")
    console.log(`TIMING pool first query (connect+auth) ${(performance.now() - s0).toFixed(1)}ms`)
    await ms("pool reused select 1 (ws)", 50, () => pool.query("select 1"))
    await ms("pool insert-ish: select count(*) from pg_class", 30, () => pool.query("select count(*) from pg_class"))
    await pool.end()
    const bcrypt = await import("bcryptjs").catch(() => null)
    if (bcrypt) await ms("bcryptjs hash rounds=4", 5, () => bcrypt.hash("Passw0rd!-integration", 4))
    await ms("GET /health-ish (404 route)", 10, () => ApiClient.create(t.app).get("/does-not-exist"))
    // Sign-up steps, timed one by one.
    const caller = ApiClient.create(t.app)
    for (let i = 0; i < 3; i++) {
      const id = `${Date.now()}${i}`
      const identifier = `diag-${id}@example.com`
      let s = performance.now()
      const ch = expectOk(await caller.post<{ challengeId: string }>("/auth/sign-up/send-otp", { json: { identifier } }), 202)
      const a = performance.now() - s
      s = performance.now()
      const v = expectOk(await caller.post<{ verificationToken: string }>("/otp/verify", { json: { challengeId: ch.challengeId, code: getCaptureOutbox().lastOtp(identifier) } }))
      const b = performance.now() - s
      s = performance.now()
      const auth = expectOk(await caller.post<{ tokens: { accessToken: string }; user: { id: string } }>("/auth/sign-up", { json: { identifier, name: "Diag", password: "Passw0rd!-integration", verificationToken: v.verificationToken } }))
      const c = performance.now() - s
      s = performance.now()
      const authed = caller.withToken(auth.tokens.accessToken)
      await createOrganization({ id: auth.user.id, name: "Diag", identifier, password: "x", api: authed })
      const d = performance.now() - s
      console.log(`TIMING signup#${i} send-otp=${a.toFixed(0)}ms verify=${b.toFixed(0)}ms sign-up=${c.toFixed(0)}ms create-org=${d.toFixed(0)}ms`)
    }
    console.log(`TIMING end loadavg=${os.loadavg().map((x) => x.toFixed(2)).join("/")}`)
  })
})

import { createMiddleware } from "hono/factory"
import { dbTimingEnabled, neonRegionOf, newDbTimingScope, runWithDbTiming } from "@avuny/db"

/**
 * Opt-in diagnostic for the slow-database-wait question (prod 1102 / exceededCpu follow-up). With
 * `DB_TIMING_LOG=1` it writes one JSON log line per request on the two probed routes: sign-in, and the purchase
 * order list the monitor reads. The line carries the Worker colo, the Neon region, the request wall time and
 * the time spent waiting on the database, so the region distance and the DB wait can be compared in the logs.
 * Unset (the default, and production today) it does nothing. It never logs the connection string.
 */
export const DB_TIMING_ROUTES: { method: string; pattern: RegExp }[] = [
  { method: "POST", pattern: /^\/api\/auth\/sign-in$/ },
  { method: "GET", pattern: /^\/api\/purchaseOrder\/organizations\/[^/]+\/purchase-orders$/ },
  // #1442: the two routes the sidebar N+1 report measured. The sidebar resolves permissions once
  // per request now, and the organization list is the request that ran alongside it, so both are
  // here to make the before/after a query count rather than an argument.
  { method: "GET", pattern: /^\/api\/organizations$/ },
  { method: "GET", pattern: /^\/api\/sidebar\/[^/]+\/sidebar$/ },
  // Measurement only: the standalone create, so its count is separate from the POS order step.
  { method: "POST", pattern: /^\/api\/salesOrder\/organizations\/[^/]+\/sales-orders$/ },
  // #1549: a quick sale composes four posting services in one invocation, and whether it fits the
  // Worker subrequest budget is a question of how many round trips it makes. Measured here so the
  // count is a number in a log, not an argument.
  { method: "POST", pattern: /^\/api\/posSale\/organizations\/[^/]+\/pos-sales$/ },
  { method: "POST", pattern: /^\/api\/posSale\/organizations\/[^/]+\/pos-sales\/[^/]+\/advance$/ },
]

export const isTimedRoute = (method: string, path: string): boolean =>
  DB_TIMING_ROUTES.some((r) => r.method === method && r.pattern.test(path))

export const dbTimingLog = () =>
  createMiddleware(async (c, next) => {
    if (!dbTimingEnabled() || !isTimedRoute(c.req.method, c.req.path)) return next()
    const scope = newDbTimingScope()
    const start = performance.now()
    await runWithDbTiming(scope, async () => {
      await next()
    })
    const cf = (c.req.raw as unknown as { cf?: { colo?: string; country?: string } }).cf
    const round = (n: number) => Math.round(n * 10) / 10
    console.log(
      JSON.stringify({
        event: "db-timing",
        method: c.req.method,
        route: c.req.routePath,
        status: c.res.status,
        wallMs: round(performance.now() - start),
        httpCalls: scope.httpCalls,
        dbHttpMs: round(scope.httpMs),
        dbHttpMaxMs: round(scope.httpMaxMs),
        txCalls: scope.txCalls,
        dbTxMs: round(scope.txMs),
        colo: cf?.colo ?? null,
        country: cf?.country ?? null,
        neonRegion: neonRegionOf(process.env.DATABASE_URL),
      })
    )
  })

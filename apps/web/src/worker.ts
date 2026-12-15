/**
 * The web Worker's only job: keep the browser on the web origin (#1591).
 *
 * Before this, the browser talked to the API Worker's own hostname, so the refresh cookie was a
 * third-party cookie and a browser that blocks those turns a long-idle tab into a sign-out. With
 * `/api/*` forwarded here over a service binding, the cookie is set and sent on the web origin and
 * the browser never needs to see the API hostname at all.
 *
 * Deliberately thin. The request is handed to the API binding exactly as it arrived, and the
 * response is returned without being read, rebuilt or copied: buffering a body or reconstructing a
 * Response is how a proxy silently drops streaming and collapses several `Set-Cookie` headers into
 * one. Nothing here inspects or rewrites the API's answers.
 */

/** The bindings this Worker needs, spelled locally so the web app takes no Workers type dependency. */
export interface WebWorkerEnv {
  /** Service binding to the API Worker (`hono-worker-api`), see wrangler.jsonc. */
  API: { fetch(request: Request): Promise<Response> }
  /** The static assets binding Cloudflare provides for this Worker. */
  ASSETS: { fetch(request: Request): Promise<Response> }
}

/** `/api` and anything under it is the API's; everything else is the app's. */
export const isApiPath = (pathname: string): boolean =>
  pathname === "/api" || pathname.startsWith("/api/")

export default {
  async fetch(request: Request, env: WebWorkerEnv): Promise<Response> {
    const { pathname } = new URL(request.url)
    if (isApiPath(pathname)) return env.API.fetch(request)
    // `assets.run_worker_first` only wakes this Worker for `/api/*`, so this branch is the safety
    // net for a future change to that list rather than the normal path for a page request.
    return env.ASSETS.fetch(request)
  },
}

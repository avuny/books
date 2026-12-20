/**
 * Which environment `scripts/serve-local.ts` runs with (#1438).
 *
 * By default the runner is a test process: `loadTestEnv()` points
 * `DATABASE_URL` at the throw-away test database, fixes the auth secrets and
 * lowers the bcrypt cost. That path is what the UI capture job uses, and it
 * stays the default so captures are unchanged.
 *
 * `SERVE_LOCAL_USE_DATABASE_URL=1` is the explicit opt-in for a local run
 * against a database that is not a disposable Postgres test database — for
 * example the local PGlite Neon-HTTP shim
 * (`packages/db/scripts/local-pglite-http.mjs`), whose database name need not
 * contain "test" or "e2e". In that mode `loadTestEnv()` is skipped entirely
 * and `DATABASE_URL` is taken as given; the operator supplies the auth
 * secrets the same way. Nothing is reset in this mode: the destructive reset
 * behaviour stays strictly on the test path, behind
 * `assertSafeTestDatabase`.
 *
 * The opt-in without a usable `DATABASE_URL` is refused rather than falling
 * back to the test database, so a mistyped local run cannot silently serve
 * (and write to) the throw-away database instead of the intended one.
 *
 * Taking the URL as given is still not taking any host as given (#1914): in
 * `database-url` mode a non-local host is refused, so a `DATABASE_URL`
 * exported for another task — or a pasted production string — cannot turn a
 * local run into a local app writing to production. Reaching a remote host
 * takes a second deliberate act, `SERVE_LOCAL_ALLOW_REMOTE_DATABASE=1`, on
 * top of the opt-in. Local means `localhost`, `127.0.0.1`, `::1`, or a
 * `*.localtest.me` host: that suffix resolves to 127.0.0.1 and is this
 * stack's local Neon-proxy host (`packages/db/src/client.ts`), the same
 * reading `assertSafeTestDatabase` already uses — without it the mode's main
 * local case would need the remote escape hatch routinely.
 */
export type ServeLocalEnv =
  | { mode: "test" }
  | { mode: "database-url"; databaseUrl: string }

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"])

function isLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "")
  return LOCAL_HOSTS.has(host) || host.endsWith(".localtest.me")
}

export function resolveServeLocalEnv(
  env: Record<string, string | undefined>
): ServeLocalEnv {
  if (env.SERVE_LOCAL_USE_DATABASE_URL !== "1") return { mode: "test" }

  const databaseUrl = env.DATABASE_URL?.trim()
  if (!databaseUrl) {
    throw new Error(
      "SERVE_LOCAL_USE_DATABASE_URL=1 requires DATABASE_URL to be set: " +
        "serve-local takes it as given in this mode and does not fall back " +
        "to the test database."
    )
  }
  let url: URL
  try {
    url = new URL(databaseUrl)
  } catch {
    throw new Error(
      "DATABASE_URL is not a valid URL, so serve-local cannot take it as given " +
        "(SERVE_LOCAL_USE_DATABASE_URL=1)."
    )
  }
  if (
    !isLocalHost(url.hostname) &&
    env.SERVE_LOCAL_ALLOW_REMOTE_DATABASE !== "1"
  ) {
    // Name the refused host only, never the URL: it carries credentials.
    throw new Error(
      `Refusing to serve against remote DATABASE_URL host "${url.hostname}": ` +
        "serve-local takes DATABASE_URL as given only for a local host " +
        "(localhost, 127.0.0.1, ::1, *.localtest.me), so a pasted or " +
        "leftover production string cannot be written to by a local run. " +
        "If reaching that host is deliberate, set " +
        "SERVE_LOCAL_ALLOW_REMOTE_DATABASE=1 as well."
    )
  }
  return { mode: "database-url", databaseUrl }
}

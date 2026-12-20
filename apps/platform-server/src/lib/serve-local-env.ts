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
 */
export type ServeLocalEnv =
  | { mode: "test" }
  | { mode: "database-url"; databaseUrl: string }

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
  try {
    new URL(databaseUrl)
  } catch {
    throw new Error(
      "DATABASE_URL is not a valid URL, so serve-local cannot take it as given " +
        "(SERVE_LOCAL_USE_DATABASE_URL=1)."
    )
  }
  return { mode: "database-url", databaseUrl }
}

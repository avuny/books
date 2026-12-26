import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * #2217 review (agent-002): the owner-run role file must not provision a known password when it is
 * run with its documented placeholder, and a missing value must not read as a successful no-op.
 *
 * The negative paths run the real file through `psql` against the test database. They stop before
 * `BEGIN`, so they create no role and need no privileges beyond connecting; the happy path is
 * deliberately never run here, because creating a cluster-wide role from a test would outlive the
 * test database and could collide with a real `platform_app`.
 */
const repoRoot = (): string => {
  let dir = resolve(process.cwd())
  for (let i = 0; i < 8; i += 1) {
    if (existsSync(join(dir, "packages/db/ops/platform-app-role.sql"))) return dir
    dir = dirname(dir)
  }
  throw new Error("repo root not found from the test working directory")
}

const sqlPath = () => join(repoRoot(), "packages/db/ops/platform-app-role.sql")

const psqlAvailable = (): boolean =>
  spawnSync("psql", ["--version"], { encoding: "utf8" }).status === 0

const connection = process.env.TEST_DATABASE_URL ?? ""
const canRunLive = () => psqlAvailable() && connection.length > 0

const runFile = (vars: Record<string, string> = {}) => {
  const args = ["--no-psqlrc", "-X", "-q", "-f", sqlPath()]
  for (const [key, value] of Object.entries(vars)) args.push("-v", `${key}=${value}`)
  return spawnSync("psql", [connection, ...args], { encoding: "utf8" })
}

describe("platform_app role provisioning guard", () => {
  it("has no password literal to run as-is", () => {
    const sql = readFileSync(sqlPath(), "utf8")
    expect(sql).not.toMatch(/PASSWORD\s+'</)
    expect(sql).not.toContain("PASSWORD '<generated>'")
    expect(sql).toContain(":{?platform_app_password}")
    expect(sql).toContain(":'platform_app_password'")
  })

  it.skipIf(!canRunLive())("stops when no password is supplied", () => {
    const result = runFile()
    expect(result.status).not.toBe(0)
    expect(`${result.stdout}${result.stderr}`).toContain("platform_app_password is not set")
  })

  it.skipIf(!canRunLive())("stops on the documented placeholder", () => {
    const result = runFile({ platform_app_password: "<generated>" })
    expect(result.status).not.toBe(0)
    expect(`${result.stdout}${result.stderr}`).toContain("not a placeholder")
  })

  it.skipIf(!canRunLive())("stops on a value too short to be a secret", () => {
    const result = runFile({ platform_app_password: "short" })
    expect(result.status).not.toBe(0)
    expect(`${result.stdout}${result.stderr}`).toContain("at least 24 characters")
  })
})

import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * #2217 review (agent-002). Two things have to hold: the owner-run file must not provision a known
 * password when it is run with its documented placeholder, and a *valid* secret must pass the guard.
 * The second is the half that a fail-closed check can quietly break, so both are tested here.
 *
 * Everything runs against the guard file, which changes nothing, so these cases create no role and
 * need no privileges beyond connecting. The role file itself is never run from a test: a
 * cluster-wide role would outlive the test database and could collide with a real `platform_app`.
 */
const repoRoot = (): string => {
  let dir = resolve(process.cwd())
  for (let i = 0; i < 8; i += 1) {
    if (existsSync(join(dir, "packages/db/ops/platform-app-role.sql"))) return dir
    dir = dirname(dir)
  }
  throw new Error("repo root not found from the test working directory")
}

const opsPath = (name: string) => join(repoRoot(), "packages/db/ops", name)

const psqlAvailable = (): boolean =>
  spawnSync("psql", ["--version"], { encoding: "utf8" }).status === 0

const connection = process.env.TEST_DATABASE_URL ?? ""
const canRunLive = () => psqlAvailable() && connection.length > 0

const runGuard = (vars: Record<string, string> = {}) => {
  const args = ["--no-psqlrc", "-X", "-q", "-f", opsPath("platform-app-role.guard.sql")]
  for (const [key, value] of Object.entries(vars)) args.push("-v", `${key}=${value}`)
  return spawnSync("psql", [connection, ...args], { encoding: "utf8" })
}

describe("platform_app password guard", () => {
  it("leaves no password literal in the role file and includes the guard", () => {
    const role = readFileSync(opsPath("platform-app-role.sql"), "utf8")
    expect(role).not.toContain("PASSWORD '<generated>'")
    expect(role).not.toMatch(/PASSWORD\s+'</)
    expect(role).toContain("\\ir platform-app-role.guard.sql")
    expect(role).toContain("PASSWORD :'platform_app_password'")
  })

  it.skipIf(!canRunLive())("stops when no password is supplied", () => {
    const result = runGuard()
    expect(result.status).not.toBe(0)
    expect(`${result.stdout}${result.stderr}`).toContain("platform_app_password is not set")
  })

  it.skipIf(!canRunLive())("stops on the documented placeholder", () => {
    const result = runGuard({ platform_app_password: "<generated>" })
    expect(result.status).not.toBe(0)
    expect(`${result.stdout}${result.stderr}`).toContain("looks like a placeholder")
  })

  it.skipIf(!canRunLive())("stops on a value too short to be a secret", () => {
    const result = runGuard({ platform_app_password: "short" })
    expect(result.status).not.toBe(0)
    expect(`${result.stdout}${result.stderr}`).toContain("at least 24 characters")
  })

  it.skipIf(!canRunLive())("passes a real generated secret", () => {
    // The value is a fixture, not a credential: it exists only to prove the guard does not reject
    // everything, and it is never used to provision anything.
    const result = runGuard({
      platform_app_password: "3f9c1d7ab54e28c6f0b7a91d4c58e2f6",
    })
    expect(`${result.stdout}${result.stderr}`).not.toContain("ERROR")
    expect(result.status).toBe(0)
  })
})

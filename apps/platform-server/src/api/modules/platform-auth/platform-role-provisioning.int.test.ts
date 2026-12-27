import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * #2217 reviews. Three things have to hold: the owner-run file must not provision a known password
 * when it is run with its documented placeholder, a valid secret must pass the guard, and no part of
 * a run may print the secret or take it on the command line (agent-001's finding: `set_config`
 * returns the value and psql prints result rows; an argument is visible in `ps`).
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

/** The secret only ever arrives through the environment, exactly as the runbook documents. */
const runGuard = (password?: string) => {
  const env = { ...process.env }
  delete env.PLATFORM_APP_PASSWORD
  if (password !== undefined) env.PLATFORM_APP_PASSWORD = password
  return spawnSync(
    "psql",
    ["--no-psqlrc", "-X", "-q", "-f", opsPath("platform-app-role.guard.sql"), connection],
    { encoding: "utf8", env }
  )
}

const SECRET = "3f9c1d7ab54e28c6f0b7a91d4c58e2f6"

describe("platform_app password guard", () => {
  it("leaves no password literal in the role file and includes the guard", () => {
    const role = readFileSync(opsPath("platform-app-role.sql"), "utf8")
    expect(role).not.toContain("PASSWORD '<generated>'")
    expect(role).not.toMatch(/PASSWORD\s+'</)
    expect(role).toContain("\\ir platform-app-role.guard.sql")
    expect(role).toContain("PASSWORD :'platform_app_password'")
  })

  it("never takes the secret as a command-line argument", () => {
    const guard = readFileSync(opsPath("platform-app-role.guard.sql"), "utf8")
    expect(guard).toContain("\\getenv platform_app_password PLATFORM_APP_PASSWORD")
    expect(guard).toContain("\\g /dev/null")
  })

  it.skipIf(!canRunLive())("stops when no password is supplied", () => {
    const result = runGuard()
    expect(result.status).not.toBe(0)
    expect(`${result.stdout}${result.stderr}`).toContain("PLATFORM_APP_PASSWORD is not set")
  })

  it.skipIf(!canRunLive())("stops on the documented placeholder", () => {
    const result = runGuard("<generated>")
    expect(result.status).not.toBe(0)
    expect(`${result.stdout}${result.stderr}`).toContain("looks like a placeholder")
  })

  it.skipIf(!canRunLive())("stops on a value too short to be a secret", () => {
    const result = runGuard("short")
    expect(result.status).not.toBe(0)
    expect(`${result.stdout}${result.stderr}`).toContain("at least 24 characters")
  })

  it.skipIf(!canRunLive())("passes a real generated secret and prints it nowhere", () => {
    // A fixture, not a credential: it exists to prove the guard does not reject everything, and it
    // is never used to provision anything.
    const result = runGuard(SECRET)
    const output = `${result.stdout}${result.stderr}`
    expect(output).not.toContain("ERROR")
    expect(output).not.toContain(SECRET)
    expect(result.status).toBe(0)
  })
})

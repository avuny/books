import { execFile } from "node:child_process"
import { open, readFile, unlink } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"
import { REPO_ROOT } from "./env.ts"

const execFileAsync = promisify(execFile)

// Hosts a test database may live on. Same list as hr-modules.ts: `*.localtest.me` resolves to
// 127.0.0.1 through public DNS, and the CI e2e job sets TEST_DATABASE_URL to
// postgres://...@db.localtest.me:5432/avuny_test.
const LOCAL_TEST_DB_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "::1",
  "[::1]",
  "db.localtest.me",
])

function assertLocalTestDatabase(): void {
  const raw = process.env.TEST_DATABASE_URL
  if (!raw)
    throw new Error(
      "TEST_DATABASE_URL is not set; refusing to write the new-organization defaults"
    )
  let hostname: string
  try {
    hostname = new URL(raw).hostname
  } catch {
    throw new Error(
      "TEST_DATABASE_URL is not a valid URL; refusing to write the new-organization defaults"
    )
  }
  if (
    !LOCAL_TEST_DB_HOSTS.has(hostname) &&
    !hostname.endsWith(".localtest.me")
  ) {
    throw new Error(
      `Refusing to write the new-organization defaults: TEST_DATABASE_URL points at non-local host "${hostname}".`,
    )
  }
}

/**
 * Point the platform's new-organization defaults at a plan for the duration of one spec (#1736).
 *
 * The browser suite creates organisations the way a customer does, on the shipped default (Free:
 * inventory and tax). A spec that genuinely needs a module Free does not carry calls this in its
 * own setup, so the file says which plan it exercises and nothing is granted that the spec did not
 * ask for. Call `resetNewOrgDefaults()` in `afterAll` so the next spec starts from the shipped
 * default again.
 *
 * It spawns the server's test-only script, which writes through `writeNewOrgDefaults` - the same
 * function the platform admin service calls - behind the same localhost guard as
 * `enableHrModulesForE2E`. Nothing here is reachable from a deployed build: the script is not
 * imported by the app, and it refuses to run against anything but a local test database.
 */
/**
 * One holder at a time (#1736). The row is platform-wide, so two specs overriding it at once would
 * each get a window the other can observe, and a neighbouring spec could pass by luck. The project
 * config keeps the override specs apart from everything else and CI runs them on one worker; this
 * makes a re-parallelised run fail with a sentence instead of racing quietly.
 */
const OVERRIDE_LOCK = join(tmpdir(), "avuny-e2e-org-defaults.lock")

const holderIsAlive = (pid: number): boolean => {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

async function acquireOverrideLock(): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const handle = await open(OVERRIDE_LOCK, "wx")
      await handle.writeFile(String(process.pid))
      await handle.close()
      return
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error
      const holder = Number(await readFile(OVERRIDE_LOCK, "utf8").catch(() => ""))
      if (holderIsAlive(holder)) {
        throw new Error(
          `Another spec is holding the new-organization defaults override (pid ${holder}). ` +
            "These specs must run one at a time: `playwright test --project=chromium-org-defaults --workers=1`."
        )
      }
      await unlink(OVERRIDE_LOCK).catch(() => {})
    }
  }
  throw new Error("Could not take the new-organization defaults lock.")
}

async function releaseOverrideLock(): Promise<void> {
  const holder = Number(await readFile(OVERRIDE_LOCK, "utf8").catch(() => ""))
  if (holder === process.pid) await unlink(OVERRIDE_LOCK).catch(() => {})
}

type Defaults = {
  defaultPlanCode: string
  trialDays?: number
  defaultAppMode?: string | null
}

/**
 * Writes the row through the server's test-only script. The caller owns the override lock.
 *
 * Split out because `resetNewOrgDefaults` must write without taking the lock: it runs in the same
 * process that took it, so a second `acquireOverrideLock()` would find a live holder - its own pid -
 * and refuse (#1736 review).
 */
async function writeDefaults(defaults: Defaults): Promise<void> {
  try {
    const { stdout, stderr } = await execFileAsync(
      "pnpm",
      [
        "--filter",
        "@avuny/books-server",
        "exec",
        "tsx",
        "src/api/test-support/set-new-org-defaults.ts",
        defaults.defaultPlanCode,
        String(defaults.trialDays ?? 0),
        ...(defaults.defaultAppMode ? [defaults.defaultAppMode] : []),
      ],
      { cwd: REPO_ROOT, timeout: 120_000 },
    )
    if (stdout.trim()) console.log(stdout.trim())
    if (stderr.trim()) console.log(stderr.trim())
  } catch (error) {
    const detail =
      error instanceof Error
        ? (error as Error & { stdout?: string; stderr?: string }).stdout ||
          (error as Error & { stdout?: string; stderr?: string }).stderr ||
          error.message
        : String(error)
    throw new Error(
      `Failed to write the new-organization defaults: ${String(detail).trim()}`,
    )
  }
}

export async function setNewOrgDefaults(defaults: Defaults): Promise<void> {
  assertLocalTestDatabase()
  await acquireOverrideLock()
  await writeDefaults(defaults)
}

/**
 * Put the shipped default back: the plan the catalog flags for new organisations.
 *
 * It writes without acquiring the lock - this process already holds it from `setNewOrgDefaults`, and
 * asking for it again would see its own pid alive and throw - and releases it on the way out.
 */
export async function resetNewOrgDefaults(): Promise<void> {
  try {
    assertLocalTestDatabase()
    await writeDefaults({ defaultPlanCode: "free", trialDays: 0 })
  } finally {
    await releaseOverrideLock()
  }
}

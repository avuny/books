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
      `Refusing to write the new-organization defaults: TEST_DATABASE_URL points at non-local host "${hostname}".`
    )
  }
}

/**
 * Point the platform's new-organization defaults at a plan for the duration of one spec (#1736).
 *
 * The browser suite creates organisations the way a customer does, on the defaults `cli.ts reset`
 * writes - `E2E_NEW_ORG_DEFAULTS`, the `max` plan, because the journeys arrange data through modules
 * Free does not carry. A spec that needs to observe a different plan calls this in its own setup, so
 * the file says which plan it exercises and nothing is granted that the spec did not ask for. Call
 * `resetNewOrgDefaults()` in `afterAll` so the next spec starts from the suite default again.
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

/**
 * Whether this process took the lock (#1736 review, agent-002). The lock file is the truth for other
 * processes; this flag is the truth for this one, so a teardown that never acquired cannot write the
 * platform-wide row on the strength of a comment that says it holds it.
 */
let heldByThisProcess = false

async function acquireOverrideLock(): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const handle = await open(OVERRIDE_LOCK, "wx")
      await handle.writeFile(String(process.pid))
      await handle.close()
      heldByThisProcess = true
      return
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error
      const holder = Number(
        await readFile(OVERRIDE_LOCK, "utf8").catch(() => "")
      )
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
  // Only the process that took the lock removes it, and only once: the flag is what makes a second
  // release a no-op instead of an unlink of someone else's file.
  if (!heldByThisProcess) return
  const holder = Number(await readFile(OVERRIDE_LOCK, "utf8").catch(() => ""))
  if (holder === process.pid) await unlink(OVERRIDE_LOCK).catch(() => {})
  heldByThisProcess = false
}

/** True while this process holds the override. A teardown checks it before resetting (#1736). */
export function holdsOrgDefaultsOverride(): boolean {
  return heldByThisProcess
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
      { cwd: REPO_ROOT, timeout: 120_000 }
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
      `Failed to write the new-organization defaults: ${String(detail).trim()}`
    )
  }
}

export async function setNewOrgDefaults(defaults: Defaults): Promise<void> {
  assertLocalTestDatabase()
  await acquireOverrideLock()
  await writeDefaults(defaults)
}

/**
 * The defaults the browser suite runs on, mirrored from `E2E_NEW_ORG_DEFAULTS` in the server's
 * test-support (`apps/server/src/api/test-support/e2e-defaults.ts`), which `cli.ts reset` writes
 * before any spec starts. Mirrored rather than imported for the same reason `hr-modules.ts` mirrors
 * the local-database hosts: the web app's e2e tree does not import the server's test support, and a
 * cross-app import would be the only one of its kind. `e2e-defaults.test.ts` on the server side is
 * what pins the value; this comment is what points at it.
 */
export const SUITE_DEFAULTS = {
  defaultPlanCode: "max",
  trialDays: 0,
  defaultAppMode: null,
  // The shipped default application (#1785). Written explicitly: the accessor resolves an
  // absent key to this value on read, so omitting it here would make the read-back assertion
  // (#1859) compare against a shape the row never reads as.
  defaultApplicationKey: "general-business",
} as const

/**
 * Put the suite's default back, so the next spec starts where the run started.
 *
 * It restores `SUITE_DEFAULTS`, not the shipped default: the whole suite creates organisations
 * through the real creation path, and the plan it runs on is `max` because the journeys need the
 * modules `max` carries. Resetting to Free would leave every later spec arranging data against a
 * plan that does not include the modules it arranges through.
 *
 * It writes without acquiring the lock - this process already holds it from `setNewOrgDefaults`, and
 * asking for it again would see its own pid alive and throw - and releases it on the way out.
 */
export async function resetNewOrgDefaults(): Promise<void> {
  try {
    // Refuse rather than write blind (#1736 review, agent-002): a process that does not hold the
    // lock may be a worker whose teardown ran while another worker's override is live, and writing
    // the suite defaults there would overwrite that window - the exact thing the lock exists to
    // stop. A spec that resets without having set is a bug in the spec, so it fails loudly.
    if (!heldByThisProcess)
      throw new Error(
        "Refusing to reset the new-organization defaults: this process does not hold the override " +
          "lock, so writing here could overwrite another spec's live override. Call " +
          "setNewOrgDefaults() first, and guard a teardown with holdsOrgDefaultsOverride()."
      )
    assertLocalTestDatabase()
    await writeDefaults(SUITE_DEFAULTS)
  } finally {
    await releaseOverrideLock()
  }
}

/**
 * Read the stored defaults row back through the test-only script's read mode (#1859), which
 * loads it via the accessor the creation path uses. This is what lets a spec assert a reset
 * actually restored the suite default: before it, a wrong `SUITE_DEFAULTS` or a reset that
 * silently no-oped passed every spec while the database sat on a plan nobody intended.
 */
export async function readNewOrgDefaults(): Promise<{
  defaultPlanCode: string
  trialDays: number
  defaultAppMode: string | null
  defaultApplicationKey: string | null
}> {
  assertLocalTestDatabase()
  const { stdout } = await execFileAsync(
    "pnpm",
    [
      "--filter",
      "@avuny/books-server",
      "exec",
      "tsx",
      "src/api/test-support/set-new-org-defaults.ts",
      "--read",
    ],
    { cwd: REPO_ROOT, timeout: 120_000 }
  )
  const line = stdout.trim().split("\n").at(-1) ?? ""
  return JSON.parse(line) as {
    defaultPlanCode: string
    trialDays: number
    defaultAppMode: string | null
    defaultApplicationKey: string | null
  }
}

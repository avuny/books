import { execFile } from "node:child_process"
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
export async function setNewOrgDefaults(defaults: {
  defaultPlanCode: string
  trialDays?: number
  defaultAppMode?: string | null
}): Promise<void> {
  assertLocalTestDatabase()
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

/** Put the shipped default back: the plan the catalog flags for new organisations. */
export async function resetNewOrgDefaults(): Promise<void> {
  await setNewOrgDefaults({ defaultPlanCode: "free", trialDays: 0 })
}

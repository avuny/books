import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { REPO_ROOT } from "./env.ts"

const execFileAsync = promisify(execFile)

// Hosts a test database may live on. `*.localtest.me` resolves to 127.0.0.1
// through public DNS (see packages/db/src/client.ts); the CI e2e job sets
// TEST_DATABASE_URL to postgres://...@db.localtest.me:5432/avuny_test.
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
      "TEST_DATABASE_URL is not set; refusing to enable HR modules",
    )
  let hostname: string
  try {
    hostname = new URL(raw).hostname
  } catch {
    throw new Error(
      "TEST_DATABASE_URL is not a valid URL; refusing to enable HR modules",
    )
  }
  if (
    !LOCAL_TEST_DB_HOSTS.has(hostname) &&
    !hostname.endsWith(".localtest.me")
  ) {
    throw new Error(
      `Refusing to enable HR modules: TEST_DATABASE_URL points at non-local host "${hostname}".`,
    )
  }
}

/**
 * Enables hr_core, hr_attendance, hr_leave, hr_expenses, hr_self_service, hr_recruitment, hr_onboarding, hr_performance, hr_training, hr_reports and accounting
 * for one e2e organization directly in the CI test database, in e2e
 * support code only (Bot-001 decision, #479 comment 7379895270). No new
 * HTTP endpoint, no plan change, nothing in production code: it spawns
 * the server's test-only script
 * `apps/server/src/api/test-support/enable-hr-modules.ts`, which inserts
 * the organization_modules rows and runs the same entitlement recompute
 * the integration tests use (`setModuleOverride` +
 * `recomputeEntitlements`). hr_attendance is enabled too because
 * hr_leave depends on it (PRODUCT_MODULES: hr_leave dependsOn hr_core +
 * hr_attendance); without it the recompute reports hr_leave
 * `blocked_by_dependency` instead of `enabled`. hr_expenses (dependsOn
 * hr_core) and accounting are enabled as well so expense postings have
 * somewhere to go — the server script also seeds accounting's default
 * chart (`enableAccountingForPosting`, the int-test helper), because
 * postings resolve their mapping keys against the chart and a fresh org
 * has none (give/disburse fail 409 HR_ACCOUNT_MAPPING_MISSING
 * otherwise); and it enables `feature.attachments` with the int tests'
 * starter limits, because a fresh org has no plan data and receipt
 * uploads are refused 403 otherwise. The server reads the stored
 * entitlement snapshot fresh on every request (no in-memory cache), so
 * the modules are effective for the API calls that follow in the same
 * journey.
 * hr_self_service (dependsOn hr_core) is enabled as well so the /me
 * home and its profile-change-request writes are effective.
 * hr_recruitment (dependsOn hr_core) is enabled as well so the job
 * openings / applicants journeys are effective (#472).
 * hr_onboarding (dependsOn hr_core) is enabled as well so the
 * checklists / settlements journeys are effective (#473).
 * hr_performance (dependsOn hr_core) is enabled as well so the
 * reviews / goals journeys are effective (#474).
 * hr_training (dependsOn hr_core) is enabled as well so the
 * training / certifications journeys are effective (#475).
 * hr_reports (dependsOn hr_core, soft-depends on hr_attendance,
 * hr_leave and hr_training) is enabled as well so the reports hub
 * and dashboard HR widget journeys are effective (#476).
 *
 * A caller may pass a subset instead — e.g. `["hr_core"]` for a test
 * that needs an org-structure position while hr_recruitment stays
 * disabled — and only those modules are enabled (the script's second
 * argument is the comma-separated list).
 *
 * Refuses to run unless TEST_DATABASE_URL points at localhost or
 * localtest.me (same guard again inside the server script, which also
 * requires a test/e2e database name).
 */
export async function enableHrModulesForE2E(
  orgId: string,
  modules?: string[],
): Promise<void> {
  assertLocalTestDatabase()
  try {
    const { stdout, stderr } = await execFileAsync(
      "pnpm",
      [
        "--filter",
        "@avuny/books-server",
        "exec",
        "tsx",
        "src/api/test-support/enable-hr-modules.ts",
        orgId,
        ...(modules ? [modules.join(",")] : []),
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
      `Failed to enable HR modules for org ${orgId}: ${String(detail).trim()}`,
    )
  }
}

/**
 * Enable just the modules the performance journeys need: hr_core (the
 * employee and org-structure surface hr_performance depends on) and
 * hr_performance itself (#474). The subset goes through the same
 * guarded script as `enableHrModulesForE2E` — the TEST_DATABASE_URL
 * guard above applies unchanged.
 */
export async function enableHrPerformance(orgId: string): Promise<void> {
  await enableHrModulesForE2E(orgId, ["hr_core", "hr_performance"])
}

/**
 * Enable just the modules the training journeys need: hr_core (the
 * employee surface hr_training depends on) and hr_training itself
 * (#475). The subset goes through the same guarded script as
 * `enableHrModulesForE2E` — the TEST_DATABASE_URL guard above
 * applies unchanged.
 */
export async function enableHrTraining(orgId: string): Promise<void> {
  await enableHrModulesForE2E(orgId, ["hr_core", "hr_training"])
}

/**
 * Enable just the modules the reports journeys need: hr_core (the
 * employee / org-structure surface), the soft-dependency sources
 * the six reports read (hr_attendance, hr_leave, hr_training) and
 * hr_reports itself (#476, D-REP-7). The subset goes through the
 * same guarded script as `enableHrModulesForE2E` — the
 * TEST_DATABASE_URL guard above applies unchanged.
 */
export async function enableHrReports(orgId: string): Promise<void> {
  await enableHrModulesForE2E(orgId, [
    "hr_core",
    "hr_attendance",
    "hr_leave",
    "hr_training",
    "hr_reports",
  ])
}

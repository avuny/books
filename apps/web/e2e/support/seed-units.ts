import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { REPO_ROOT } from "./env.ts"

const execFileAsync = promisify(execFile)

/**
 * Bulk-seeds units for one e2e organization directly in the CI test database,
 * in e2e support code only (same pattern as hr-modules.ts, Bot-001 decision,
 * #479 comment 7379895270): it spawns the server's test-only script
 * `apps/server/src/api/test-support/seed-units.ts`, which refuses to run
 * unless TEST_DATABASE_URL points at a local test database. One INSERT per
 * 1,000 rows instead of one POST per row, so a >2,000-row export journey
 * stays fast enough for the e2e shards.
 */
export async function seedUnitsForE2E(
  orgId: string,
  count: number,
  prefix: string
): Promise<void> {
  try {
    const { stdout, stderr } = await execFileAsync(
      "pnpm",
      [
        "--filter",
        "@avuny/books-server",
        "exec",
        "tsx",
        "src/api/test-support/seed-units.ts",
        orgId,
        String(count),
        prefix,
      ],
      { cwd: REPO_ROOT, timeout: 120_000, env: process.env }
    )
    if (stdout.trim()) console.log(stdout.trim())
    if (stderr.trim()) console.error(stderr.trim())
  } catch (e) {
    throw new Error(`Failed to seed units for org ${orgId}: ${String(e)}`)
  }
}

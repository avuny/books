import { execFileSync } from "node:child_process"
import { REPO_ROOT } from "./env.ts"

/**
 * Gives an organization one switchable feature, so Settings → Features can be photographed with a
 * row instead of its empty state (#1708).
 *
 * There is no tenant endpoint that grants a plan feature: entitlements are plan data, and the
 * test database's reference seed does not run the deploy seed's starter-feature backfill, so every
 * organization the harness creates resolves with no `feature.*` entitlement at all. This writes an
 * organization entitlement override through the server's own test-support fixture against the same
 * test database, the way `seedWorkspaceApplication` seeds its data, which keeps the capture script
 * on one API and one identity. Scoped to the organization passed in: no other group's screens
 * change.
 */
export const seedSwitchableFeature = (organizationId: string) => {
  execFileSync(
    "pnpm",
    [
      "--filter",
      "@avuny/books-server",
      "exec",
      "tsx",
      "src/api/test-support/features-e2e-fixture.ts",
      organizationId,
    ],
    { cwd: REPO_ROOT, stdio: "pipe" }
  )
}

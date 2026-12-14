import { execFileSync } from "node:child_process"
import { REPO_ROOT } from "./env.ts"

/**
 * Gives an organization a published business application to render, so the mode workspace screen
 * can be photographed populated rather than as the first-run empty state (#1075).
 *
 * There is no tenant endpoint that assigns an application: assignment lives in the platform
 * server's `organization-assignment.service`. So this writes through the server's own test-support
 * fixture against the same test database, the way `populateDashboardOrg` seeds its data, which
 * keeps the capture script on one API and one identity.
 */
export const seedWorkspaceApplication = (organizationId: string) => {
  execFileSync(
    "pnpm",
    [
      "--filter",
      "@avuny/books-server",
      "exec",
      "tsx",
      "src/api/test-support/workspace-e2e-fixture.ts",
      organizationId,
    ],
    { cwd: REPO_ROOT, stdio: "pipe" }
  )
}

/**
 * A second assigned application for the same organization (#735 item 9).
 *
 * The role editor groups mode rows under their application only when the organization owns more
 * than one, so that state needs a second application to exist before it can be photographed.
 */
export const seedSecondWorkspaceApplication = (organizationId: string) => {
  execFileSync(
    "pnpm",
    [
      "--filter",
      "@avuny/books-server",
      "exec",
      "tsx",
      "src/api/test-support/workspace-e2e-fixture.ts",
      organizationId,
      "--second-application",
    ],
    { cwd: REPO_ROOT, stdio: "pipe" }
  )
}

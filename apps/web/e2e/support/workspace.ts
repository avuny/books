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
export type SeedWorkspaceOptions = {
  /** A second, non-default mode in the primary application (#622 slice 4). */
  secondMode?: boolean
  /** The POS register mode (`pos`) in the primary application (#622 slice 4). */
  posMode?: boolean
}

/**
 * The mode labels the fixture writes, per locale. Specs and captures assert on these rather
 * than on mode keys (the default and second mode keys carry a per-run stamp; only `pos` is
 * stable). Mirrored in `apps/server/src/api/test-support/workspace-e2e-fixture.ts`.
 */
export const WORKSPACE_MODE_LABELS = {
  default: { en: "General Business", ar: "أعمال عامة" },
  second: { en: "Stock Control", ar: "مراقبة المخزون" },
  pos: { en: "Point of Sale", ar: "نقطة البيع" },
} as const

export const seedWorkspaceApplication = (
  organizationId: string,
  options: SeedWorkspaceOptions = {}
) => {
  execFileSync(
    "pnpm",
    [
      "--filter",
      "@avuny/books-server",
      "exec",
      "tsx",
      "src/api/test-support/workspace-e2e-fixture.ts",
      organizationId,
      ...(options.secondMode ? ["--second-mode"] : []),
      ...(options.posMode ? ["--pos-mode"] : []),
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

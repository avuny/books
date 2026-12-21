import { execFileSync } from "node:child_process"
import { REPO_ROOT } from "./env.ts"

/**
 * Gives the capture database one priced, payable currency, so Settings → Billing can be
 * photographed with its currency selector and pay buttons instead of unpriced plans (#1546).
 *
 * There is no tenant endpoint that creates plan prices or payment providers: they are platform
 * data, and the test database's reference seed syncs the system plans with neither. This writes
 * them through the server's own test-support fixture against the same test database, the way
 * `seedSwitchableFeature` seeds its data, which keeps the capture script on one API and one
 * identity.
 */
export const seedBillingCapture = () => {
  execFileSync(
    "pnpm",
    [
      "--filter",
      "@avuny/books-server",
      "exec",
      "tsx",
      "src/api/test-support/billing-e2e-fixture.ts",
    ],
    { cwd: REPO_ROOT, stdio: "pipe" }
  )
}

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

export interface PaidBillingInvoiceSeed {
  invoiceId: string
  number: string
}

/**
 * One **paid** invoice on this organization, with two lines and a succeeded payment, so Settings →
 * Billing renders a row whose Receipt action opens the receipt dialog (#2205).
 *
 * The invoice is written by the same test-support fixture as `seedBillingCapture` above, against the
 * same guarded test database: no tenant endpoint issues an invoice to itself, and a capture cannot
 * pay one through a real gateway. The fixture takes the organization id in its environment and prints
 * the row it created; this reads that line rather than guessing an id.
 */
export const seedPaidBillingInvoice = (
  orgId: string
): PaidBillingInvoiceSeed => {
  const stdout = execFileSync(
    "pnpm",
    [
      "--filter",
      "@avuny/books-server",
      "exec",
      "tsx",
      "src/api/test-support/billing-e2e-fixture.ts",
    ],
    {
      cwd: REPO_ROOT,
      stdio: "pipe",
      env: { ...process.env, CAPTURE_PAID_INVOICE_ORG_ID: orgId },
    }
  ).toString()
  const marker = "billing capture paid invoice: "
  const line = stdout
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith(marker))
    .pop()
  if (!line) {
    throw new Error(
      `billing capture fixture printed no paid invoice line. Output:\n${stdout}`
    )
  }
  const parsed = JSON.parse(line.slice(marker.length)) as PaidBillingInvoiceSeed
  if (!parsed.invoiceId || !parsed.number) {
    throw new Error(`billing capture paid invoice looks wrong: ${line}`)
  }
  return parsed
}

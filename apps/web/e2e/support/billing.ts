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

export interface TrialingBillingSeed {
  subscriptionId: string
  trialEndsAt: string
}

/**
 * This organization's live subscription put into its trial, ending fourteen days out, so Settings ->
 * Billing renders the Trial badge and the trial end date (#2253).
 *
 * The capture organization lands on the e2e default Max plan, active rather than trialing, so the
 * ordinary billing capture photographs neither - the state this PR is about has no picture until the
 * row says trialing. Written by the same test-support fixture as `seedPaidBillingInvoice` above,
 * against the same guarded test database: no tenant endpoint starts a trial on an organization that
 * already has a live subscription. The plan is left as it is; the fixture prints the row it updated
 * and this reads that line rather than guessing an id.
 */
export const seedTrialingBilling = (orgId: string): TrialingBillingSeed => {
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
      env: { ...process.env, CAPTURE_TRIALING_ORG_ID: orgId },
    }
  ).toString()
  const marker = "billing capture trialing subscription: "
  const line = stdout
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith(marker))
    .pop()
  if (!line) {
    throw new Error(
      `billing capture fixture printed no trialing subscription line. Output:\n${stdout}`
    )
  }
  const parsed = JSON.parse(line.slice(marker.length)) as TrialingBillingSeed
  if (
    !parsed.subscriptionId ||
    !parsed.trialEndsAt ||
    Number.isNaN(Date.parse(parsed.trialEndsAt))
  ) {
    throw new Error(
      `billing capture trialing subscription looks wrong: ${line}`
    )
  }
  return parsed
}

export interface SuspendedBillingSeed {
  organizationId: string
  status: string
  subscriptionId: string
}

/**
 * This organization suspended with its trial lapsed, so the shell banner renders the
 * suspended/contact-support sentence with no Renew action (#2268). That is the shape the issue
 * was filed from - a suspended tenant whose trial also ended was told to renew, which does not
 * lift a suspension - and no routed capture could show the fixed sentence until the harness could
 * arrange it: suspension is a platform admin act, so the rows are written by the same
 * test-support fixture as `seedTrialingBilling` above, against the same guarded test database.
 * The fixture prints the rows it updated and this reads that line rather than guessing an id.
 */
export const seedSuspendedBilling = (
  orgId: string
): SuspendedBillingSeed => {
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
      env: { ...process.env, CAPTURE_SUSPENDED_ORG_ID: orgId },
    }
  ).toString()
  const marker = "billing capture suspended organization: "
  const line = stdout
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith(marker))
    .pop()
  if (!line) {
    throw new Error(
      `billing capture fixture printed no suspended organization line. Output:\n${stdout}`
    )
  }
  const parsed = JSON.parse(line.slice(marker.length)) as SuspendedBillingSeed
  if (
    !parsed.organizationId ||
    parsed.status !== "suspended" ||
    !parsed.subscriptionId
  ) {
    throw new Error(`billing capture suspended organization looks wrong: ${line}`)
  }
  return parsed
}

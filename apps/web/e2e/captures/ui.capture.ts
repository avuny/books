import { execFileSync } from "node:child_process"
import { mkdir, readdir, stat, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import {
  chromium,
  expect,
  request as requestFactory,
  test,
} from "@playwright/test"

import {
  acceptInvitation,
  createActiveTestTaxCode,
  createDraftTestTaxCode,
  createOrganization,
  createSignedOffActiveTestTaxCode,
  createTestTaxClass,
  createTestTaxGroup,
  getViewerRoleId,
  inviteMember,
  registerAccount,
  setModule,
  uniqueId,
} from "../support/api.ts"
import {
  seedBillingCapture,
  seedPaidBillingInvoice,
  seedSuspendedBilling,
  seedTrialingBilling,
} from "../support/billing.ts"
import { copyLocale } from "../support/copy.ts"
import { expectDialogContentFits } from "./dialog-fit.ts"
import { seedSwitchableFeature } from "../support/features.ts"
import {
  seedAdjustmentWithDifference,
  seedConfirmedAdjustmentWithDifference,
} from "../support/inventory-adjustment.ts"
import { seedDraftLeaveAndExpense } from "../support/hr-submit.ts"
import { seedPerformanceDialogs } from "../support/performance.ts"
import { seedRoleForDialog } from "../support/role.ts"
import { seedAbandonedPosSale, seedCompletedPosSale } from "../support/pos.ts"
import {
  seedPendingSupplierCreditNote,
  seedPostedPurchaseReturn,
  seedPostedReceipt,
  type PostedPurchaseReturnSeed,
  type PostedReceiptSeed,
} from "../support/purchase.ts"
import { call } from "../support/sales.ts"
import {
  postDraftInvoice,
  seedConfirmedOrder,
  seedDraftInvoice,
  seedPostedCreditNote,
  seedPostedCustomerPayment,
  seedPostedReturnWithOwedInvoice,
  seedTaxedPurchase,
} from "../support/sales.ts"
import {
  seedSecondWorkspaceApplication,
  seedWorkspaceApplication,
  WORKSPACE_MODE_LABELS,
} from "../support/workspace.ts"
import {
  expectCaptureSettled,
  expectScreenRendered,
} from "./assert-rendered.ts"
import { API_URL, REPO_ROOT, WEB_URL, WEB_ROOT } from "../support/env.ts"
import {
  DESKTOP_COMBOS,
  EXTRA_CAPTURES,
  GROUP_SCREENS,
  LOCALES,
  MOBILE_COMBOS,
  SCHEMES,
  SCREENS,
  VIEWPORTS,
  expectedFiles,
  type CaptureScreen,
} from "./capture-list.ts"

/**
 * Screenshots for the UI review rule (2026-12-03, #479): a UI PR does not merge without
 * inspected screenshots in English and Arabic, light and dark, desktop and mobile.
 *
 * These are not assertions, so they live outside `e2e/specs` and run from their own config
 * (`playwright.captures.config.ts`): the e2e shard plan only tracks spec files, and a capture
 * that failed a shard on a slow animation would be a false red.
 *
 * The output directory is uploaded as a CI artifact; link it from the PR.
 */

const OUT = resolve(WEB_ROOT, process.env.CAPTURE_OUT_DIR ?? "captures")

/**
 * A capture waits for a specific element, never for the network to go quiet: a screen that polls
 * never goes idle, and `waitForLoadState("networkidle")` then burns the whole test timeout instead
 * of failing (#1015, `docs/ops/ui-captures.md`).
 */
const READY_TIMEOUT_MS = 60_000
// One interaction in a capture. Playwright's action default is no timeout at all, so a picker that
// never opens hangs the whole group and the log says only "Test timeout"; this names the step.
const STEP_TIMEOUT_MS = 30_000

/**
 * The screens this app owns that a UI PR can change. Add one entry per screen worth reviewing.
 * `path` takes the captured organization, plus a warehouse the harness creates first, because
 * the location list lives under one.
 */

/**
 * Routes this app owns that the artifact deliberately does not photograph, as path prefixes, each
 * with the reason there is no picture. A route that is neither captured above nor listed here is a
 * route nobody decided about: `scripts/capture-coverage.ts` fails the captures job when a pull
 * request adds one, so a new screen announces itself instead of hiding behind images of other pages.
 */
export const NOT_CAPTURED: { prefix: string; reason: string }[] = [
  {
    prefix: "/organization/$orgId/$",
    reason:
      "The #1866 catch-all splat is photographed by the route-no-mode screen in capture-list.ts, which navigates to the real undeclared segment /not-a-mode: a literal $ percent-encodes to %24 and cannot be navigated to, and the coverage guard matches concrete capture paths against route patterns exactly, so the splat pattern needs this entry to account for a picture that does exist.",
  },
  {
    prefix: "/organization/$orgId/hr/training",
    reason:
      "HR training screens are photographed by the hr-training e2e journeys (en + ar screenshot pair per acceptance criterion in the Playwright artifact, performance precedent); the course detail route also needs a seeded course this harness does not create (#475).",
  },
  {
    prefix: "/organization/$orgId/hr/certifications",
    reason:
      "HR certification screens are photographed by the hr-training e2e journeys (en + ar screenshot pair per acceptance criterion in the Playwright artifact, performance precedent); the certification detail route also needs a seeded certification this harness does not create (#475).",
  },
  {
    prefix: "/organization/$orgId/hr/reports",
    reason:
      "HR reports screens are photographed by the hr-reports e2e journeys (en + ar screenshot pair per acceptance criterion in the Playwright artifact, training precedent); the hub also needs seeded employees, attendance, leave and training data this harness does not create (#476).",
  },
]

/**
 * Files under `apps/web/src` that render a screen the artifact deliberately does not photograph,
 * each with the reason there is no picture (#1385). The surface-side twin of `NOT_CAPTURED`: a
 * changed file in a module that already declares `covers` globs is a failure unless an entry covers
 * it or a `glob` here says why not, so the decision is written down once instead of remembered.
 */
export const UNPHOTOGRAPHED: { glob: string; reason: string }[] = [
  {
    glob: "features/pos-sale-module/cart.ts",
    reason:
      "not a surface: the cart is arithmetic, not a component. Listed here so the twin check has a worked example of a file that sits beside captured screens and renders nothing.",
  },
  {
    glob: "features/pos-sale-module/park-dialog.tsx",
    reason:
      "the park/preserve/cancel choice only exists while a non-empty cart is being left (#624 criterion 3), so no routed path reaches it and the capture harness has no seeded parked cart to open it on. A change here needs a named visual check that is not the artifact - a rendered assertion on the dialog's three choices in the pos-sale journey, or a manual check stated in the review record - until a capture lands. Writing that capture is the follow-up: it needs a seeded non-empty cart plus the leave action, which is the shape posSaleCancelConfirm already uses.",
  },
  {
    glob: "features/branch-context-module/components/branch-history*.tsx",
    reason:
      "the #665 slice 6 branch audit/history seam is deliberately unmounted: no route renders it yet, so there is no screen to photograph. The slice that mounts it in Settings must add a capture entry for that screen and remove this exemption.",
  },
  {
    glob: "features/branch-context-module/components/branch-settings-actions*.tsx",
    reason:
      "the #665 slice 5 branch lifecycle/assignment actions seam is deliberately unmounted: no route renders it yet, so there is no screen to photograph. The slice that mounts it in Settings must add a capture entry for that screen and remove this exemption.",
  },
]

/**
 * One capture test per group of screens (#1291). The set used to be a single test, so a slow
 * screen could eat the whole budget and leave an artifact with its last images missing and
 * nothing saying so (run 48634090536: 13.6 MB against 15.2 MB, every screen through the
 * adjustment dialogs captured, the rest lost to the timeout). Each group now arranges its own
 * account and organization and carries its own budget, so one slow group costs that group and
 * names itself in the run instead of taking the rest of the set with it.
 *
 * Image names and the `after/` layout are unchanged: the artifact index does not care how
 * many tests produced the files. The set is current-head only (#1319); there is no before set.
 */
type Shot = {
  file: string
  screen: string
  locale: string
  scheme: string
  viewport: string
  bytes: number
}

/**
 * Collected across the tests in this file. One worker by design (see playwright.captures.config.ts),
 * so the tests run in order in one process and the last one writes the index for whatever landed.
 */
const shots: Shot[] = []

/**
 * The tenant matrix runs sharded in CI (#1963): four runners each take a slice of the group
 * tests (`--shard=i/4 --fully-parallel`) and a final job merges the partial artifacts into the
 * one `ui-captures-tenant-app` artifact. A shard cannot write the index - it only holds its
 * own slice, and the index test itself lands in one shard - so each shard leaves a
 * `shots.json` fragment (its shots plus the full expected set) beside its images, rewritten
 * after every group so a group that dies still leaves the fragment for what it took.
 * `.github/scripts/capture-merge.mjs` reads the fragments and writes the index on the merged
 * set. Unset (a local run), the index test below behaves as before.
 */
const CAPTURE_SHARD = process.env.CAPTURE_SHARD || undefined

// Per-group timing (#1963): the job used to run tens of minutes with no intermediate output,
// so a slow group and a hung group read the same from outside and the job was called a stall.
// Every group now names its start and its wall time; captureScreens times each combination
// inside the routed-screen groups.
const groupStartedAt = new Map<string, number>()
test.beforeEach(async ({ browserName }, testInfo) => {
  void browserName // Playwright requires a destructuring pattern; no fixture is needed, and an empty pattern would raise the lint budget (#1841)
  groupStartedAt.set(testInfo.title, Date.now())
  process.stdout.write(
    `capture group start: ${testInfo.title}${CAPTURE_SHARD ? ` (shard ${CAPTURE_SHARD})` : ""}\n`
  )
})
test.afterEach(async ({ browserName }, testInfo) => {
  void browserName
  const startedAt = groupStartedAt.get(testInfo.title)
  if (startedAt) {
    process.stdout.write(
      `capture group done: ${testInfo.title} in ${((Date.now() - startedAt) / 1000).toFixed(1)}s (${testInfo.status})\n`
    )
  }
  if (CAPTURE_SHARD) {
    await mkdir(OUT, { recursive: true })
    await writeFile(
      resolve(OUT, "shots.json"),
      JSON.stringify({ shard: CAPTURE_SHARD, expectedFiles, shots }, null, 2),
      "utf8"
    )
  }
})

/** One group's budget. Five groups stay inside the job's 45 minutes even if every one of them hangs. */
const GROUP_TIMEOUT_MS = 8 * 60_000

type Base = Awaited<ReturnType<typeof arrangeBase>>
type Inventory = Awaited<ReturnType<typeof arrangeInventory>>

/**
 * The browser context locale for a combination (#1756). It follows the interface language
 * unless the combination names a browser locale of its own - the locale probe runs an Arabic
 * interface in an English browser, because a context that matches the interface makes a
 * runtime-locale formatter bug render correctly and the frame prove nothing.
 */
function browserContextLocale(locale: string, browserLocale?: string): string {
  return browserLocale ?? (locale === "ar" ? "ar" : "en-US")
}

async function arrangeBase() {
  await mkdir(OUT, { recursive: true })

  // Arrange through the real API: a fresh account, then an organization it owns.
  const api = await requestFactory.newContext({ baseURL: API_URL })
  const account = await registerAccount(api)
  const organization = await createOrganization(api, account)
  // The location list lives under a warehouse; one has to exist before its screen renders.
  const created = await api.post(
    `${API_URL}/api/warehouse/organizations/${organization.id}/warehouses`,
    {
      data: {
        code: "CAP-WH",
        name: "Capture Warehouse",
        createDefaultLocation: true,
      },
      headers: { authorization: `Bearer ${account.accessToken}` },
    }
  )
  if (!created.ok()) {
    throw new Error(
      `capture warehouse: ${created.status()} ${await created.text()}`
    )
  }
  // The response envelope is { success, data }: the id lives under `data`, and reading it off the
  // root yields undefined, which builds a URL of `/warehouses/undefined/locations` and photographs
  // a screen asking the API for a warehouse that cannot exist (#1195 was exactly that).
  const { data: warehouse } = (await created.json()) as { data: { id: string } }
  const warehouseId = warehouse.id
  if (!/^[0-9a-f-]{36}$/.test(warehouseId)) {
    throw new Error(`capture warehouse id looks wrong: ${warehouseId}`)
  }

  const populated = await createOrganization(api, account)
  seedWorkspaceApplication(populated.id)
  // #1128: the five sales-document lists were photographed on an organization holding no
  // documents, so every frame was an empty state and a change to their card landed on a picture
  // that could not show whether it worked. A third organization carries the seeded documents;
  // the first one stays empty for the screens that photograph an empty state on purpose.
  const salesDocuments = await createOrganization(api, account)

  return { api, account, organization, populated, salesDocuments, warehouseId }
}

async function arrangeInventory(base: Base) {
  const { api, account, organization } = base
  // #1135 is a display bug on a screen this artifact never photographed: the adjustment details
  // page printed ids where the API already sends names, and the list row printed an ISO instant
  // where a date belongs. Seeded through the real API, in draft, the same way the module's own
  // specs arrange it, so the capture is of a record that exists rather than an empty state. The
  // record is a draft, so "Confirmed by" is legitimately empty in the picture.
  const adjustment = await seedAdjustmentWithDifference(
    api,
    account,
    organization.id
  )
  // #1198: the draft record above shows the "Pending confirmation" fallback, because an unposted
  // adjustment has no movement to name. The label this change adds only exists after posting, so a
  // second record is confirmed through the API and its details screen is captured beside the draft
  // one, which stays as it is for #1135/#955.
  const confirmed = await seedConfirmedAdjustmentWithDifference(
    api,
    account,
    organization.id
  )
  return { adjustment, confirmed }
}

async function arrangeDashboard(base: Base) {
  const { api, account, populated } = base
  // The dashboard for the two roles a money figure decides (#1224). The harness registers a fresh
  // owner and has never invited anybody, so no artifact could show the role the fix is for: the
  // money tiles and the Recent activity Amount column hid from a Viewer while the same screen still
  // printed $400.00 twice. This seeds a posted invoice on the populated organization so there is a
  // figure to withhold, invites a real Viewer with the system role, and photographs the same
  // dashboard as both roles - the owner's pictures are the control that the figure is there at all,
  // and the viewer's are the evidence that it does not reach the role without read_financial.
  //
  // Two invoices, not one, because the screen has two widgets that carry a figure. Recent activity
  // reads the posted invoice. To do reads only what is past its due date, so an invoice left on the
  // payment term fills nothing and the To do widget photographs empty in both roles - which proves
  // nothing about the widget either way. The second invoice is therefore due in the past.
  execFileSync(
    "pnpm",
    [
      "--filter",
      "@avuny/books-server",
      "exec",
      "tsx",
      "src/api/test-support/dashboard-e2e-fixture.ts",
      populated.id,
    ],
    { cwd: REPO_ROOT, stdio: "pipe" }
  )
  const moneyInvoice = await seedDraftInvoice(api, account, populated.id)
  const posted = await api.post(
    `${API_URL}/api/salesInvoice/organizations/${populated.id}/sales-invoices/${moneyInvoice.invoiceId}/post`,
    {
      headers: { authorization: `Bearer ${account.accessToken}` },
      data: {},
    }
  )
  if (!posted.ok()) {
    throw new Error(
      `capture invoice post: ${posted.status()} ${await posted.text()}`
    )
  }
  // Invoiced 40 days ago and due 20 days ago: a real overdue receivable, and the due date still
  // falls after the invoice date so nothing about the row is nonsense to the person reading the shot.
  const dayMs = 24 * 60 * 60 * 1000
  const iso = (msAgo: number) =>
    new Date(Date.now() - msAgo * dayMs).toISOString().slice(0, 10)
  const overdueInvoiceDate = iso(40)
  const overdueDueDate = iso(20)
  const overdueInvoice = await seedDraftInvoice(api, account, populated.id, {
    invoiceDate: overdueInvoiceDate,
    dueDate: overdueDueDate,
  })
  const overduePosted = await api.post(
    `${API_URL}/api/salesInvoice/organizations/${populated.id}/sales-invoices/${overdueInvoice.invoiceId}/post`,
    {
      headers: { authorization: `Bearer ${account.accessToken}` },
      data: {},
    }
  )
  if (!overduePosted.ok()) {
    throw new Error(
      `capture overdue invoice post: ${overduePosted.status()} ${await overduePosted.text()}`
    )
  }
  console.log(
    `seeded an overdue posted invoice (invoiced ${overdueInvoiceDate}, due ${overdueDueDate}) for the To do widget`
  )
  const { viewer } = await arrangeViewer(base)

  return { viewer }
}

/**
 * A viewer of the populated organization: a fresh account invited with the Viewer role and then
 * accepting (#1704). Split out of `arrangeDashboard` so a group that only needs the viewer does not
 * also seed the dashboard's overdue invoice.
 */
async function arrangeViewer(base: Base) {
  const { api, account, populated } = base
  const viewerRoleId = await getViewerRoleId(api, account, populated.id)
  const viewerIdentifier = `e2e-viewer-${uniqueId()}@example.com`
  // The invitee has to exist before the invitation: an invitation is targeted at the invitee's
  // user id, so inviting an address nobody has registered yet and then accepting it answers
  // 404 ORGANIZATION_INVITATION_NOT_FOUND (run 48504917557 failed exactly there).
  const viewer = await registerAccount(api, viewerIdentifier)
  const invitation = await inviteMember(
    api,
    account,
    populated.id,
    viewerIdentifier,
    viewerRoleId
  )
  await acceptInvitation(api, viewer, invitation.id)
  return { viewer }
}

/**
 * The five sales-document lists (#1128). Photographed on the seeded organization: a list with no
 * rows renders an empty state, which is the one picture that cannot show whether its card works.
 */
const SALES_DOCUMENT_SCREENS = [
  "sales-invoices",
  "sales-orders",
  "sales-credit-notes",
  "customer-payments",
  "purchase-orders",
] as const

/**
 * The rows those five lists need, seeded through the real API on their own organization (#1128).
 *
 * One posted invoice (which also gives the sales-orders list a confirmed order to show), one posted
 * credit note, one posted customer payment, and one confirmed purchase order. Each of the credit
 * note and the payment seeds its own posted invoice, because neither document exists without one
 * to point at.
 *
 * Order matters, and the taxed purchase goes last: `seedTaxedPurchase` creates the organization's
 * tax codes, and from then on a sales order line with no tax class is refused with
 * TAX_CLASS_UNRESOLVED (422). Every sales-document seed above creates a sales order with no tax
 * class, so they all have to run before the organization gains tax configuration - run 51834669325
 * shard 2 failed on exactly that when the purchase was seeded first.
 */
async function arrangeSalesDocuments(base: Base) {
  const { api, account, salesDocuments } = base
  // Real names and real delivery dates, because a frame is judged on what it shows: a hashed party
  // name has no word shapes to wrap or clip, and an empty delivery column leaves the field untested
  // in the picture that outlives the run. One name is deliberately long enough to have to break.
  const inDays = (days: number) =>
    new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
  const draft = await seedDraftInvoice(api, account, salesDocuments.id, {
    partyName: "Cairo Textiles Import Co.",
    requestedDeliveryDate: inDays(5),
  })
  const invoiceNumber = await postDraftInvoice(
    api,
    account,
    salesDocuments.id,
    draft.invoiceId
  )
  const creditNote = await seedPostedCreditNote(
    api,
    account,
    salesDocuments.id,
    {
      partyName: "Nile Delta Trading & Distribution Company",
      requestedDeliveryDate: inDays(12),
      reason: "Goods returned damaged",
    }
  )
  const payment = await seedPostedCustomerPayment(
    api,
    account,
    salesDocuments.id,
    { partyName: "Amina Hassan", requestedDeliveryDate: inDays(2) }
  )
  const purchase = await seedTaxedPurchase(api, account, salesDocuments.id, {
    confirm: true,
    vendorName: "Delta Paper & Packaging Supplies",
  })
  return { invoiceNumber, creditNote, payment, purchase }
}

function buildScreens(
  base: Base,
  inventory: Inventory | null,
  slugs: readonly string[]
): CaptureScreen[] {
  const selected = SCREENS.filter((screen) => slugs.includes(screen.slug)).map(
    (screen): CaptureScreen =>
      (SALES_DOCUMENT_SCREENS as readonly string[]).includes(screen.slug)
        ? { ...screen, orgId: base.salesDocuments.id }
        : screen.slug === "workspace" ||
            screen.slug === "application" ||
            // #218 gap 3: the populated dashboard is the same screen on the organization that has data.
            screen.slug === "dashboard-populated"
          ? { ...screen, orgId: base.populated.id }
          : screen
  )
  // #1435: the assigned state is shot on the populated organization above; this is the fresh one,
  // where the same screen has nothing to show and says so.
  const withApplicationStates = slugs.includes("application")
    ? [
        ...selected,
        {
          slug: EXTRA_CAPTURES.applicationNotAssigned.screen,
          path: () => `/organization/${base.organization.id}/settings/application`,
          ready: "h1",
        },
      ]
    : selected
  if (!inventory) return withApplicationStates
  return [
    ...withApplicationStates,
    {
      slug: EXTRA_CAPTURES.inventoryAdjustmentDetails.screen,
      path: () =>
        `/organization/${base.organization.id}/inventory-adjustments/${inventory.adjustment.adjustmentId}`,
      ready: "h1",
    },
    {
      slug: EXTRA_CAPTURES.inventoryAdjustmentDetailsConfirmed.screen,
      path: () =>
        `/organization/${base.organization.id}/inventory-adjustments/${inventory.confirmed.adjustmentId}`,
      ready: "h1",
    },
  ]
}

async function captureScreens(
  browser: import("@playwright/test").Browser,
  base: Base,
  screens: CaptureScreen[]
) {
  const { account, organization, warehouseId } = base
  for (const locale of LOCALES) {
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          // Animations off: a capture has to be the same image twice in a row.
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        // Same key the app's tokenStorage uses (apps/web/src/mutator/auth/token-storage.ts),
        // and the key i18next-browser-languagedetector reads for the language.
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )

        const page = await context.newPage()
        for (const screen of screens) {
          const shotStartedAt = Date.now()
          const target = screen.path({
            orgId: screen.orgId ?? organization.id,
            warehouseId,
          })
          await page.goto(`${WEB_URL}${target}`, { waitUntil: "load" })
          // A specific element, never the network going quiet (see READY_TIMEOUT_MS above).
          await page
            .locator(screen.ready)
            .first()
            .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
          await expectScreenRendered(page, screen.slug, target)
          // The heading alone races the sidebar and async page bodies (#1157): wait for the
          // sidebar-settled marker and for every loading skeleton to clear before shooting.
          await expectCaptureSettled(page, screen.slug, READY_TIMEOUT_MS)
          // One frame of settle for fonts and the reduced-motion transitions to land.
          await page.waitForTimeout(400)
          // See the back-office capture: a sticky header would otherwise be stitched into the
          // middle of a full-page shot.
          await page.addStyleTag({
            content: ".sticky { position: static !important; }",
          })
          const file = `${locale}-${scheme}-${viewportName}-${screen.slug}.png`
          await page.screenshot({ path: resolve(OUT, file), fullPage: true })
          const { size } = await stat(resolve(OUT, file))
          shots.push({
            file,
            screen: screen.slug,
            locale,
            scheme,
            viewport: viewportName,
            bytes: size,
          })
          // The CI log is where a screen that silently rendered nothing shows up.
          console.log(
            `captured ${locale} ${scheme} ${viewportName} ${screen.slug} (${size} bytes) in ${Date.now() - shotStartedAt}ms`
          )
        }
        await context.close()
      }
    }
  }
}

async function captureAdjustmentDialog(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { account, organization } = base
  // The adjustment dialog is where the counted quantity field lives, and #1190 changes what that
  // field does and what it is called, so the list and details captures above cannot show it. Opened
  // the way an operator opens it, from the list, in every locale, scheme and viewport the review
  // rule asks for, and scrolled to the field itself so a narrow screen photographs the label rather
  // than the top of the dialog.
  for (const locale of LOCALES) {
    const copyFor = copyLocale("inventory-adjustment", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/inventory-adjustments`,
          { waitUntil: "load" }
        )
        await page
          .getByRole("button", { name: copyFor("list.newButton") })
          .click()
        const dialog = page.getByRole("dialog")
        await expect(dialog).toBeVisible({ timeout: READY_TIMEOUT_MS })
        // Wait for the field this pull request relabels, by its own copy, so a run that renders the
        // dialog without it fails instead of saving a picture of an empty form.
        const countedLabel = dialog
          .getByText(copyFor("fields.countedQuantity"), { exact: false })
          .first()
        await expect(countedLabel).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await countedLabel.scrollIntoViewIfNeeded()
        await page.waitForTimeout(400)
        const file = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.inventoryAdjustmentDialog.screen}.png`
        await page.screenshot({ path: resolve(OUT, file) })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: EXTRA_CAPTURES.inventoryAdjustmentDialog.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} inventory-adjustment-dialog (${size} bytes)`
        )
        await context.close()
      }
    }
  }
}

/**
 * #1756: the locale probe - the adjustments list with an Arabic interface in an English browser.
 *
 * Every other Arabic frame runs in an Arabic browser context, so a formatter that omits its
 * locale argument renders Arabic anyway and the picture passes on unfixed code; #1262's
 * before/after pair showed the identical date for exactly that reason. This capture keeps the
 * runtime locale English, asserts that it is English (a probe that silently regressed to an
 * Arabic context would prove nothing), and asserts the seeded adjustment's date renders in
 * the interface language and not in the runtime one. The frame is then proof a reviewer can
 * read, not a picture they have to trust.
 */
async function captureLocaleProbe(
  browser: import("@playwright/test").Browser,
  base: Base,
  inventory: Inventory
) {
  const { account, organization, api } = base
  const screen = EXTRA_CAPTURES.inventoryAdjustmentsLocaleProbe.screen
  // The date the list must render, read back from the API rather than assumed from the seed,
  // so a run that straddles midnight asserts against the record's own date.
  const adjustment = await call<{ date: string }>(
    api,
    account,
    "GET",
    `/inventoryAdjustment/organizations/${organization.id}/inventory-adjustments/${inventory.adjustment.adjustmentId}`
  )
  for (const combo of EXTRA_CAPTURES.inventoryAdjustmentsLocaleProbe.combos) {
    const context = await browser.newContext({
      viewport: VIEWPORTS[combo.viewport],
      colorScheme: combo.scheme,
      reducedMotion: "reduce",
      locale: browserContextLocale(combo.locale, combo.browserLocale),
    })
    await context.addInitScript(
      ({ token, lng }) => {
        localStorage.setItem("accessToken", token)
        localStorage.setItem("i18nextLng", lng)
      },
      { token: account.accessToken, lng: combo.locale }
    )
    const page = await context.newPage()
    const target = `/organization/${organization.id}/inventory-adjustments`
    await page.goto(`${WEB_URL}${target}`, { waitUntil: "load" })
    await page
      .locator("h1")
      .first()
      .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
    await expectScreenRendered(page, screen, target)
    await expectCaptureSettled(page, screen, READY_TIMEOUT_MS)

    // The probe's own precondition: the runtime locale really is the browser locale the
    // combination names, not the interface language. Computed in the page, where the
    // formatters run, with the same options `formatDateOnly` uses.
    const { runtimeLocale, interfaceText, runtimeText } = await page.evaluate(
      (date) => {
        const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date)
        if (!match) throw new Error(`unreadable adjustment date: ${date}`)
        const [, year, month, day] = match as unknown as [
          string,
          string,
          string,
          string,
        ]
        const instant = new Date(
          Date.UTC(Number(year), Number(month) - 1, Number(day))
        )
        const options: Intl.DateTimeFormatOptions = {
          timeZone: "UTC",
          dateStyle: "medium",
        }
        return {
          runtimeLocale: new Intl.DateTimeFormat().resolvedOptions().locale,
          interfaceText: new Intl.DateTimeFormat("ar", options).format(instant),
          runtimeText: new Intl.DateTimeFormat("en-US", options).format(instant),
        }
      },
      adjustment.date
    )
    expect(runtimeLocale.startsWith("en")).toBe(true)
    // If the two renderings ever coincide, the probe proves nothing and must say so loudly
    // rather than photograph a coincidence.
    expect(interfaceText).not.toBe(runtimeText)
    // The seeded adjustment's row carries the interface-language date...
    const row = page.locator("tr", { hasText: interfaceText }).first()
    await expect(row).toBeVisible({ timeout: READY_TIMEOUT_MS })
    // ...and no row carries the runtime-locale rendering of the same date.
    await expect(
      page.locator("tr", { hasText: runtimeText })
    ).toHaveCount(0)

    await page.waitForTimeout(400)
    await page.addStyleTag({
      content: ".sticky { position: static !important; }",
    })
    const file = `${combo.locale}-${combo.scheme}-${combo.viewport}-${screen}.png`
    await page.screenshot({ path: resolve(OUT, file), fullPage: true })
    const { size } = await stat(resolve(OUT, file))
    shots.push({
      file,
      screen,
      locale: combo.locale,
      scheme: combo.scheme,
      viewport: combo.viewport,
      bytes: size,
    })
    console.log(
      `captured ${combo.locale} ${combo.scheme} ${combo.viewport} ${screen} (${size} bytes, runtime locale ${runtimeLocale}, date ${interfaceText})`
    )
    await context.close()
  }
}

/**
 * #1519 (P4): the shared calculator on the counted-quantity field of the real adjustment form.
 *
 * Two pictures per combo: the calculator open with an expression in it, and the field after Apply.
 * The second one is asserted, not assumed - the run fails unless the input holds the result the
 * calculator previewed - so the artifact cannot show a control that renders but writes nothing.
 *
 * The row has to have an item before its fields accept input: `LineItems` disables every custom
 * field until an item is chosen (#1523 first run: the trigger resolved, with the right accessible
 * name, and never became enabled). So this walks the same warehouse and item pickers the batch
 * footer does, then clears the seeded "0" before keying, so the expression in the picture is the
 * one the assertions name.
 *
 * One locale and one viewport per call, so a stuck combo costs two schemes rather than every image
 * in the set. Every action carries its own timeout and every step logs before it runs.
 */
async function captureAdjustmentCalculator(
  browser: import("@playwright/test").Browser,
  base: Base,
  inventory: Inventory,
  target: { locale: (typeof LOCALES)[number]; viewportName: string }
) {
  const { account, organization } = base
  const { itemName, warehouseName } = inventory.adjustment
  const { locale, viewportName } = target
  const viewport = VIEWPORTS[viewportName as keyof typeof VIEWPORTS]
  const copyFor = copyLocale("inventory-adjustment", locale)
  const step = STEP_TIMEOUT_MS

  for (const scheme of SCHEMES) {
    const log = (message: string) =>
      console.log(`[calculator ${locale} ${scheme} ${viewportName}] ${message}`)

    const context = await browser.newContext({
      viewport,
      colorScheme: scheme,
      reducedMotion: "reduce",
      locale: browserContextLocale(locale),
    })
    await context.addInitScript(
      ({ token, lng }) => {
        localStorage.setItem("accessToken", token)
        localStorage.setItem("i18nextLng", lng)
      },
      { token: account.accessToken, lng: locale }
    )
    const page = await context.newPage()
    log("open the adjustments list")
    await page.goto(
      `${WEB_URL}/organization/${organization.id}/inventory-adjustments`,
      { waitUntil: "load", timeout: step }
    )
    await page
      .getByRole("button", { name: copyFor("list.newButton") })
      .click({ timeout: step })
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible({ timeout: step })

    log("pick the warehouse")
    const warehouseSelect = dialog.locator('[id="warehouseId"]')
    await warehouseSelect.click({ timeout: step })
    await page
      .getByRole("option", { name: warehouseName })
      .first()
      .click({ timeout: step })
    await expect(warehouseSelect).toContainText(warehouseName, {
      timeout: step,
    })

    log("pick the item, which enables the row")
    const itemSearch = dialog.getByRole("combobox", {
      name: copyFor("fields.item"),
    })
    await itemSearch.click({ timeout: step })
    await itemSearch.fill(itemName, { timeout: step })
    await page
      .getByRole("option", { name: itemName })
      .first()
      .click({ timeout: step })

    log("open the calculator from the field trigger")
    // The line renders twice, once for the desktop row and once for the phone card, so the same
    // field and its trigger exist in the DOM twice and only one of them is on screen (#1523:
    // "getByRole('button', { name: 'Calculator' }) resolved to 2 elements").
    const trigger = page
      .getByRole("button", { name: copyFor("calculator.title") })
      .filter({ visible: true })
      .first()
    await expect(trigger).toBeEnabled({ timeout: step })
    await trigger.click({ timeout: step })
    const panel = page
      .getByRole("group", { name: copyFor("calculator.title") })
      .filter({ visible: true })
      .first()
    await expect(panel).toBeVisible({ timeout: step })
    const expression = panel.getByRole("textbox", {
      name: copyFor("calculator.expressionLabel"),
    })
    await expect(expression).toBeVisible({ timeout: step })

    // No Clear: the field seeds 0 and the first digit must replace it, so keying 12*3 straight
    // into the seeded zero is also the assertion that 05 cannot happen (#1529).
    log("key 12*3 into the seeded zero")
    for (const digit of ["1", "2"]) {
      await panel
        .getByRole("button", { name: digit, exact: true })
        .click({ timeout: step })
    }
    await panel
      .getByRole("button", { name: copyFor("calculator.keys.multiply") })
      .click({ timeout: step })
    await panel
      .getByRole("button", { name: "3", exact: true })
      .click({ timeout: step })

    await expect(expression).toHaveText("12*3", { timeout: step })
    // No raw translation key may reach a user, whatever the build did (#1529).
    await expect(panel).not.toContainText("calculator.", { timeout: step })
    await expect(
      panel.getByRole("status", { name: copyFor("calculator.resultLabel") })
    ).toHaveText("36", { timeout: step })
    await page.waitForTimeout(400)

    log("shoot the open calculator")
    const openFile = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.inventoryAdjustmentCalculator.screen}.png`
    await page.screenshot({
      path: resolve(OUT, openFile),
      timeout: step,
      animations: "disabled",
    })
    const openSize = (await stat(resolve(OUT, openFile))).size
    shots.push({
      file: openFile,
      screen: EXTRA_CAPTURES.inventoryAdjustmentCalculator.screen,
      locale,
      scheme,
      viewport: viewportName,
      bytes: openSize,
    })

    log("apply and shoot the field")
    await panel
      .getByRole("button", { name: copyFor("calculator.apply") })
      .click({ timeout: step })
    const countedInput = page
      .locator('input[id="lines.0.countedQuantity"]')
      .filter({ visible: true })
      .first()
    await expect(countedInput).toHaveValue("36", { timeout: step })
    await page.waitForTimeout(200)

    const appliedFile = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.inventoryAdjustmentCalculatorApplied.screen}.png`
    await page.screenshot({
      path: resolve(OUT, appliedFile),
      timeout: step,
      animations: "disabled",
    })
    const appliedSize = (await stat(resolve(OUT, appliedFile))).size
    shots.push({
      file: appliedFile,
      screen: EXTRA_CAPTURES.inventoryAdjustmentCalculatorApplied.screen,
      locale,
      scheme,
      viewport: viewportName,
      bytes: appliedSize,
    })
    log(`captured (${openSize} / ${appliedSize} bytes)`)
    await context.close()
  }
}

/**
 * #1261: the row footer with a batch-tracked item chosen and no batch picked.
 *
 * The dialog capture above photographs the empty form, where `stockSnapshots` is empty and the
 * footer can only render the plain "System quantity" label. #1258 (#994) added the relabelled
 * figure for a `batchRequired` snapshot and the hint beside it, with unit coverage and no pixels
 * anywhere in the artifact. This picks the seeded warehouse, item and bin and photographs the
 * footer, so the artifact carries both states and a reviewer can see the difference the label is
 * for.
 *
 * Its own group, not a second shot inside the operations group: #1291 split the set so one slow
 * screen cannot cost the rest, and the first attempt at this ran the operations group into its
 * eight-minute budget and took fifteen images down with it.
 *
 * Every action carries a timeout. Playwright's default is none, so a picker that never opens hangs
 * until the group dies and says nothing; a step timeout names the step in the log instead.
 */
async function captureAdjustmentBatchFooter(
  browser: import("@playwright/test").Browser,
  base: Base,
  inventory: Inventory
) {
  const { account, organization } = base
  const { itemName, warehouseName, onHandQuantity } = inventory.adjustment
  const step = STEP_TIMEOUT_MS
  for (const locale of LOCALES) {
    const copyFor = copyLocale("inventory-adjustment", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const where = `${locale} ${scheme} ${viewportName}`
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/inventory-adjustments`,
          { waitUntil: "load" }
        )
        await page
          .getByRole("button", { name: copyFor("list.newButton") })
          .click({ timeout: step })
        const dialog = page.getByRole("dialog")
        await expect(dialog).toBeVisible({ timeout: step })

        // The warehouse first: the location list and the stock snapshot both follow from it, and
        // the form's default is the organization's first warehouse, which does not hold this
        // item's stock.
        console.log(`batch footer ${where}: warehouse`)
        const warehouseSelect = dialog.locator('[id="warehouseId"]')
        await warehouseSelect.click({ timeout: step })
        await page
          .getByRole("option", { name: warehouseName })
          .first()
          .click({ timeout: step })
        // Prove the picker took it before anything else depends on the warehouse: the location list
        // and the stock snapshot both follow from it, and a click that lands on the wrong option
        // would otherwise only show up as a location total of zero.
        await expect(warehouseSelect).toContainText(warehouseName, {
          timeout: step,
        })

        // The item picker is an async combobox: typed into, then chosen from a list portaled to
        // the document body, so the option is not inside the dialog element.
        console.log(`batch footer ${where}: item`)
        const itemSearch = dialog.getByRole("combobox", {
          name: copyFor("fields.item"),
        })
        await itemSearch.click({ timeout: step })
        await itemSearch.fill(itemName, { timeout: step })
        await page
          .getByRole("option", { name: itemName })
          .first()
          .click({ timeout: step })

        // No location picker step: choosing the item makes the form select that warehouse's first
        // stockable bin and ask the API for its snapshot, which is the bin the seed put the stock
        // in. The first attempt clicked the location picker and waited 30s for an option named
        // "Main" that never appeared; the footer's own figure is the better proof, so the assert
        // below is what holds this claim rather than a picker walk.
        console.log(`batch footer ${where}: footer`)
        const footer = dialog
          .getByText(copyFor("fields.systemQuantityLocationTotal"), {
            exact: false,
          })
          .first()
        await expect(footer).toBeVisible({ timeout: step })
        await expect(footer).toContainText("50.0000", { timeout: step })
        const batchHint = dialog
          .getByText(copyFor("fields.batchRequired"), { exact: false })
          .first()
        await expect(batchHint).toBeVisible({ timeout: step })
        await batchHint.scrollIntoViewIfNeeded({ timeout: step })
        await page.waitForTimeout(400)

        const file = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.inventoryAdjustmentDialogBatchRequired.screen}.png`
        await page.screenshot({ path: resolve(OUT, file) })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: EXTRA_CAPTURES.inventoryAdjustmentDialogBatchRequired.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} inventory-adjustment-dialog-batch-required (${size} bytes, location total ${onHandQuantity})`
        )
        await context.close()
      }
    }
  }
}

/**
 * #1614: the item page's Batches tab, and the create-batch dialog opened from it.
 *
 * The item detail page had no entry in `capture-list.ts` at all, so a change to it could not be
 * photographed: the review on #1721 recorded approved with no frames of the screen the PR changed,
 * and avuny refused the waiver for exactly that reason (17:26 EET watch). The seeded catalog item
 * is batch-tracked and its opening stock already recorded a batch, so the tab lists a real row
 * rather than the first-run empty state, and the dialog beside it is the same screen's create path.
 *
 * Its own group, like the batch footer above: a picker walk and a dialog inside another group is
 * what ran that group into its budget on the first attempt (#1291).
 */
async function captureItemBatches(
  browser: import("@playwright/test").Browser,
  base: Base,
  inventory: Inventory
) {
  const { account, organization } = base
  const { itemId } = inventory.adjustment
  const step = STEP_TIMEOUT_MS
  for (const locale of LOCALES) {
    const itemCopy = copyLocale("item", locale)
    const batchCopy = copyLocale("batch", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const where = `${locale} ${scheme} ${viewportName}`
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/items/${itemId}`,
          { waitUntil: "load" }
        )

        // The page's own heading first: `#root > *` resolves as soon as React mounts, and the tab
        // bar is not on screen until the item has loaded.
        await expect(page.locator("h1")).toBeVisible({ timeout: step })

        // The tab is the proof the page mounted as this item rather than the list.
        console.log(`item batches ${where}: tab`)
        const batchesTab = page.getByRole("tab", {
          name: itemCopy("details.tabs.batches"),
        })
        await expect(batchesTab).toBeVisible({ timeout: step })
        await batchesTab.click({ timeout: step })

        // Below `md` the tab renders a card per batch and no table at all (#1740), so the two
        // widths are proved by different things: the table's own header on desktop, and a card
        // label on the phone. Waiting for the desktop header on a 390px viewport would hang on an
        // element that is deliberately hidden.
        if (viewportName === "desktop") {
          await expect(
            page.getByRole("columnheader", {
              name: batchCopy("list.columns.number"),
            })
          ).toBeVisible({ timeout: step })
          await expect(page.getByRole("row").nth(1)).toBeVisible({
            timeout: step,
          })
        } else {
          // The card carries the same labels as the table's headers, so the shelf-life label is
          // present in both layouts and is the cheapest proof the row rendered.
          await expect(
            page.getByText(batchCopy("list.columns.shelfLife")).first()
          ).toBeVisible({ timeout: step })
        }
        await page.waitForTimeout(400)

        const file = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.itemDetailsBatches.screen}.png`
        await page.screenshot({
          path: resolve(OUT, file),
          timeout: step,
          animations: "disabled",
        })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: EXTRA_CAPTURES.itemDetailsBatches.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(`captured ${locale} ${scheme} ${viewportName} item-details-batches (${size} bytes)`)

        // The dialog: the screen's create path, which is the half of #1614 that records the dates.
        console.log(`item batches ${where}: dialog`)
        await page
          .getByRole("button", { name: batchCopy("list.newBatch") })
          .click({ timeout: step })
        const dialog = page.getByRole("dialog")
        await expect(dialog).toBeVisible({ timeout: step })
        await expect(
          dialog.getByLabel(batchCopy("fields.number.label"))
        ).toBeVisible({ timeout: step })
        await page.waitForTimeout(400)

        const dialogFile = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.itemDetailsBatchesDialog.screen}.png`
        await page.screenshot({
          path: resolve(OUT, dialogFile),
          timeout: step,
          animations: "disabled",
        })
        const { size: dialogSize } = await stat(resolve(OUT, dialogFile))
        shots.push({
          file: dialogFile,
          screen: EXTRA_CAPTURES.itemDetailsBatchesDialog.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: dialogSize,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} item-details-batches-dialog (${dialogSize} bytes)`
        )
        await context.close()
      }
    }
  }
}

/**
 * The receipt (#1381). It is a dialog behind a sale that exists, so no routed screen can reach it:
 * the capture opens the seeded sale's receipt from the sale history, which renders the same
 * `ReceiptDialog` a cashier sees after a sale. `#pos-receipt` is the element the receipt prints
 * itself from, so waiting for it is waiting for the paper, not for the dialog frame.
 */
async function capturePosReceipt(
  browser: import("@playwright/test").Browser,
  base: Base,
  sale: { itemName: string }
) {
  const { account, organization } = base
  for (const locale of LOCALES) {
    const copyFor = copyLocale("pos-sale", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/pos-sales`,
          {
            waitUntil: "load",
          }
        )
        // Reprint is the same dialog the cashier sees when a sale completes, reached from the
        // history so the capture does not depend on the cashier flow staying unchanged.
        await page
          .getByRole("button", { name: copyFor("ui.history.reprint") })
          .first()
          .click()
        const receipt = page.locator("#pos-receipt")
        await expect(receipt).toBeVisible({ timeout: READY_TIMEOUT_MS })
        // The line the sale was rung up with: a receipt that rendered empty would otherwise be a
        // picture of a heading, and the artifact would look complete.
        await expect(
          receipt.getByText(sale.itemName, { exact: false }).first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await receipt.scrollIntoViewIfNeeded()
        await page.waitForTimeout(400)
        const file = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.posReceipt.screen}.png`
        await page.screenshot({ path: resolve(OUT, file) })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: EXTRA_CAPTURES.posReceipt.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} pos-receipt (${size} bytes)`
        )
        await context.close()
      }
    }
  }
}

/**
 * The standalone vendor bill dialog (#1652). No route reaches it: it is a dialog behind the New bill
 * action on the list, and its line table stays empty until a posted receipt exists for the chosen
 * supplier. That is why the screen landed with a stated reason instead of a frame (7879987998) and
 * why `support/purchase.ts` exists: without a purchasing seeder there was nothing to photograph.
 *
 * The capture drives the three pickers the way a person would - supplier, then their order, then the
 * posted receipt - and then asserts the receipt's line is in the table, so a frame that rendered empty
 * fails here instead of looking complete in the artifact.
 */
async function captureVendorBillCreateDialog(
  browser: import("@playwright/test").Browser,
  base: Base,
  seed: PostedReceiptSeed
) {
  const { account, organization } = base
  for (const locale of LOCALES) {
    const copyFor = copyLocale("vendor-bill", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/vendor-bills`,
          { waitUntil: "load" }
        )
        await page
          .getByRole("button", { name: copyFor("ui.create.new") })
          .first()
          .click()
        const dialog = page.getByRole("dialog")
        await expect(dialog).toBeVisible({ timeout: READY_TIMEOUT_MS })
        // The supplier is one combobox now (#2219). Five capture runs failed here before the
        // diagnostic run (52019092849) said why: the input carried role="combobox" with
        // aria-expanded="false" and no popup in the DOM at all, so the field never opened - the
        // harness had been clicking the input, and in this dialog the primitive opens from its
        // trigger button, not from the text field. Click the trigger (by its slot, which does not
        // change with locale), then pick the option by name.
        // The trigger renders as the input-group's button: the primitive's `ComboboxTrigger` is
        // passed through `InputGroupButton`'s `render`, so the button's own `data-slot`
        // ("input-group-button") wins and there is no `combobox-trigger` slot in the DOM - the
        // previous head's locator found nothing, which is why it timed out.
        const supplierTrigger = dialog.locator('[data-slot="input-group-button"]')
        await supplierTrigger.click()
        await page
          .getByRole("option", { name: seed.partyName, exact: false })
          .first()
          .click()
        await dialog.locator("#bill-order").selectOption(seed.orderId)
        await dialog.locator("#bill-receipt").selectOption(seed.receiptId)
        // The receipt's own line: an empty table would otherwise be a picture of a form.
        await expect(
          dialog.getByText(seed.itemName, { exact: false }).first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await page.waitForTimeout(400)
        const file = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.vendorBillCreateDialog.screen}.png`
        await page.screenshot({ path: resolve(OUT, file) })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: EXTRA_CAPTURES.vendorBillCreateDialog.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} vendor-bill-create-dialog (${size} bytes)`
        )
        await context.close()
      }
    }
  }
}

/**
 * The quick sale as the cashier sees it since #1549. A sale is four posting lifecycles driven one per request,
 * so the screen has states a green run cannot show a reviewer:
 *  - mid-loop: the advance request is held open, so the charge button is photographed naming the document it is
 *    posting ("Posting the delivery...") instead of one anonymous spinner;
 *  - finished: the receipt of the completed sale;
 *  - abandoned: a second sale with its remaining steps refused, left unfinished. The screen offers to resume it
 *    and the history lists it as PROCESSING rather than as a sale that happened.
 */
/**
 * Pick the seed warehouse (and its stockable bin) before ringing up. The screen scopes stock
 * to its default warehouse, not the one the seed stocked; since #1577 the seeded item reads
 * as zero-stock there and the add is refused, so the cart never fills and this group times out.
 * Select by option value (the ids): the selects render only when there is more than one
 * warehouse/location, and with one the screen already scopes stock to it.
 */
async function pickSeedWarehouse(
  page: import("@playwright/test").Page,
  seed: { warehouseId: string; locationId: string }
) {
  const warehouseOption = page.locator(`option[value="${seed.warehouseId}"]`)
  if (await warehouseOption.waitFor({ state: "attached", timeout: 30_000 }).then(() => true, () => false)) {
    await page.locator("select").filter({ has: warehouseOption }).first().selectOption(seed.warehouseId)
  }
  const binOption = page.locator(`option[value="${seed.locationId}"]`)
  if (await binOption.waitFor({ state: "attached", timeout: 3_000 }).then(() => true, () => false)) {
    const bin = page.locator("select").filter({ has: binOption }).first()
    if ((await bin.inputValue()) !== seed.locationId) await bin.selectOption(seed.locationId)
  }
}

async function capturePosSaleSteps(
  browser: import("@playwright/test").Browser,
  base: Base,
  sale: { itemName: string; catalog: { warehouseId: string; locationId: string } }
) {
  const { account, organization } = base
  const copyFor = copyLocale("pos-sale", "en")
  const context = await browser.newContext({
    viewport: VIEWPORTS.desktop,
    colorScheme: "light",
    reducedMotion: "reduce",
    locale: "en-US",
  })
  await context.addInitScript(
    ({ token }: { token: string }) => {
      localStorage.setItem("accessToken", token)
      localStorage.setItem("i18nextLng", "en")
    },
    { token: account.accessToken }
  )
  const page = await context.newPage()
  const chargeName = new RegExp(copyFor("ui.charge").split("{")[0]!.trim(), "i")
  const ringUp = async () => {
    await page.goto(`${WEB_URL}/organization/${organization.id}/pos-sales/new`, { waitUntil: "load" })
    await pickSeedWarehouse(page, sale.catalog)
    const omni = page.getByRole("combobox", { name: copyFor("ui.omniLabel") })
    await omni.fill(sale.itemName)
    await omni.press("ArrowDown")
    await omni.press("Enter")
    await expect(page.getByTestId("pos-cart")).toContainText(sale.itemName, { timeout: READY_TIMEOUT_MS })
  }

  // 1. Mid-loop: the first advance is held open, so the charge button's own words are the evidence.
  await ringUp()
  let held = false
  await page.route("**/pos-sales/*/advance", async (route) => {
    if (!held) {
      held = true
      await new Promise((r) => setTimeout(r, 6000))
    }
    // The capture moves on to the next screen once the picture is taken, and a request still held at that
    // moment is already handled: continuing it then throws and fails the run for a reason that is not a defect.
    await route.continue().catch(() => undefined)
  })
  await page.getByRole("button", { name: chargeName }).click()
  // The create posts nothing since #1549, so the first document the cashier waits on is the order.
  await expect(page.getByRole("button", { name: copyFor("ui.step.order") })).toBeVisible({ timeout: READY_TIMEOUT_MS })
  const stepFile = `en-light-desktop-${EXTRA_CAPTURES.posSaleStep.screen}.png`
  await page.screenshot({ path: resolve(OUT, stepFile) })
  shots.push({ file: stepFile, screen: EXTRA_CAPTURES.posSaleStep.screen, locale: "en", scheme: "light", viewport: "desktop", bytes: (await stat(resolve(OUT, stepFile))).size })
  await page.unroute("**/pos-sales/*/advance")

  // 2. A sale left unfinished: every advance is refused, which is what a dropped connection or a closed tab
  // leaves behind. The screen says the sale was not finished and that pressing again resumes it.
  await ringUp()
  await page.route("**/pos-sales/*/advance", (route) => route.abort())
  await page.getByRole("button", { name: chargeName }).click()
  await expect(page.getByText(copyFor("ui.retryHint"), { exact: false }).first()).toBeVisible({ timeout: READY_TIMEOUT_MS })
  const abandonedFile = `en-light-desktop-${EXTRA_CAPTURES.posSaleAbandoned.screen}.png`
  await page.screenshot({ path: resolve(OUT, abandonedFile) })
  shots.push({ file: abandonedFile, screen: EXTRA_CAPTURES.posSaleAbandoned.screen, locale: "en", scheme: "light", viewport: "desktop", bytes: (await stat(resolve(OUT, abandonedFile))).size })
  await page.unroute("**/pos-sales/*/advance")

  // 3. The history, where a finished sale and an unfinished one sit side by side: the seeded completed sale
  // from this test and the sale the cashier just left half done.
  await page.goto(`${WEB_URL}/organization/${organization.id}/pos-sales`, { waitUntil: "load" })
  await expect(page.getByText(copyFor("ui.status.PROCESSING")).first()).toBeVisible({ timeout: READY_TIMEOUT_MS })
  await expect(page.getByText(copyFor("ui.status.COMPLETED")).first()).toBeVisible({ timeout: READY_TIMEOUT_MS })
  const historyFile = `en-light-desktop-${EXTRA_CAPTURES.posSaleHistory.screen}.png`
  await page.screenshot({ path: resolve(OUT, historyFile) })
  shots.push({ file: historyFile, screen: EXTRA_CAPTURES.posSaleHistory.screen, locale: "en", scheme: "light", viewport: "desktop", bytes: (await stat(resolve(OUT, historyFile))).size })

  await context.close()
}

/**
 * A charge refused for insufficient stock (#1646), in English and Arabic. Insufficient stock is
 * terminal, not transient, so the engine compensates and the create/advance routes answer 422 with
 * the wrapper code `POS_SALE_COMPENSATED` in `code` and the step's own code in `message`
 * (`SALES_ORDER_INSUFFICIENT_STOCK`), which the screen used to print raw in front of the written
 * sentence. (A 503 `POS_SALE_STEP_FAILED` is the retryable answer, and the screen correctly reads
 * any 5xx as an unknown outcome, #1613 — serving that here photographs the wrong message.) The
 * refusal is served with that exact payload, as the abandoned-sale capture serves its dropped
 * connection, and the picture must show the written message with no enum anywhere on it.
 */
async function capturePosChargeError(
  browser: import("@playwright/test").Browser,
  base: Base,
  sale: { itemName: string; catalog: { warehouseId: string; locationId: string } }
) {
  const { account, organization } = base
  for (const locale of ["en", "ar"] as const) {
    const copyFor = copyLocale("pos-sale", locale)
    const context = await browser.newContext({
      viewport: VIEWPORTS.desktop,
      colorScheme: "light",
      reducedMotion: "reduce",
      locale: locale === "ar" ? "ar-EG" : "en-US",
    })
    await context.addInitScript(
      ({ token, lng }: { token: string; lng: string }) => {
        localStorage.setItem("accessToken", token)
        localStorage.setItem("i18nextLng", lng)
      },
      { token: account.accessToken, lng: locale }
    )
    const page = await context.newPage()
    await page.goto(`${WEB_URL}/organization/${organization.id}/pos-sales/new`, { waitUntil: "load" })
    await pickSeedWarehouse(page, sale.catalog)
    const omni = page.getByRole("combobox", { name: copyFor("ui.omniLabel") })
    await omni.fill(sale.itemName)
    await omni.press("ArrowDown")
    await omni.press("Enter")
    await expect(page.getByTestId("pos-cart")).toContainText(sale.itemName, { timeout: READY_TIMEOUT_MS })
    const refuse = (route: import("@playwright/test").Route) =>
      route.request().method() === "POST"
        ? route.fulfill({
            status: 422,
            contentType: "application/json",
            body: JSON.stringify({
              success: false,
              code: "POS_SALE_COMPENSATED",
              message: "SALES_ORDER_INSUFFICIENT_STOCK",
              type: "domain",
            }),
          })
        : route.continue()
    await page.route("**/pos-sales", refuse)
    await page.route("**/pos-sales/*/advance", refuse)
    const chargeName = new RegExp(copyFor("ui.charge").split("{")[0]!.trim(), "i")
    await page.getByRole("button", { name: chargeName }).click()
    const alert = page.getByRole("alert")
    await expect(alert).toHaveText(copyFor("errors.SALES_ORDER_INSUFFICIENT_STOCK"), {
      timeout: READY_TIMEOUT_MS,
    })
    await expect(page.locator("body")).not.toContainText("SALES_ORDER_INSUFFICIENT_STOCK")
    await alert.scrollIntoViewIfNeeded()
    await page.waitForTimeout(400)
    const file = `${locale}-light-desktop-${EXTRA_CAPTURES.posChargeError.screen}.png`
    await page.screenshot({ path: resolve(OUT, file) })
    shots.push({
      file,
      screen: EXTRA_CAPTURES.posChargeError.screen,
      locale,
      scheme: "light",
      viewport: "desktop",
      bytes: (await stat(resolve(OUT, file))).size,
    })
    await context.close()
  }
}

/**
 * The history row of a sale left PROCESSING, and the same row after the cashier finishes it (#1589).
 *
 * Two states, because the action and its result are different claims: the first image has to show the Finish
 * button on an unfinished sale that carries its amount, and the second has to show that same sale finished,
 * with its receipt, and no Finish left. The click is the real one, so a broken action fails the capture run
 * instead of producing a picture of a button that does nothing.
 */
async function capturePosSaleResume(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { account, organization } = base
  const copyFor = copyLocale("pos-sale", "en")
  const context = await browser.newContext({
    viewport: VIEWPORTS.desktop,
    colorScheme: "light",
    reducedMotion: "reduce",
    locale: "en-US",
  })
  await context.addInitScript(
    ({ token }: { token: string }) => {
      localStorage.setItem("accessToken", token)
      localStorage.setItem("i18nextLng", "en")
    },
    { token: account.accessToken }
  )
  const page = await context.newPage()
  await page.goto(`${WEB_URL}/organization/${organization.id}/pos-sales`, { waitUntil: "load" })

  const processing = page.getByRole("row").filter({ hasText: copyFor("ui.status.PROCESSING") })
  await expect(processing).toHaveCount(1, { timeout: READY_TIMEOUT_MS })
  const finish = processing.getByRole("button", { name: copyFor("ui.history.finish") })
  await expect(finish).toBeVisible({ timeout: READY_TIMEOUT_MS })
  const processingFile = `en-light-desktop-${EXTRA_CAPTURES.posSaleResumeProcessing.screen}.png`
  await page.screenshot({ path: resolve(OUT, processingFile) })
  shots.push({
    file: processingFile,
    screen: EXTRA_CAPTURES.posSaleResumeProcessing.screen,
    locale: "en",
    scheme: "light",
    viewport: "desktop",
    bytes: (await stat(resolve(OUT, processingFile))).size,
  })

  await finish.click()
  const completed = page.getByRole("row").filter({ hasText: copyFor("ui.status.COMPLETED") })
  await expect(completed).toHaveCount(1, { timeout: READY_TIMEOUT_MS })
  await expect(page.getByRole("button", { name: copyFor("ui.history.finish") })).toHaveCount(0, { timeout: READY_TIMEOUT_MS })
  const finishedFile = `en-light-desktop-${EXTRA_CAPTURES.posSaleResumeFinished.screen}.png`
  await page.screenshot({ path: resolve(OUT, finishedFile) })
  shots.push({
    file: finishedFile,
    screen: EXTRA_CAPTURES.posSaleResumeFinished.screen,
    locale: "en",
    scheme: "light",
    viewport: "desktop",
    bytes: (await stat(resolve(OUT, finishedFile))).size,
  })

  await context.close()
}

/**
 * Cancelling a sale from the history (#1677): the row offering the action, the confirmation, and the cancelled
 * sale afterwards, in every locale, scheme and viewport.
 *
 * Three states, because they are three different claims. The first image is the control the issue says does not
 * exist; the second is the confirmation a cashier has to read before anything is reversed, in both directions,
 * which is why Arabic is a different picture rather than a translation of the same one; the third is the
 * cancelled row with nothing left to press. The click is the real one, so an action that does nothing fails the
 * capture run instead of photographing a button.
 *
 * Each combination seeds its own abandoned sale: the first press cancels the sale it was photographed on, so a
 * second combination would have no PROCESSING row to offer the action.
 */
async function capturePosSaleCancel(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account, organization } = base
  let lastSaleId: string | null = null
  for (const locale of LOCALES) {
    const copyFor = copyLocale("pos-sale", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const seeded = await seedAbandonedPosSale(api, account, organization.id)
        lastSaleId = seeded.saleId
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        await page.goto(`${WEB_URL}/organization/${organization.id}/pos-sales`, { waitUntil: "load" })

        // Below the breakpoint the history is a list of cards, so the same sale is a list item rather than a row.
        const item = (hasText: string) =>
          (viewportName === "mobile" ? page.getByRole("listitem") : page.getByRole("row")).filter({ hasText })
        const processing = item(copyFor("ui.status.PROCESSING"))
        await expect(processing).toHaveCount(1, { timeout: READY_TIMEOUT_MS })
        const cancel = processing.getByRole("button", { name: copyFor("ui.history.cancel") })
        await expect(cancel).toBeVisible({ timeout: READY_TIMEOUT_MS })
        const shot = async (screen: string) => {
          const file = `${locale}-${scheme}-${viewportName}-${screen}.png`
          await page.screenshot({ path: resolve(OUT, file) })
          const { size } = await stat(resolve(OUT, file))
          shots.push({ file, screen, locale, scheme, viewport: viewportName, bytes: size })
          console.log(`captured ${locale} ${scheme} ${viewportName} ${screen} (${size} bytes)`)
        }

        await shot(EXTRA_CAPTURES.posSaleCancelAction.screen)

        await cancel.click()
        const dialog = page.getByRole("dialog")
        await expect(dialog).toContainText(copyFor("ui.cancelSale.body"), { timeout: READY_TIMEOUT_MS })
        await shot(EXTRA_CAPTURES.posSaleCancelConfirm.screen)

        await page.getByRole("button", { name: copyFor("ui.cancelSale.confirm") }).click()
        // Every combination seeds its own sale and cancels it, so the earlier ones stay in the history as
        // Cancelled rows. The row this press produced is the newest, which is the first data row (the header is
        // row 0); counting Cancelled rows would count the previous combinations too.
        const cancelled =
          viewportName === "mobile"
            ? page.getByRole("listitem").first()
            : page.getByRole("row").nth(1)
        await expect(cancelled).toContainText(copyFor("ui.status.CANCELLED"), { timeout: READY_TIMEOUT_MS })
        await expect(cancelled.getByRole("button", { name: copyFor("ui.history.cancel") })).toHaveCount(0, {
          timeout: READY_TIMEOUT_MS,
        })
        await expect(cancelled.getByRole("button", { name: copyFor("ui.history.finish") })).toHaveCount(0, {
          timeout: READY_TIMEOUT_MS,
        })
        await shot(EXTRA_CAPTURES.posSaleCancelled.screen)

        await context.close()
      }
    }
  }
  return lastSaleId
}

/**
 * The App Mode switcher, opened and closed (#1711).
 *
 * The crash was invisible until the menu opened: the page rendered, the button rendered, and the first click threw
 * "MenuGroupContext is missing" and handed the page to the error boundary. So the artifact has to show the menu
 * open, and then the shell still standing after it closes - a fix that moved the failure instead of removing it
 * would pass the first frame and fail the second.
 */
/**
 * The sidebar head is the same node on both widths (#1804): a column on desktop, a drawer on
 * mobile. On mobile the drawer is closed until it is opened, so a capture that looks for the head
 * has to open it first - the control is one tap away, not missing.
 */
async function openMobileDrawer(
  page: import("@playwright/test").Page,
  viewportName: string
) {
  if (viewportName !== "mobile") return
  const identity = page.getByTestId("sidebar-identity").first()
  // Opening the drawer is not a toggle. A client-side navigation keeps the shell - and the drawer's
  // open state - alive, so after a mode change the drawer is still open and the trigger sits behind
  // the drawer's own overlay: the click lands on the overlay, never on the trigger, and the capture
  // times out waiting for a drawer that was already there (#1804). Open it only when it is shut.
  if (await identity.isVisible().catch(() => false)) return
  await page
    .locator('[data-sidebar="trigger"]')
    .first()
    .click({ timeout: READY_TIMEOUT_MS })
  await identity.waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
}

/**
 * #1920: the expanded sidebar with the organisation combobox open. Its own group, not four more
 * contexts inside the sidebar-states budget: that group already photographs eight contexts, and
 * adding these pushed it past its eight minutes, so the Tenant job failed deterministically
 * while every other group landed. The fit is asserted, not only photographed: the identity
 * head must not scroll horizontally, the combobox must end inside the sidebar, and the open
 * popup must end inside the viewport.
 */
async function captureSidebarOrgCombobox(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { account } = base
  const populated = await createOrganization(base.api, account, {
    name: "Zamalek Dental Clinic",
  })
  seedWorkspaceApplication(populated.id)
  for (const combo of DESKTOP_COMBOS) {
    const context = await browser.newContext({
      viewport: VIEWPORTS[combo.viewport],
      colorScheme: combo.scheme,
      reducedMotion: "reduce",
      locale: combo.locale === "ar" ? "ar" : "en-US",
    })
    await context.addInitScript(
      ({ token, lng }) => {
        localStorage.setItem("accessToken", token)
        localStorage.setItem("i18nextLng", lng)
      },
      { token: account.accessToken, lng: combo.locale }
    )
    const page = await context.newPage()
    await page.goto(`${WEB_URL}/organization/${populated.id}`, { waitUntil: "load" })
    const identity = page.getByTestId("sidebar-identity").first()
    const combobox = identity.getByRole("combobox").first()
    await expect(combobox).toHaveValue("Zamalek Dental Clinic", {
      timeout: READY_TIMEOUT_MS,
    })
    const fit = await identity.evaluate((el) => {
      const head = el.getBoundingClientRect()
      const input = el.querySelector('[role="combobox"]')
      const box = input?.getBoundingClientRect()
      return {
        scrolls: el.scrollWidth > el.clientWidth + 1,
        inputInside:
          !!box && box.left >= head.left - 1 && box.right <= head.right + 1,
      }
    })
    expect(fit).toEqual({ scrolls: false, inputInside: true })
    await combobox.click({ timeout: STEP_TIMEOUT_MS })
    const listbox = page.getByRole("listbox").first()
    await expect(listbox).toBeVisible({ timeout: READY_TIMEOUT_MS })
    // The open popup has to offer the organisations, not an empty list: the input carries the
    // current organisation's name, and a popup filtered by anything else (the organisation id
    // the root derives before the list loads) shows no options at all.
    await expect(
      page.getByRole("option", { name: /Zamalek Dental Clinic/ }).first()
    ).toBeVisible({ timeout: READY_TIMEOUT_MS })
    // And it must not contradict itself: the no-results row renders only when the filtered
    // list is genuinely empty, never above the organisations it claims not to have found.
    // The option assertion above cannot see that co-render — only this absence can, in the
    // locale this combo photographs (organization `list.noResults`, en + ar).
    const noResults =
      combo.locale === "ar"
        ? "لم يتم العثور على أي مؤسسة."
        : "No organization found."
    await expect(page.getByText(noResults, { exact: true })).toBeHidden({
      timeout: READY_TIMEOUT_MS,
    })
    const popup = await listbox.boundingBox()
    const viewport = page.viewportSize()
    expect(popup).not.toBeNull()
    expect(viewport).not.toBeNull()
    expect(popup!.x).toBeGreaterThanOrEqual(0)
    expect(popup!.x + popup!.width).toBeLessThanOrEqual(viewport!.width + 1)
    await page.waitForTimeout(600)
    const screen = EXTRA_CAPTURES.sidebarOrgComboboxOpen.screen
    const file = `${combo.locale}-${combo.scheme}-${combo.viewport}-${screen}.png`
    await page.screenshot({ path: resolve(OUT, file) })
    shots.push({
      file,
      screen,
      locale: combo.locale,
      scheme: combo.scheme,
      viewport: combo.viewport,
      bytes: (await stat(resolve(OUT, file))).size,
    })
    await context.close()
  }
}

/**
 * The two sidebar states the expanded dashboard capture cannot show (#1804): collapsed to the icon
 * rail on desktop, and the mobile drawer open. Both photograph the same head, so both are asserted
 * the same way - the mode switcher has to be visible in the state itself, because the pair
 * (organization above, mode beneath) is the reason the sidebar has a head at all, and a rail that
 * hides it would be exactly the regression this PR could introduce.
 */
async function captureSidebarStates(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { account } = base
  // A name shaped like a customer's, not `E2E Org <hash>`: the question this capture answers is
  // whether a real organisation name and a real mode name fit the sidebar head, and generated test
  // data cannot answer it (#1804).
  const populated = await createOrganization(base.api, account, {
    name: "Zamalek Dental Clinic",
  })
  seedWorkspaceApplication(populated.id)
  for (const combo of [...DESKTOP_COMBOS, ...MOBILE_COMBOS]) {
    const context = await browser.newContext({
      viewport: VIEWPORTS[combo.viewport],
      colorScheme: combo.scheme,
      reducedMotion: "reduce",
      locale: combo.locale === "ar" ? "ar" : "en-US",
    })
    await context.addInitScript(
      ({ token, lng }) => {
        localStorage.setItem("accessToken", token)
        localStorage.setItem("i18nextLng", lng)
      },
      { token: account.accessToken, lng: combo.locale }
    )
    const page = await context.newPage()
    await page.goto(`${WEB_URL}/organization/${populated.id}`, { waitUntil: "load" })
    await page
      .locator("h1")
      .first()
      .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
    // One click does both jobs: it collapses the column on desktop and opens the drawer on mobile.
    await page
      .locator('[data-sidebar="trigger"]')
      .first()
      .click({ timeout: READY_TIMEOUT_MS })
    const screen =
      combo.viewport === "desktop"
        ? EXTRA_CAPTURES.sidebarCollapsed.screen
        : EXTRA_CAPTURES.sidebarMobileDrawer.screen
    // The head has to be *populated*, not merely present: the first run photographed the drawer with
    // an empty organisation pill and a dashboard of skeletons, because the drawer opened before the
    // organisation list and the workspace had answered. Waiting for the organisation's own name in the
    // drawer is what makes the picture show the control rather than the gap where it will be (#1804).
    if (combo.viewport === "desktop") {
      await expect(page.getByTestId("mode-switcher").first()).toBeVisible({
        timeout: READY_TIMEOUT_MS,
      })
    } else {
      // The organization's name lives in the switcher's input, not in a text node: the head is a
      // search field carrying the current organization's name as its value (#1804). Asserting text
      // here found the mode's label and called the capture wrong.
      await expect(
        page.getByTestId("sidebar-identity").getByRole("combobox").first()
      ).toHaveValue("Zamalek Dental Clinic", { timeout: READY_TIMEOUT_MS })
      // The organization root is a shell destination belonging to no mode, so the switcher
      // reads outside app modes rather than naming the default mode (#1866). That copy is
      // localized, and this loop runs both languages, so read it for the combination being
      // shot; hardcoding the English one would fail the Arabic mobile states.
      await expect(page.getByTestId("mode-switcher").first()).toContainText(
        copyLocale("navigation", combo.locale)("outsideMode"),
        { timeout: READY_TIMEOUT_MS }
      )
    }
    // #1920: neither the collapsed rail nor the mobile drawer head may scroll sideways.
    // Polled, not one-shot: the rail and the drawer animate their width for 200ms after the
    // click above, and a single evaluate lands mid-transition. The settled widths are the
    // assertion; a head that still scrolls once settled fails with its measured widths.
    await expect
      .poll(
        async () =>
          page
            .getByTestId("sidebar-identity")
            .first()
            .evaluate((el) => el.scrollWidth > el.clientWidth + 1),
        { timeout: READY_TIMEOUT_MS }
      )
      .toBe(false)
    const head = await page
      .getByTestId("sidebar-identity")
      .first()
      .evaluate((el) => ({
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      }))
    expect(
      head.scrollWidth,
      `sidebar head scrolls sideways: scrollWidth ${head.scrollWidth} > clientWidth ${head.clientWidth}`
    ).toBeLessThanOrEqual(head.clientWidth + 1)
    await page.waitForTimeout(600)
    const file = `${combo.locale}-${combo.scheme}-${combo.viewport}-${screen}.png`
    await page.screenshot({ path: resolve(OUT, file) })
    shots.push({
      file,
      screen,
      locale: combo.locale,
      scheme: combo.scheme,
      viewport: combo.viewport,
      bytes: (await stat(resolve(OUT, file))).size,
    })
    await context.close()
  }
}

async function captureModeSwitcher(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { account, organization } = base
  for (const locale of LOCALES) {
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        await page.goto(`${WEB_URL}/organization/${organization.id}/workspace`, { waitUntil: "load" })
        await openMobileDrawer(page, viewportName)

        const trigger = page.getByTestId("mode-switcher").first()
        await expect(trigger).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await trigger.click()
        const menu = page.getByRole("menu")
        await expect(menu).toBeVisible({ timeout: READY_TIMEOUT_MS })
        // The shell's error boundary, if the crash comes back: it replaces the page, so the menu would never show.
        await expect(page.getByText("Something went wrong!")).toHaveCount(0)
        const openFile = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.modeSwitcherOpen.screen}.png`
        await page.screenshot({ path: resolve(OUT, openFile) })
        shots.push({
          file: openFile,
          screen: EXTRA_CAPTURES.modeSwitcherOpen.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: (await stat(resolve(OUT, openFile))).size,
        })

        await page.keyboard.press("Escape")
        await expect(menu).toHaveCount(0, { timeout: READY_TIMEOUT_MS })
        await expect(page.getByText("Something went wrong!")).toHaveCount(0)
        const closedFile = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.modeSwitcherClosed.screen}.png`
        await page.screenshot({ path: resolve(OUT, closedFile) })
        shots.push({
          file: closedFile,
          screen: EXTRA_CAPTURES.modeSwitcherClosed.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: (await stat(resolve(OUT, closedFile))).size,
        })
        console.log(`captured ${locale} ${scheme} ${viewportName} mode-switcher`)

        await context.close()
      }
    }
  }
}

/**
 * The saved-mode preference states (#622 slice 4): the canonical workspace URL restoring the
 * mode the member chose, and the same URL falling back when that mode no longer exists.
 *
 * Each combination drives the choice through the switcher UI in its own context - the
 * preference lives on the device, so seeding the storage key would photograph a state the
 * app never wrote, and a shared context would leak one combination's choice into the next.
 * The stale state mutates the value of the entry the app wrote, the way a retired mode
 * presents. Both frames assert the shell state the workspace route actually renders
 * since #1866 — the sidebar's shell destinations and a switcher reading outside app
 * modes, not a mode's sections; the fallback frame also asserts the notice copy.
 * Which mode the preference restored is proved after each shot, not on the shell
 * route (no mode link or section is current there, and the switcher's options are
 * all inactive outside a mode): the capture navigates to `/items`, a destination
 * both fixture modes own, where the server-selected mode wins the shared route
 * (#1809) and the switcher names it. A run that restored the default or swallowed
 * the notice fails here instead of saving a plausible picture of the wrong state.
 * The pictures stay on the canonical workspace URL; the mode-owned route is visited
 * only to assert, never photographed.
 */
async function captureModePreference(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account } = base
  // Its own organization: the populated one is shot single-mode by the shell group, and
  // adding modes to it would change pictures other slices are reviewed against.
  const organization = await createOrganization(api, account)
  seedWorkspaceApplication(organization.id, {
    secondMode: true,
    posMode: true,
  })
  const workspace = `${WEB_URL}/organization/${organization.id}/workspace`

  for (const locale of LOCALES) {
    const copyFor = copyLocale("navigation", locale)
    const secondLabel = WORKSPACE_MODE_LABELS.second[locale]
    const defaultLabel = WORKSPACE_MODE_LABELS.default[locale]
    const fallbackNotice = copyFor("fallback").replace("{mode}", defaultLabel)
    const outsideMode = copyFor("outsideMode")
    const shellSection = copyFor("shellSection")
    const expectWorkspaceShell = async (
      page: import("@playwright/test").Page
    ) => {
      // The sidebar shows the shell destinations under their own section heading, and
      // the switcher names no mode: /workspace belongs to no app mode (#1866). The
      // heading is attached rather than visible because the sidebar also renders a
      // hidden copy for the other form factor.
      await expect(
        page.getByText(shellSection, { exact: true }).first()
      ).toBeAttached({ timeout: READY_TIMEOUT_MS })
      await expect(page.getByTestId("mode-switcher").first()).toContainText(
        outsideMode,
        { timeout: READY_TIMEOUT_MS }
      )
    }
    // Proof of which mode was restored, on a route a mode owns: `/items` is a
    // destination of both fixture modes, so the server-selected mode stays selected
    // on the shared route and the switcher names it there. On /workspace itself no
    // mode is current (#1866), so asserting a mode link there can never pass.
    const expectRestoredMode = async (
      page: import("@playwright/test").Page,
      viewportName: string,
      modeLabel: string
    ) => {
      await page.goto(`${WEB_URL}/organization/${organization.id}/items`, {
        waitUntil: "load",
      })
      await openMobileDrawer(page, viewportName)
      const trigger = page.getByTestId("mode-switcher").first()
      await expect(trigger).toContainText(modeLabel, {
        timeout: READY_TIMEOUT_MS,
      })
      await expect(trigger).not.toContainText(outsideMode)
      await expect(page.getByText("Something went wrong!")).toHaveCount(0)
    }
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        const shoot = async (screen: string) => {
          await expectCaptureSettled(page, screen, READY_TIMEOUT_MS)
          await page.waitForTimeout(400)
          await page.addStyleTag({
            content: ".sticky { position: static !important; }",
          })
          const file = `${locale}-${scheme}-${viewportName}-${screen}.png`
          await page.screenshot({ path: resolve(OUT, file), fullPage: true })
          shots.push({
            file,
            screen,
            locale,
            scheme,
            viewport: viewportName,
            bytes: (await stat(resolve(OUT, file))).size,
          })
          console.log(`captured ${locale} ${scheme} ${viewportName} ${screen}`)
        }

        // Choose the non-default mode through the switcher, then open the canonical URL
        // with no `?mode=`: the second mode showing is the preference restoring.
        await page.goto(workspace, { waitUntil: "load" })
        await openMobileDrawer(page, viewportName)
        const trigger = page.getByTestId("mode-switcher").first()
        await expect(trigger).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await trigger.click()
        const menu = page.getByRole("menu")
        await expect(menu).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await menu.getByRole("menuitem", { name: secondLabel }).click()
        // Choosing a mode navigates, and on a phone the navigation closes the drawer with it: the
        // switcher is inside the drawer now, so every read after a navigation opens it again (#1804).
        // Explicit entry names the chosen mode (#1917); the bare canonical URL below is
        // shell again (#1866), with the preference restoring underneath.
        await openMobileDrawer(page, viewportName)
        await expect(
          page.getByTestId("mode-switcher").first()
        ).toContainText(secondLabel, { timeout: READY_TIMEOUT_MS })
        await page.goto(workspace, { waitUntil: "load" })
        await openMobileDrawer(page, viewportName)
        await expectWorkspaceShell(page)
        await expect(page.getByText(fallbackNotice)).toHaveCount(0)
        await expect(page.getByText("Something went wrong!")).toHaveCount(0)
        await shoot(EXTRA_CAPTURES.workspaceSavedModeRestored.screen)
        await expectRestoredMode(page, viewportName, secondLabel)
        await page.goto(workspace, { waitUntil: "load" })

        // The saved mode stops existing: the configured default shows with the fallback
        // notice, and the preference is cleared rather than overwritten with the fallback.
        await page.evaluate(() => {
          for (const key of Object.keys(localStorage)) {
            if (key.startsWith("avuny:mode-pref:"))
              localStorage.setItem(key, "retired-mode")
          }
        })
        await page.goto(workspace, { waitUntil: "load" })
        await openMobileDrawer(page, viewportName)
        await expectWorkspaceShell(page)
        await expect(page.getByText(fallbackNotice)).toBeVisible({
          timeout: READY_TIMEOUT_MS,
        })
        await expect(page.getByText("Something went wrong!")).toHaveCount(0)
        await shoot(EXTRA_CAPTURES.workspaceStaleModeFallback.screen)
        await expectRestoredMode(page, viewportName, defaultLabel)
        await expect
          .poll(
            () =>
              page.evaluate(() =>
                Object.keys(localStorage).filter((key) =>
                  key.startsWith("avuny:mode-pref:")
                )
              ),
            { timeout: READY_TIMEOUT_MS }
          )
          .toEqual([])

        await context.close()
      }
    }
  }
}

/**
 * The post-creation landing (#1917): arriving at `?landing=default` naming
 * no mode routes into the server-selected default mode explicitly, so the
 * switcher names it and its sections are present with no by-hand switch.
 * Asserted before shooting in every locale/scheme/viewport; a run that
 * photographed the modeless shell fails instead of saving it.
 */
async function captureDefaultLanding(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account } = base
  const organization = await createOrganization(api, account)
  seedWorkspaceApplication(organization.id)
  for (const locale of LOCALES) {
    const copyFor = copyLocale("navigation", locale)
    const defaultLabel = WORKSPACE_MODE_LABELS.default[locale]
    const outsideMode = copyFor("outsideMode")
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/workspace?landing=default`,
          { waitUntil: "load" }
        )
        await expect(page).toHaveURL(/\/workspace\?mode=[^&]+$/, {
          timeout: READY_TIMEOUT_MS,
        })
        await openMobileDrawer(page, viewportName)
        const trigger = page.getByTestId("mode-switcher").first()
        await expect(trigger).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await expect(trigger).toContainText(defaultLabel, {
          timeout: READY_TIMEOUT_MS,
        })
        await expect(trigger).not.toContainText(outsideMode)
        await expect(page.getByText("Something went wrong!")).toHaveCount(0)
        await expectCaptureSettled(
          page,
          EXTRA_CAPTURES.workspaceDefaultLanding.screen,
          READY_TIMEOUT_MS
        )
        await page.waitForTimeout(400)
        const file = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.workspaceDefaultLanding.screen}.png`
        await page.screenshot({ path: resolve(OUT, file), fullPage: true })
        shots.push({
          file,
          screen: EXTRA_CAPTURES.workspaceDefaultLanding.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: (await stat(resolve(OUT, file))).size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} ${EXTRA_CAPTURES.workspaceDefaultLanding.screen}`
        )
        await context.close()
      }
    }
  }
}

/**
 * The specialised POS layout frame (#624 shell slice 1): entering the
 * pos-layout mode replaces the standard sidebar with the minimal register
 * frame. Each combination first proves the same organization in its
 * standard mode shows the sidebar and no frame, then enters POS through
 * the workspace URL and asserts the frame, the exit switcher naming POS,
 * the online status and the absent sidebar trigger before shooting — a
 * run that photographed the standard shell, or a frame with no way out,
 * fails here instead of saving a plausible picture of the wrong state.
 * On mobile there is no drawer to open: the frame has no sidebar, so the
 * exit switcher must be visible directly.
 */
async function capturePosFrame(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account } = base
  // Its own organization, like the saved-preference capture: adding modes
  // to the shared one would change pictures other slices are reviewed
  // against. The fixture stores layout "pos" on the POS version mode:
  // stored layout is authoritative in workspace assembly, and the column
  // default "standard" would override the catalog layout fallback.
  const organization = await createOrganization(api, account)
  seedWorkspaceApplication(organization.id, {
    secondMode: true,
    posMode: true,
  })
  const workspace = `${WEB_URL}/organization/${organization.id}/workspace`

  for (const locale of LOCALES) {
    const copyFor = copyLocale("navigation", locale)
    const posLabel = WORKSPACE_MODE_LABELS.pos[locale]
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()

        // Standard mode on the same organization: sidebar, no frame.
        await page.goto(workspace, { waitUntil: "load" })
        await expectCaptureSettled(
          page,
          EXTRA_CAPTURES.posFrame.screen,
          READY_TIMEOUT_MS
        )
        await expect(page.getByTestId("pos-frame")).toHaveCount(0)
        await expect(page.locator('[data-sidebar="trigger"]')).toHaveCount(1)

        // Enter the register: the frame replaces the sidebar entirely.
        await page.goto(`${workspace}?mode=pos`, { waitUntil: "load" })
        await expect(page.getByTestId("pos-frame")).toBeVisible({
          timeout: READY_TIMEOUT_MS,
        })
        await expectCaptureSettled(
          page,
          EXTRA_CAPTURES.posFrame.screen,
          READY_TIMEOUT_MS
        )
        await expect(page.locator('[data-sidebar="trigger"]')).toHaveCount(0)
        await expect(page.getByTestId("mode-switcher").first()).toBeVisible({
          timeout: READY_TIMEOUT_MS,
        })
        await expect(page.getByTestId("mode-switcher").first()).toContainText(
          posLabel,
          { timeout: READY_TIMEOUT_MS }
        )
        await expect(
          page.getByTestId("pos-frame").getByText(copyFor("posFrameOnline"))
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await expect(page.getByText("Something went wrong!")).toHaveCount(0)

        await page.waitForTimeout(400)
        await page.addStyleTag({
          content: ".sticky { position: static !important; }",
        })
        const file = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.posFrame.screen}.png`
        await page.screenshot({ path: resolve(OUT, file), fullPage: true })
        shots.push({
          file,
          screen: EXTRA_CAPTURES.posFrame.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: (await stat(resolve(OUT, file))).size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} ${EXTRA_CAPTURES.posFrame.screen}`
        )

        await context.close()
      }
    }
  }
}

async function captureModulesBlocked(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account, organization } = base
  // The module switch can refuse, and a refusal the screen swallows is a dead end (#979). The
  // capture harness registers a fixture fact (module-facts.capture.ts, behind MODULE_FACTS_FIXTURE),
  // so this artifact always shows the blocked state and a regression in that list shows up in the
  // next run rather than waiting for someone to notice it by hand. The capture also asserts the
  // blocker sentence itself, so a run that renders an empty list fails instead of passing as evidence.
  {
    const context = await browser.newContext({
      viewport: VIEWPORTS.desktop,
      colorScheme: "light",
      reducedMotion: "reduce",
    })
    await context.addInitScript(
      ({ token, lng }) => {
        localStorage.setItem("accessToken", token)
        localStorage.setItem("i18nextLng", lng)
      },
      { token: account.accessToken, lng: "en" }
    )
    const page = await context.newPage()
    await page.goto(
      `${WEB_URL}/organization/${organization.id}/settings/modules`
    )
    await page.waitForLoadState("networkidle")
    await expectCaptureSettled(page, "modules-blocked", READY_TIMEOUT_MS)
    // This organization has sales and purchasing switched on (createOrganization), and both
    // depend on inventory, so the switch refuses an enabled dependent before it asks the module's
    // own facts. Switch the dependents off first, so the refusal this artifact exists to prove is
    // the inventory one, with the blocker the capture fixture supplies.
    await setModule(api, account, organization.id, "sales", false)
    await setModule(api, account, organization.id, "purchasing", false)
    // The page was loaded before those two switches, so without this reload the picture shows
    // them on beside a refusal that is only reachable with them off (#1247).
    await page.reload()
    await page.waitForLoadState("networkidle")
    await page
      .getByRole("switch", { name: /inventory/i })
      .first()
      .click()
    // Assert the blocker the fixture produces, not just any alert: a generic failure alert would
    // otherwise let this artifact look right while the list it exists to prove is empty.
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "This organization holds 128 inventory documents." })
    ).toBeVisible({ timeout: 10_000 })
    await page.waitForTimeout(400)
    await page.addStyleTag({
      content: ".sticky { position: static !important; }",
    })
    const file = `en-light-desktop-${EXTRA_CAPTURES.modulesBlocked.screen}.png`
    await page.screenshot({ path: resolve(OUT, file), fullPage: true })
    const { size } = await stat(resolve(OUT, file))
    shots.push({
      file,
      screen: EXTRA_CAPTURES.modulesBlocked.screen,
      locale: "en",
      scheme: "light",
      viewport: "desktop",
      bytes: size,
    })
    console.log(`captured en light desktop modules-blocked (${size} bytes)`)
    await context.close()
  }
}

async function captureDashboardRoles(
  browser: import("@playwright/test").Browser,
  base: Base,
  viewer: { accessToken: string }
) {
  const { populated } = base
  const { account } = base
  for (const locale of LOCALES) {
    for (const scheme of SCHEMES) {
      for (const [role, token] of [
        ["owner", account.accessToken],
        ["viewer", viewer.accessToken],
      ] as const) {
        const context = await browser.newContext({
          viewport: VIEWPORTS.desktop,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ accessToken, lng }) => {
            localStorage.setItem("accessToken", accessToken)
            localStorage.setItem("i18nextLng", lng)
          },
          { accessToken: token, lng: locale }
        )
        const page = await context.newPage()
        const target = `/organization/${populated.id}`
        await page.goto(`${WEB_URL}${target}`, { waitUntil: "load" })
        await page
          .locator("h1")
          .first()
          .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
        const screen =
          role === "owner"
            ? EXTRA_CAPTURES.dashboardOwner.screen
            : EXTRA_CAPTURES.dashboardViewer.screen
        await expectScreenRendered(page, screen, target)
        await expectCaptureSettled(page, screen, READY_TIMEOUT_MS)
        await page.waitForTimeout(400)
        await page.addStyleTag({
          content: ".sticky { position: static !important; }",
        })
        const file = `${locale}-${scheme}-desktop-${screen}.png`
        await page.screenshot({ path: resolve(OUT, file), fullPage: true })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen,
          locale,
          scheme,
          viewport: "desktop",
          bytes: size,
        })
        console.log(
          `captured ${locale} ${scheme} desktop ${screen} (${size} bytes)`
        )
        await context.close()
      }
    }
  }
}

/**
 * The two settings screens as a read-only Viewer (#1704). The harness otherwise signs in as the
 * organization owner, so without this the artifact can only show the writer's view of the screens
 * whose bug was the Viewer's: a switch that looks live and refuses, or does nothing at all (#1630).
 *
 * Desktop only, the same shape as the dashboard's role captures: the point is the disabled control
 * and the reason beside it, not a second set of viewports.
 */
async function captureSettingsAsViewer(
  browser: import("@playwright/test").Browser,
  base: Base,
  viewer: { accessToken: string }
) {
  const { populated } = base
  const screens = [
    {
      screen: EXTRA_CAPTURES.modulesViewer.screen,
      path: `/organization/${populated.id}/settings/modules`,
    },
    {
      screen: EXTRA_CAPTURES.featuresViewer.screen,
      path: `/organization/${populated.id}/settings/features`,
    },
  ] as const
  for (const locale of LOCALES) {
    for (const scheme of SCHEMES) {
      const context = await browser.newContext({
        viewport: VIEWPORTS.desktop,
        colorScheme: scheme,
        reducedMotion: "reduce",
        locale: browserContextLocale(locale),
      })
      await context.addInitScript(
        ({ accessToken, lng }) => {
          localStorage.setItem("accessToken", accessToken)
          localStorage.setItem("i18nextLng", lng)
        },
        { accessToken: viewer.accessToken, lng: locale }
      )
      const page = await context.newPage()
      for (const { screen, path } of screens) {
        await page.goto(`${WEB_URL}${path}`, { waitUntil: "load" })
        await page
          .locator("h1")
          .first()
          .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
        await expectScreenRendered(page, screen, path)
        await expectCaptureSettled(page, screen, READY_TIMEOUT_MS)
        await page.waitForTimeout(400)
        await page.addStyleTag({
          content: ".sticky { position: static !important; }"
        })
        const file = `${locale}-${scheme}-desktop-${screen}.png`
        await page.screenshot({ path: resolve(OUT, file), fullPage: true })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen,
          locale,
          scheme,
          viewport: "desktop",
          bytes: size,
        })
        console.log(
          `captured ${locale} ${scheme} desktop ${screen} (${size} bytes)`
        )
      }
      await context.close()
    }
  }
}

async function captureModuleLocked(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account } = base
  // The locked-module guard (#1080): a bookmark, a pasted link or a deep link reaches a screen whose
  // module this organization does not have, and before the guard it rendered in full and only the
  // save came back refused. The shot is taken on its own organization with the module switched off
  // before the organization was made, because every e2e organization carries every module and
  // switching an enabled module off leaves it winding down, where the screen is meant to render.
  {
    const context = await browser.newContext({
      viewport: VIEWPORTS.desktop,
      colorScheme: "light",
      reducedMotion: "reduce",
    })
    await context.addInitScript(
      ({ token, lng }) => {
        localStorage.setItem("accessToken", token)
        localStorage.setItem("i18nextLng", lng)
      },
      { token: account.accessToken, lng: "en" }
    )
    const lockedOrg = await createOrganization(api, account, {
      switchOnModules: false,
    })
    const page = await context.newPage()
    await page.goto(`${WEB_URL}/organization/${lockedOrg.id}/sales-invoices`)
    const panel = page.getByTestId("module-locked-state")
    // Assert the panel rather than just photographing whatever is on screen: an artifact that
    // showed the invoice list would still look like a screen, and the guard would be missing.
    await expect(panel).toBeVisible({ timeout: 30_000 })
    await expect(panel).toHaveAttribute("data-module", "sales")
    await expect(panel).toHaveAttribute("data-state", "off")
    await page.waitForLoadState("networkidle")
    await page.waitForTimeout(400)
    await page.addStyleTag({
      content: ".sticky { position: static !important; }",
    })
    const file = `en-light-desktop-${EXTRA_CAPTURES.moduleLockedDeepLink.screen}.png`
    await page.screenshot({ path: resolve(OUT, file), fullPage: true })
    const { size } = await stat(resolve(OUT, file))
    shots.push({
      file,
      screen: EXTRA_CAPTURES.moduleLockedDeepLink.screen,
      locale: "en",
      scheme: "light",
      viewport: "desktop",
      bytes: size,
    })
    console.log(
      `captured en light desktop module-locked-deep-link (${size} bytes)`
    )
    await context.close()
  }
}

test("capture the tenant app: shell, dashboard and module states", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const { viewer } = await arrangeDashboard(base)
  await arrangeSalesDocuments(base)
  const browser = await chromium.launch()
  await captureScreens(
    browser,
    base,
    buildScreens(base, null, [...GROUP_SCREENS.shell])
  )
  await captureDashboardRoles(browser, base, viewer)
  await captureModuleLocked(browser, base)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: module and feature settings", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const { viewer } = await arrangeViewer(base)
  // #1708: without a switchable feature the Features screen photographs its empty state for the
  // owner and a Viewer alike, so no capture can show the row or the disabled treatment. Seeded
  // for this group's organizations only; other groups keep the organization they had. Both are
  // needed: the owner screens photograph base.organization, while captureSettingsAsViewer
  // photographs base.populated — seeding only the first left the Viewer on the empty state
  // (run 50359591254, inspected 2026-12-19).
  seedSwitchableFeature(base.organization.id)
  seedSwitchableFeature(base.populated.id)
  // #1546: without a priced currency a provider accepts, the Billing screen in this group
  // photographs unpriced plans with no currency selector and no pay button. Seeded for this
  // group only, the same way the switchable feature above is.
  seedBillingCapture()
  const browser = await chromium.launch()
  await captureScreens(
    browser,
    base,
    buildScreens(base, null, [...GROUP_SCREENS.settings])
  )
  await captureModulesBlocked(browser, base)
  await captureSettingsAsViewer(browser, base, viewer)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: inventory master data", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureScreens(
    browser,
    base,
    buildScreens(base, null, [...GROUP_SCREENS.masterData])
  )
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: inventory operations", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const inventory = await arrangeInventory(base)
  const browser = await chromium.launch()
  await captureScreens(
    browser,
    base,
    buildScreens(base, inventory, [...GROUP_SCREENS.operations])
  )
  await captureAdjustmentDialog(browser, base)
  await captureLocaleProbe(browser, base, inventory)
  await browser.close()
  await base.api.dispose()
})

// #1261, its own group so its own budget: the batch-required footer needs an item chosen in the
// dialog, which is a picker walk per combo rather than a page load. In the operations group that
// walk ran the group into its eight-minute budget and the index then reported fifteen images
// missing, which is the failure #1291 split the set to prevent.
test("capture the tenant app: adjustment batch footer", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const inventory = await arrangeInventory(base)
  const browser = await chromium.launch()
  await captureAdjustmentBatchFooter(browser, base, inventory)
  await browser.close()
  await base.api.dispose()
})

// #1614, its own group for the same budget reason as the footer above: it clicks a tab and opens a
// dialog per combo, and the item page it lands on is the screen no capture had ever photographed.
test("capture the tenant app: item batches", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const inventory = await arrangeInventory(base)
  const browser = await chromium.launch()
  await captureItemBatches(browser, base, inventory)
  await browser.close()
  await base.api.dispose()
})

// #1519 (P4): its own group, like the batch footer above, because it opens a dialog, opens a
// popover inside it and clicks a keypad per combo - a walk that does not belong in the operations
// group's budget. Split one test per locale and viewport: two schemes each, so a combo that hangs
// costs two images and names its step, instead of taking the whole set down as a bare timeout.
for (const locale of LOCALES) {
  for (const viewportName of Object.keys(VIEWPORTS)) {
    test(`capture the tenant app: adjustment calculator (${locale} ${viewportName})`, async () => {
      test.setTimeout(GROUP_TIMEOUT_MS)
      await mkdir(OUT, { recursive: true })
      const base = await arrangeBase()
      const inventory = await arrangeInventory(base)
      const browser = await chromium.launch()
      await captureAdjustmentCalculator(browser, base, inventory, {
        locale,
        viewportName,
      })
      await browser.close()
      await base.api.dispose()
    })
  }
}

test("capture the tenant app: documents", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  await arrangeSalesDocuments(base)
  const browser = await chromium.launch()
  await captureScreens(
    browser,
    base,
    buildScreens(base, null, [...GROUP_SCREENS.documents])
  )
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: organization and access", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureScreens(
    browser,
    base,
    buildScreens(base, null, [...GROUP_SCREENS.access])
  )
  await browser.close()
  await base.api.dispose()
})

/**
 * #1352: the three performance edit dialogs. The fix is what the Status
 * select opens on, so each dialog is opened the way an operator opens it
 * (detail page or list row, then Edit) on a seeded record whose status is
 * not the create default, and the shot is only taken once the select
 * shows that current status and not the placeholder. Its own group, like
 * the batch footer, so the picker walks cannot eat another group's budget.
 */
async function capturePerformanceEditDialogs(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account, organization } = base
  const seed = await seedPerformanceDialogs(api, account, organization.id)
  const step = STEP_TIMEOUT_MS
  const dialogs = [
    {
      extra: EXTRA_CAPTURES.performanceGoalEditDialog,
      titleKey: "goal.update.title",
      statusKey: "labels.goalStatuses.ACTIVE",
      open: async (
        page: import("@playwright/test").Page,
        edit: string,
        _copyFor: (key: string) => string
      ) => {
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/hr/goals/${seed.goalId}`,
          { waitUntil: "load" }
        )
        await page
          .getByRole("button", { name: edit, exact: true })
          .first()
          .click({ timeout: step })
      },
    },
    {
      extra: EXTRA_CAPTURES.performanceReviewCycleEditDialog,
      titleKey: "reviewCycle.update.title",
      statusKey: "labels.reviewCycleStatuses.OPEN",
      open: async (
        page: import("@playwright/test").Page,
        edit: string,
        copyFor: (key: string) => string
      ) => {
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/hr/reviews`,
          { waitUntil: "load" }
        )
        await page
          .getByRole("tab", { name: copyFor("list.reviewCycles.title") })
          .click({ timeout: step })
        await page
          .getByText(seed.cycleName, { exact: true })
          .first()
          .click({ timeout: step })
        await page
          .getByRole("button", { name: edit, exact: true })
          .first()
          .click({ timeout: step })
      },
    },
    {
      extra: EXTRA_CAPTURES.performanceReviewEditDialog,
      titleKey: "review.update.title",
      statusKey: "labels.reviewStatuses.SUBMITTED",
      open: async (
        page: import("@playwright/test").Page,
        edit: string,
        _copyFor: (key: string) => string
      ) => {
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/hr/reviews/${seed.reviewId}`,
          { waitUntil: "load" }
        )
        await page
          .getByRole("button", { name: edit, exact: true })
          .first()
          .click({ timeout: step })
      },
    },
  ] as const
  for (const locale of LOCALES) {
    const copyFor = copyLocale("performance", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const where = `${locale} ${scheme} ${viewportName}`
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        for (const { extra, titleKey, statusKey, open } of dialogs) {
          console.log(`performance dialogs ${where}: ${extra.screen}`)
          await open(page, copyFor("actions.edit"), copyFor)
          const dialog = page.getByRole("dialog")
          await expect(dialog).toBeVisible({ timeout: step })
          await expect(
            dialog.getByText(copyFor(titleKey), { exact: true }).first()
          ).toBeVisible({ timeout: step })
          // The claim under review: the Status select carries the seeded
          // record's current status, and the placeholder is nowhere in
          // the dialog. A dialog that renders without either fails here
          // instead of saving a picture of the bug.
          await expect(
            dialog
              .getByText(copyFor("fields.status.label"), { exact: true })
              .first()
          ).toBeVisible({ timeout: step })
          const statusSelect = dialog.locator('[id="status"]')
          await expect(statusSelect).toContainText(copyFor(statusKey), {
            timeout: step,
          })
          await expect(
            dialog.getByText(copyFor("fields.status.placeholder"), {
              exact: true,
            })
          ).toHaveCount(0)
          await statusSelect.scrollIntoViewIfNeeded({ timeout: step })
          await page.waitForTimeout(400)
          const file = `${locale}-${scheme}-${viewportName}-${extra.screen}.png`
          await page.screenshot({ path: resolve(OUT, file) })
          const { size } = await stat(resolve(OUT, file))
          shots.push({
            file,
            screen: extra.screen,
            locale,
            scheme,
            viewport: viewportName,
            bytes: size,
          })
          console.log(
            `captured ${locale} ${scheme} ${viewportName} ${extra.screen} (${size} bytes)`
          )
          // Escape does not close these dialogs (run 49056665827); the
          // dialog's own close button does.
          await dialog
            .locator('[data-slot="dialog-close"]')
            .click({ timeout: step })
          await expect(dialog).toBeHidden({ timeout: step })
        }
        await context.close()
      }
    }
  }
}

/**
 * What the page's own API calls did, written beside the images.
 *
 * A screenshot shows the consequence of a request and never the request: five capture rounds went
 * into guessing why the Mode Access list was empty, and each guess cost a 20-minute run. This
 * records every failed response, every failed request and the mode catalog's own answer, so the
 * artifact carries the status and the final URL the browser actually used.
 */
type TrafficEntry = { where: string; line: string }

const apiTraffic: TrafficEntry[] = []

function recordApiTraffic(
  page: import("@playwright/test").Page,
  where: string,
  onCatalogBody: (body: string) => void
) {
  page.on("response", (response) => {
    const url = response.url()
    // The API origin only: `/mode-catalog` alone also matches the dev server's own module paths,
    // which filled the log with source files and their bodies (agent-002's first observation on
    // #1490). The request under review is the one that carries `/api/`.
    const isCatalog = url.includes("/api/") && url.includes("/mode-catalog")
    if (!isCatalog && response.status() < 400) return
    const line = `${response.request().method()} ${response.status()} ${url}`
    apiTraffic.push({ where, line })
    if (isCatalog && response.ok()) {
      response
        .text()
        .then((body) => onCatalogBody(body))
        .catch(() => onCatalogBody("<body could not be read>"))
    }
  })
  page.on("requestfailed", (request) => {
    apiTraffic.push({
      where,
      line: `${request.method()} FAILED ${request.url()} ${request.failure()?.errorText ?? ""}`,
    })
  })
}

async function writeApiTraffic() {
  const header = [
    "# API traffic during the role editor captures",
    "# One line per failed response, failed request and mode-catalog answer.",
  ]
  const lines = apiTraffic.map((entry) => `${entry.where} | ${entry.line}`)
  await writeFile(
    resolve(OUT, "role-api-traffic.log"),
    [...header, ...lines, ""].join("\n"),
    "utf8"
  )
  console.log(`wrote role-api-traffic.log (${lines.length} entries)`)
}

async function captureRoleDialogs(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  // The populated organization, not the fresh one: the Mode Access rows come from the
  // organization's assigned Business Application, and a fresh organization has none — the first
  // run of this group photographed the empty state, which is a real state but not the change.
  const { api, account, populated } = base
  // The role editor is plan-gated since #1956: without `feature.custom_roles` the create dialog
  // renders the plan refusal instead of the Mode Access section and this group times out. Grant it
  // on the organization this group photographs rather than relying on another group having run
  // first in the same job.
  seedSwitchableFeature(populated.id)
  const seed = await seedRoleForDialog(api, account, populated.id)
  // #735 item 9: a second assigned application, so the rows are grouped under their application
  // rather than listed flat.
  seedSecondWorkspaceApplication(populated.id)
  const step = STEP_TIMEOUT_MS
  const dialogs = [
    {
      extra: EXTRA_CAPTURES.roleCreateDialog,
      titleKey: "create.title",
      submitKey: "create.submitLabel",
      open: async (page: import("@playwright/test").Page, create: string) => {
        await page.goto(`${WEB_URL}/organization/${populated.id}/roles`, {
          waitUntil: "load",
        })
        await page
          .getByRole("button", { name: create, exact: true })
          .first()
          .click({ timeout: step })
      },
    },
    {
      extra: EXTRA_CAPTURES.roleUpdateDialog,
      titleKey: "update.title",
      submitKey: "update.submitLabel",
      open: async (page: import("@playwright/test").Page, _create: string, edit: string) => {
        await page.goto(
          `${WEB_URL}/organization/${populated.id}/roles/${seed.roleId}`,
          { waitUntil: "load" }
        )
        await page
          .getByRole("button", { name: edit, exact: true })
          .first()
          .click({ timeout: step })
      },
    },
  ] as const

  for (const locale of LOCALES) {
    const copyFor = copyLocale("role", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const where = `${locale} ${scheme} ${viewportName}`
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        recordApiTraffic(page, where, (body) =>
          apiTraffic.push({
            where,
            line: `mode-catalog body ${body.length} bytes: ${body.slice(0, 300)}`,
          })
        )
        for (const { extra, titleKey, submitKey, open } of dialogs) {
          console.log(`role dialogs ${where}: ${extra.screen}`)
          await open(page, copyFor("actions.create"), copyFor("actions.edit"))
          const dialog = page.getByRole("dialog")
          await expect(dialog).toBeVisible({ timeout: step })
          await expect(
            dialog.getByText(copyFor(titleKey), { exact: true }).first()
          ).toBeVisible({ timeout: step })
          // The claim under review: the Mode Access section itself is on screen. Its heading reads
          // "Workspaces", which is also the label of the `mode` permission card beside it, so the
          // first run of this group scrolled to the card and photographed a dialog without the
          // section in frame. The test id is the unambiguous handle.
          const section = dialog.getByTestId("role-mode-access")
          await expect(section).toBeVisible({ timeout: step })
          await expect(
            section.getByText(copyFor("modeAccess.description"), { exact: true })
          ).toBeVisible({ timeout: step })
          await section.scrollIntoViewIfNeeded({ timeout: step })
          await page.waitForTimeout(400)
          // The dialog scrolls, so on a 390px screen the submit button starts below the fold. The
          // picture cannot show that it is reachable, so this asserts it: scroll it into view and
          // require it to be visible. A modal form whose action cannot be reached is not a
          // limitation to document, it is a bug.
          await dialog
            .getByRole("button", { name: copyFor(submitKey), exact: false })
            .first()
            .scrollIntoViewIfNeeded({ timeout: step })
          await expect(
            dialog.getByRole("button", { name: copyFor(submitKey), exact: false }).first()
          ).toBeVisible({ timeout: step })
          await section.scrollIntoViewIfNeeded({ timeout: step })
          await page.waitForTimeout(200)
          const file = `${locale}-${scheme}-${viewportName}-${extra.screen}.png`
          await page.screenshot({ path: resolve(OUT, file) })
          const { size } = await stat(resolve(OUT, file))
          shots.push({
            file,
            screen: extra.screen,
            locale,
            scheme,
            viewport: viewportName,
            bytes: size,
          })
          console.log(
            `captured ${locale} ${scheme} ${viewportName} ${extra.screen} (${size} bytes)`
          )
          await dialog
            .locator('[data-slot="dialog-close"]')
            .click({ timeout: step })
          await expect(dialog).toBeHidden({ timeout: step })
        }
        await context.close()
      }
    }
  }
  await writeApiTraffic()
}

/**
 * #1345: the Change roles dialog from a Members row. The seeded member joined
 * holding the Viewer role, so the picture carries a real checked assignment
 * beside the roles they do not hold - an empty dialog would prove only that a
 * dialog opens.
 */
async function captureMemberRolesDialog(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account, organization } = base
  const step = STEP_TIMEOUT_MS
  const viewerRoleId = await getViewerRoleId(api, account, organization.id)
  const identifier = `capture-roles-${uniqueId()}@example.com`
  const invitee = await registerAccount(api, identifier)
  const invitation = await inviteMember(
    api,
    account,
    organization.id,
    identifier,
    viewerRoleId
  )
  await acceptInvitation(api, invitee, invitation.id)
  const members = await call<{
    items: {
      username: string
      primaryIdentifier: { value: string } | null
    }[]
  }>(
    api,
    account,
    "GET",
    `/organization-users/organizations/${organization.id}/members?pageSize=100`
  )
  const member = members.items.find(
    (item) => item.primaryIdentifier?.value === identifier
  )
  if (!member) throw new Error(`capture: no member row for ${identifier}`)

  for (const locale of LOCALES) {
    const copyFor = copyLocale("organization-user", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const where = `${locale} ${scheme} ${viewportName}`
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: locale === "ar" ? "ar" : "en-US",
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        console.log(
          `member roles dialog ${where}: ${EXTRA_CAPTURES.memberRolesDialog.screen}`
        )
        await page.goto(`${WEB_URL}/organization/${organization.id}/users`, {
          waitUntil: "load",
        })
        await page
          .getByRole("button", {
            name: copyFor("table.actionsFor").replace(
              "{name}",
              member.username
            ),
            exact: true,
          })
          .filter({ visible: true })
          .first()
          .click({ timeout: step })
        await page
          .getByRole("menuitem", {
            name: copyFor("actions.changeRoles"),
            exact: true,
          })
          .click({ timeout: step })
        const dialog = page.getByRole("dialog")
        await expect(dialog).toBeVisible({ timeout: step })
        await expect(
          dialog.getByText(copyFor("roles.title"), { exact: true }).first()
        ).toBeVisible({ timeout: step })
        // The seeded assignment itself: Viewer checked, in the picture.
        await expect(
          dialog.getByRole("checkbox", { name: /Viewer/ })
        ).toBeChecked({ timeout: step })
        await dialog
          .getByRole("button", {
            name: copyFor("roles.submitLabel"),
            exact: true,
          })
          .scrollIntoViewIfNeeded({ timeout: step })
        await page.waitForTimeout(200)
        const file = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.memberRolesDialog.screen}.png`
        await page.screenshot({ path: resolve(OUT, file) })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: EXTRA_CAPTURES.memberRolesDialog.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} ${EXTRA_CAPTURES.memberRolesDialog.screen} (${size} bytes)`
        )
        await context.close()
      }
    }
  }
}

test("capture the tenant app: member roles dialog", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureMemberRolesDialog(browser, base)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: role editor dialogs", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureRoleDialogs(browser, base)
  await browser.close()
  await base.api.dispose()
})

// #1549: the cashier's screen drives one document per request, so its states get their own test with their own
// budget. Inside the receipt test the extra work pushed it past its eight minutes and the artifact came back
// short, which fails the index check.
test("capture the tenant app: POS sale steps", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const sale = await seedCompletedPosSale(
    base.api,
    base.account,
    base.organization.id
  )
  const browser = await chromium.launch()
  await capturePosSaleSteps(browser, base, sale)
  await capturePosChargeError(browser, base, sale)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: POS sale finished from the history", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const sale = await seedAbandonedPosSale(base.api, base.account, base.organization.id)
  const browser = await chromium.launch()
  await capturePosSaleResume(browser, base)
  await browser.close()
  // The capture clicks Finish; this proves the click finished the sale the seed abandoned, not just the screen.
  const listed = await call<{ items: { id: string; status: string }[] }>(
    base.api,
    base.account,
    "GET",
    `/posSale/organizations/${base.organization.id}/pos-sales`
  )
  const seeded = listed.items.find((i) => i.id === sale.saleId)
  if (seeded?.status !== "COMPLETED")
    throw new Error(`capture: the seeded sale ended ${seeded?.status ?? "missing"}, not COMPLETED`)
  await base.api.dispose()
})

test("capture the tenant app: POS sale cancelled from the history", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  // The capture seeds one abandoned sale per combination and clicks Cancel on each; the last one is checked
  // below, so a screen that only looks cancelled fails the run.
  const lastSaleId = await capturePosSaleCancel(browser, base)
  await browser.close()
  const listed = await call<{ items: { id: string; status: string }[] }>(
    base.api,
    base.account,
    "GET",
    `/posSale/organizations/${base.organization.id}/pos-sales`
  )
  const seeded = listed.items.find((i) => i.id === lastSaleId)
  if (seeded?.status !== "CANCELLED")
    throw new Error(`capture: the seeded sale ended ${seeded?.status ?? "missing"}, not CANCELLED`)
  await base.api.dispose()
})

test("capture the tenant app: App Mode switcher", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  // The switcher renders only when the organization has a published application to offer modes from.
  seedWorkspaceApplication(base.organization.id)
  const browser = await chromium.launch()
  await captureModeSwitcher(browser, base)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: App Mode saved preference", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureModePreference(browser, base)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: default-mode landing", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureDefaultLanding(browser, base)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: POS layout frame", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await capturePosFrame(browser, base)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: sidebar states", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureSidebarStates(browser, base)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: sidebar organisation combobox", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureSidebarOrgCombobox(browser, base)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: POS receipt", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  // The sale is seeded through the API on the fresh organization: the receipt needs a sale, not a
  // cashier, and the POS screen's own flow is covered by the e2e specs.
  const sale = await seedCompletedPosSale(
    base.api,
    base.account,
    base.organization.id
  )
  const browser = await chromium.launch()
  await capturePosReceipt(browser, base, sale)
  await browser.close()
  await base.api.dispose()
})

/**
 * #1617: the printable invoice. It is the document behind the Print action on an invoice detail, so
 * no routed screen reaches it: the capture opens that action on a posted invoice and waits for
 * `#sales-invoice-document`, the element the document prints itself from. It asserts the document's
 * own title and the invoice number inside that element, so a document that rendered a heading and
 * nothing else fails here instead of being photographed as complete.
 */
async function captureSalesInvoicePrint(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account, organization } = base
  const orgId = organization.id
  const invoice = await seedDraftInvoice(api, account, orgId)
  // A draft holds no number until it is issued (#2145): post it and read the number the document got.
  const invoiceNumber = await postDraftInvoice(
    api,
    account,
    orgId,
    invoice.invoiceId
  )
  for (const locale of LOCALES) {
    const copyFor = copyLocale("sales-invoice", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        await page.goto(
          `${WEB_URL}/organization/${orgId}/sales-invoices/${invoice.invoiceId}`,
          { waitUntil: "load" }
        )
        await page
          .getByRole("button", {
            name: copyFor("ui.print.action"),
            exact: true,
          })
          .first()
          .click({ timeout: STEP_TIMEOUT_MS })
        const document = page.locator("#sales-invoice-document")
        await expect(document).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await expect(
          document.getByText(copyFor("ui.print.documentTitle"), { exact: true })
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await expect(
          document.getByText(invoiceNumber, { exact: false }).first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await document.scrollIntoViewIfNeeded()
        await page.waitForTimeout(400)
        const file = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.salesInvoicePrint.screen}.png`
        await page.screenshot({ path: resolve(OUT, file) })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: EXTRA_CAPTURES.salesInvoicePrint.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} sales-invoice-print (${size} bytes)`
        )
        await context.close()
      }
    }
  }
}

/**
 * #1936: the printable credit note. It has no detail screen, so the capture opens the Print action on
 * the list row that holds the note and waits for `#sales-credit-note-document`, the element the
 * document prints itself from. It asserts the note's own number inside that element, so a document
 * that rendered a heading and nothing else fails here instead of being photographed as complete.
 */
async function captureSalesCreditNotePrint(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account, organization } = base
  const orgId = organization.id
  const headers = { authorization: `Bearer ${account.accessToken}` }
  const post = async (path: string, data: unknown = {}) => {
    const res = await api.post(`${API_URL}${path}`, { headers, data })
    if (!res.ok())
      throw new Error(`capture seed ${path}: ${res.status()} ${await res.text()}`)
    return (await res.json()).data
  }
  const invoice = await seedDraftInvoice(api, account, orgId)
  await post(`/api/salesInvoice/organizations/${orgId}/sales-invoices/${invoice.invoiceId}/post`)
  const posted = await (
    await api.get(
      `${API_URL}/api/salesInvoice/organizations/${orgId}/sales-invoices/${invoice.invoiceId}`,
      { headers }
    )
  )
    .json()
    .then((body) => body.data)
  const note = await post(`/api/salesCreditNote/organizations/${orgId}/sales-credit-notes`, {
    salesInvoiceId: invoice.invoiceId,
    creditDate: new Date().toISOString().slice(0, 10),
    amountMinor: (BigInt(posted.outstandingAmount) / 2n).toString(),
    reason: "Capture seed credit",
  })
  await post(`/api/salesCreditNote/organizations/${orgId}/sales-credit-notes/${note.id}/post`)
  for (const locale of LOCALES) {
    const copyFor = copyLocale("sales-credit-note", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        await page.goto(`${WEB_URL}/organization/${orgId}/sales-credit-notes`, {
          waitUntil: "load",
        })
        await page
          .getByRole("button", { name: copyFor("ui.print.action"), exact: true })
          .first()
          .click({ timeout: STEP_TIMEOUT_MS })
        const document = page.locator("#sales-credit-note-document")
        await expect(document).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await expect(
          document.getByText(copyFor("ui.print.documentTitle"), { exact: true })
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await expect(
          document.getByText(note.number, { exact: false }).first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await document.scrollIntoViewIfNeeded()
        await page.waitForTimeout(400)
        const file = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.salesCreditNotePrint.screen}.png`
        await page.screenshot({ path: resolve(OUT, file) })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: EXTRA_CAPTURES.salesCreditNotePrint.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} sales-credit-note-print (${size} bytes)`
        )
        await context.close()
      }
    }
  }
}

test("capture the tenant app: sales credit note print document", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureSalesCreditNotePrint(browser, base)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: sales invoice print document", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureSalesInvoicePrint(browser, base)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: vendor bill create dialog", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  // A vendor, a confirmed order and a posted receipt: the dialog's line table needs the receipt, not a bill.
  const seed = await seedPostedReceipt(
    base.api,
    base.account,
    base.organization.id
  )
  const browser = await chromium.launch()
  await captureVendorBillCreateDialog(browser, base, seed)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: performance edit dialogs", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await capturePerformanceEditDialogs(browser, base)
  await browser.close()
  await base.api.dispose()
})

/**
 * #1353: the named transition actions. A SUBMITTED review's detail
 * header must offer Mark as reviewed and a DRAFT cycle's detail header
 * must offer Open cycle — before the fix both moves existed only as
 * the single unnamed option in the Edit dialog's Status select. The
 * shot is taken only once that button is visible, so a header without
 * the action fails instead of photographing the bug.
 */
async function capturePerformanceTransitionActions(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account, organization } = base
  const seed = await seedPerformanceDialogs(api, account, organization.id)
  const step = STEP_TIMEOUT_MS
  const screens = [
    {
      extra: EXTRA_CAPTURES.performanceReviewDetailTransition,
      actionKey: "review.transition.markReviewed.submitLabel",
      open: async (
        page: import("@playwright/test").Page,
        _copyFor: (key: string) => string
      ) => {
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/hr/reviews/${seed.reviewId}`,
          { waitUntil: "load" }
        )
      },
    },
    {
      extra: EXTRA_CAPTURES.performanceReviewCycleDetailOpen,
      actionKey: "reviewCycle.open.submitLabel",
      open: async (
        page: import("@playwright/test").Page,
        copyFor: (key: string) => string
      ) => {
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/hr/reviews`,
          { waitUntil: "load" }
        )
        await page
          .getByRole("tab", { name: copyFor("list.reviewCycles.title") })
          .click({ timeout: step })
        await page
          .getByText(seed.draftCycleName, { exact: true })
          .first()
          .click({ timeout: step })
      },
    },
  ] as const
  for (const locale of LOCALES) {
    const copyFor = copyLocale("performance", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const where = `${locale} ${scheme} ${viewportName}`
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        for (const { extra, actionKey, open } of screens) {
          console.log(`performance transitions ${where}: ${extra.screen}`)
          await open(page, copyFor)
          const action = page.getByRole("button", {
            name: copyFor(actionKey),
            exact: true,
          })
          await expect(action).toBeVisible({ timeout: step })
          await action.scrollIntoViewIfNeeded({ timeout: step })
          await page.waitForTimeout(400)
          const file = `${locale}-${scheme}-${viewportName}-${extra.screen}.png`
          await page.screenshot({ path: resolve(OUT, file) })
          const { size } = await stat(resolve(OUT, file))
          shots.push({
            file,
            screen: extra.screen,
            locale,
            scheme,
            viewport: viewportName,
            bytes: size,
          })
          console.log(
            `captured ${locale} ${scheme} ${viewportName} ${extra.screen} (${size} bytes)`
          )
        }
        await context.close()
      }
    }
  }
}

test("capture the tenant app: performance transition actions", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await capturePerformanceTransitionActions(browser, base)
  await browser.close()
  await base.api.dispose()
})

/**
 * #1425 (#1477): the draft leave-request and expense-claim details. The
 * fix is the header Submit action on a draft (new on leave detail,
 * create-or-update on expense detail), so each detail is opened on a
 * seeded DRAFT record and the shot is only taken once the Draft status
 * and both Submit and Cancel buttons are visible — a header without the
 * action fails here instead of photographing the bug. Its own group,
 * like the performance captures.
 */
async function captureDraftSubmitDetails(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account, organization } = base
  const seed = await seedDraftLeaveAndExpense(
    api,
    account,
    organization.id,
    account.id
  )
  const step = STEP_TIMEOUT_MS
  const screens = [
    {
      extra: EXTRA_CAPTURES.leaveRequestDetailDraft,
      namespace: "leave",
      draftKey: "labels.requestStatuses.DRAFT",
      path: `/organization/${organization.id}/hr/leave/${seed.leaveRequestId}`,
    },
    {
      extra: EXTRA_CAPTURES.expenseClaimDetailDraft,
      namespace: "expenses",
      draftKey: "labels.claimStatuses.DRAFT",
      path: `/organization/${organization.id}/hr/expenses/${seed.expenseClaimId}`,
    },
  ] as const
  for (const locale of LOCALES) {
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const where = `${locale} ${scheme} ${viewportName}`
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        for (const { extra, namespace, draftKey, path } of screens) {
          const copyFor = copyLocale(namespace, locale)
          console.log(`draft submit details ${where}: ${extra.screen}`)
          await page.goto(`${WEB_URL}${path}`, { waitUntil: "load" })
          await expect(
            page.getByText(copyFor(draftKey), { exact: true }).first()
          ).toBeVisible({ timeout: step })
          const submit = page.getByRole("button", {
            name: copyFor("actions.submit"),
            exact: true,
          })
          await expect(submit).toBeVisible({ timeout: step })
          await expect(
            page.getByRole("button", {
              name: copyFor("actions.cancel"),
              exact: true,
            })
          ).toBeVisible({ timeout: step })
          await submit.scrollIntoViewIfNeeded({ timeout: step })
          await page.waitForTimeout(400)
          const file = `${locale}-${scheme}-${viewportName}-${extra.screen}.png`
          await page.screenshot({ path: resolve(OUT, file) })
          const { size } = await stat(resolve(OUT, file))
          shots.push({
            file,
            screen: extra.screen,
            locale,
            scheme,
            viewport: viewportName,
            bytes: size,
          })
          console.log(
            `captured ${locale} ${scheme} ${viewportName} ${extra.screen} (${size} bytes)`
          )
        }
        await context.close()
      }
    }
  }
  // #1499: the open Submit dialog and the My HR leave card, en/ar.
  // Both printed raw ISO dates; the shot is only taken once the seeded
  // record is visible and no raw ISO date is on the surface.
  for (const locale of LOCALES) {
    const context = await browser.newContext({
      viewport: VIEWPORTS.desktop,
      colorScheme: "light",
      reducedMotion: "reduce",
      locale: browserContextLocale(locale),
    })
    await context.addInitScript(
      ({ token, lng }) => {
        localStorage.setItem("accessToken", token)
        localStorage.setItem("i18nextLng", lng)
      },
      { token: account.accessToken, lng: locale }
    )
    const page = await context.newPage()
    const leaveCopy = copyLocale("leave", locale)
    await page.goto(
      `${WEB_URL}/organization/${organization.id}/hr/leave/${seed.leaveRequestId}`,
      { waitUntil: "load" }
    )
    const submit = page.getByRole("button", {
      name: leaveCopy("actions.submit"),
      exact: true,
    })
    await expect(submit).toBeVisible({ timeout: step })
    await submit.click()
    await expect(
      page.getByText(leaveCopy("submit.title"), { exact: true })
    ).toBeVisible({ timeout: step })
    await expect(page.getByText(/2027-01-0[45]T/)).toHaveCount(0)
    await page.waitForTimeout(400)
    const dialogFile = `${locale}-light-desktop-${EXTRA_CAPTURES.leaveRequestSubmitDialog.screen}.png`
    await page.screenshot({ path: resolve(OUT, dialogFile) })
    const { size: dialogSize } = await stat(resolve(OUT, dialogFile))
    shots.push({
      file: dialogFile,
      screen: EXTRA_CAPTURES.leaveRequestSubmitDialog.screen,
      locale,
      scheme: "light",
      viewport: "desktop",
      bytes: dialogSize,
    })
    console.log(
      `captured ${locale} light desktop ${EXTRA_CAPTURES.leaveRequestSubmitDialog.screen} (${dialogSize} bytes)`
    )
    await page.goto(`${WEB_URL}/organization/${organization.id}/hr/me`, {
      waitUntil: "load",
    })
    const reason = page.getByText(seed.leaveReason, { exact: false }).first()
    await expect(reason).toBeVisible({ timeout: step })
    await expect(page.getByText(/2027-01-0[45]T/)).toHaveCount(0)
    await reason.scrollIntoViewIfNeeded({ timeout: step })
    await page.waitForTimeout(400)
    const cardFile = `${locale}-light-desktop-${EXTRA_CAPTURES.myHrLeaveCard.screen}.png`
    await page.screenshot({ path: resolve(OUT, cardFile) })
    const { size: cardSize } = await stat(resolve(OUT, cardFile))
    shots.push({
      file: cardFile,
      screen: EXTRA_CAPTURES.myHrLeaveCard.screen,
      locale,
      scheme: "light",
      viewport: "desktop",
      bytes: cardSize,
    })
    console.log(
      `captured ${locale} light desktop ${EXTRA_CAPTURES.myHrLeaveCard.screen} (${cardSize} bytes)`
    )
    await context.close()
  }
}

test("capture the tenant app: draft leave and expense submit actions", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureDraftSubmitDetails(browser, base)
  await browser.close()
  await base.api.dispose()
})

/**
 * #1478: the New review dialog with the Employee picker open. The field
 * used to be a plain text input bound to a UUID schema, so a real name
 * came back "Invalid UUID" and no employee-options request was ever made.
 * The shot is taken only once the seeded active employee is a visible
 * option in the open list, so a dialog without a working picker fails
 * here instead of photographing the bug.
 */
async function capturePerformanceReviewCreateDialog(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account, organization } = base
  const seed = await seedPerformanceDialogs(api, account, organization.id)
  const step = STEP_TIMEOUT_MS
  const extra = EXTRA_CAPTURES.performanceReviewCreateDialog
  for (const locale of LOCALES) {
    const copyFor = copyLocale("performance", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const where = `${locale} ${scheme} ${viewportName}`
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        console.log(`performance create dialog ${where}: ${extra.screen}`)
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/hr/reviews`,
          { waitUntil: "load" }
        )
        await page
          .getByRole("button", { name: copyFor("actions.create"), exact: true })
          .first()
          .click({ timeout: step })
        const dialog = page.getByRole("dialog")
        await expect(dialog).toBeVisible({ timeout: step })
        await expect(
          dialog.getByText(copyFor("review.create.title"), { exact: true }).first()
        ).toBeVisible({ timeout: step })
        await dialog.locator('[id="employeeId"]').click({ timeout: step })
        await expect(
          page.getByRole("option", { name: seed.employeeName })
        ).toBeVisible({ timeout: step })
        await page.waitForTimeout(400)
        const file = `${locale}-${scheme}-${viewportName}-${extra.screen}.png`
        await page.screenshot({ path: resolve(OUT, file) })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: extra.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} ${extra.screen} (${size} bytes)`
        )
        await context.close()
      }
    }
  }
}

/**
 * #1782: the three forms whose date field is a native `<input type="date">` and
 * whose validation message used to read "Date must be YYYY-MM-DD" - a format the
 * control neither shows (the browser draws `mm/dd/yyyy` under en-US) nor lets
 * the user type (its value is always ISO or empty).
 *
 * The message itself cannot be photographed: every one of these date fields is
 * optional and a native date input only ever yields "" or a valid ISO string,
 * so no keystroke produces the state that prints it. What the capture can
 * prove, and does, is the form as the user gets it - the field, its labels, and
 * no format instruction anywhere in the dialog - in both languages. The
 * wording is pinned by `form-validation-copy.test.ts` instead.
 */
async function captureDateFieldForms(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { account, organization } = base
  const step = STEP_TIMEOUT_MS
  // hr_onboarding and hr_training are off by default on a capture org; the
  // performance seed switches its own dependencies on, these two do not.
  for (const moduleKey of ["hr_core", "hr_onboarding", "hr_training"]) {
    await setModule(base.api, account, organization.id, moduleKey, true)
  }
  const forms = [
    {
      extra: EXTRA_CAPTURES.dateFieldChecklistCreate,
      path: "hr/checklists",
      namespace: "onboarding",
    },
    {
      extra: EXTRA_CAPTURES.dateFieldGoalCreate,
      path: "hr/goals",
      namespace: "performance",
    },
    {
      extra: EXTRA_CAPTURES.dateFieldCertificationCreate,
      path: "hr/certifications",
      namespace: "training",
    },
  ] as const
  for (const form of forms) {
    for (const locale of LOCALES) {
      const copyFor = copyLocale(form.namespace, locale)
      for (const scheme of SCHEMES) {
        for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
          const where = `${locale} ${scheme} ${viewportName}`
          const context = await browser.newContext({
            viewport,
            colorScheme: scheme,
            reducedMotion: "reduce",
            locale: locale === "ar" ? "ar" : "en-US",
          })
          await context.addInitScript(
            ({ token, lng }) => {
              localStorage.setItem("accessToken", token)
              localStorage.setItem("i18nextLng", lng)
            },
            { token: account.accessToken, lng: locale }
          )
          const page = await context.newPage()
          console.log(`${where}: ${form.extra.screen}`)
          await page.goto(
            `${WEB_URL}/organization/${organization.id}/${form.path}`,
            { waitUntil: "load" }
          )
          await page
            .getByRole("button", {
              name: copyFor("actions.create"),
              exact: true,
            })
            .first()
            .click({ timeout: step })
          const dialog = page.getByRole("dialog")
          await expect(dialog).toBeVisible({ timeout: step })
          // The date field is the subject of the shot: a dialog without one is
          // the wrong dialog, and failing here beats photographing it.
          const dateField = dialog.locator('input[type="date"]').first()
          await expect(dateField).toBeVisible({ timeout: step })
          // The defect was an instruction the widget cannot honour. A format
          // token under this form now fails the capture rather than the user.
          await expect(dialog.getByText(/YYYY-MM-DD/)).toHaveCount(0)
          await page.waitForTimeout(400)
          const file = `${locale}-${scheme}-${viewportName}-${form.extra.screen}.png`
          await page.screenshot({
            path: resolve(OUT, file),
            timeout: step,
            animations: "disabled",
          })
          const { size } = await stat(resolve(OUT, file))
          shots.push({
            file,
            screen: form.extra.screen,
            locale,
            scheme,
            viewport: viewportName,
            bytes: size,
          })
          console.log(`captured ${where} ${form.extra.screen} (${size} bytes)`)
          await context.close()
        }
      }
    }
  }
}

/**
 * #1390: the sales-order detail for an order whose lines were never classified.
 *
 * `arrangeBase` creates an organization with no tax configuration and this seed
 * builds an order in it, so every line is genuinely `TAX_NOT_CONFIGURED` - the
 * capture is not staged. It asserts the two things the fix is: the tax figure
 * prints no number rather than a zero, and the sentence under it says which of
 * the two happened, in the module's own words, in both languages.
 */
async function captureSalesOrderTaxStatus(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { account, organization } = base
  const seed = await seedConfirmedOrder(base.api, account, organization.id)
  const step = STEP_TIMEOUT_MS
  const extra = EXTRA_CAPTURES.salesOrderDetailTaxStatus
  for (const locale of LOCALES) {
    const copyFor = copyLocale("sales-order", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const where = `${locale} ${scheme} ${viewportName}`
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: locale === "ar" ? "ar" : "en-US",
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        console.log(`${where}: ${extra.screen}`)
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/sales-orders/${seed.orderId}`,
          { waitUntil: "load" }
        )
        await expect(page.locator("h1")).toBeVisible({ timeout: step })
        // No figure at all: a zero here is the defect the issue was filed for.
        await expect(page.getByTestId("order-tax-figure")).toHaveText(
          "\u2014",
          { timeout: step }
        )
        // And the sentence that says why, in this module's own words.
        await expect(
          page.getByText(copyFor("ui.taxNotConfigured"), { exact: true })
        ).toBeVisible({ timeout: step })
        await page.waitForTimeout(400)
        const file = `${locale}-${scheme}-${viewportName}-${extra.screen}.png`
        await page.screenshot({
          path: resolve(OUT, file),
          timeout: step,
          animations: "disabled",
        })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: extra.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(`captured ${where} ${extra.screen} (${size} bytes)`)
        await context.close()
      }
    }
  }
}

test("capture the tenant app: sales order tax status", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureSalesOrderTaxStatus(browser, base)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: date field forms", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureDateFieldForms(browser, base)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: performance review create dialog", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await capturePerformanceReviewCreateDialog(browser, base)
  await browser.close()
  await base.api.dispose()
})

/**
 * #1554: the create paths on the credit-note and customer-payment lists and the
 * paid-invoice credit reason. Two posted invoices are seeded through the real
 * API - one still owed, one paid in full through a posted customer payment -
 * so each picker shot is only taken once the owed invoice is a visible option
 * and the paid one is not offered, and the detail shot only once the disabled
 * credit action and its stated reason are on the page. A picker that offered
 * the paid invoice, or a detail that hid the action, fails here instead of
 * photographing the bug.
 */
async function captureSalesCreditCreatePaths(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account, organization } = base
  const orgId = organization.id
  const headers = { authorization: `Bearer ${account.accessToken}` }
  const post = async (path: string, data: unknown = {}) => {
    const res = await api.post(`${API_URL}${path}`, { headers, data })
    if (!res.ok())
      throw new Error(
        `capture seed ${path}: ${res.status()} ${await res.text()}`
      )
    return (await res.json()).data
  }
  const owed = await seedDraftInvoice(api, account, orgId)
  const owedNumber = await postDraftInvoice(api, account, orgId, owed.invoiceId)
  const paid = await seedDraftInvoice(api, account, orgId)
  const paidNumber = await postDraftInvoice(api, account, orgId, paid.invoiceId)
  const paidInvoice = await (
    await api.get(
      `${API_URL}/api/salesInvoice/organizations/${orgId}/sales-invoices/${paid.invoiceId}`,
      { headers }
    )
  )
    .json()
    .then((body) => body.data)
  const payment = await post(
    `/api/customerPayment/organizations/${orgId}/customer-payments`,
    {
      partyId: paidInvoice.partyId,
      paymentDate: new Date().toISOString().slice(0, 10),
      method: "cash",
      allocations: [
        {
          salesInvoiceId: paid.invoiceId,
          amountMinor: paidInvoice.outstandingAmount,
        },
      ],
    }
  )
  await post(
    `/api/customerPayment/organizations/${orgId}/customer-payments/${payment.id}/post`
  )
  // #1616: a third posted invoice with a posted credit note for part of
  // what it is owed, so its detail has a credited amount to show.
  const credited = await seedDraftInvoice(api, account, orgId)
  const creditedNumber = await postDraftInvoice(
    api,
    account,
    orgId,
    credited.invoiceId
  )
  const creditedInvoice = await (
    await api.get(
      `${API_URL}/api/salesInvoice/organizations/${orgId}/sales-invoices/${credited.invoiceId}`,
      { headers }
    )
  )
    .json()
    .then((body) => body.data)
  const creditAmount = (
    BigInt(creditedInvoice.outstandingAmount) / 2n
  ).toString()
  const note = await post(
    `/api/salesCreditNote/organizations/${orgId}/sales-credit-notes`,
    {
      salesInvoiceId: credited.invoiceId,
      creditDate: new Date().toISOString().slice(0, 10),
      amountMinor: creditAmount,
      reason: "Capture seed credit",
    }
  )
  await post(
    `/api/salesCreditNote/organizations/${orgId}/sales-credit-notes/${note.id}/post`
  )
  const step = STEP_TIMEOUT_MS
  const pickers = [
    {
      extra: EXTRA_CAPTURES.salesCreditNoteInvoicePicker,
      namespace: "sales-credit-note",
      path: `/organization/${orgId}/sales-credit-notes`,
    },
    {
      extra: EXTRA_CAPTURES.customerPaymentInvoicePicker,
      namespace: "customer-payment",
      path: `/organization/${orgId}/customer-payments`,
    },
  ] as const
  for (const locale of LOCALES) {
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const where = `${locale} ${scheme} ${viewportName}`
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        const shoot = async (screen: string) => {
          await page.waitForTimeout(400)
          const file = `${locale}-${scheme}-${viewportName}-${screen}.png`
          await page.screenshot({ path: resolve(OUT, file) })
          const { size } = await stat(resolve(OUT, file))
          shots.push({
            file,
            screen,
            locale,
            scheme,
            viewport: viewportName,
            bytes: size,
          })
          console.log(`captured ${where} ${screen} (${size} bytes)`)
        }
        for (const { extra, namespace, path } of pickers) {
          const copyFor = copyLocale(namespace, locale)
          console.log(`sales credit create paths ${where}: ${extra.screen}`)
          await page.goto(`${WEB_URL}${path}`, { waitUntil: "load" })
          await page
            .getByRole("button", {
              name: copyFor("ui.dialog.open"),
              exact: true,
            })
            .first()
            .click({ timeout: step })
          const dialog = page.getByRole("dialog")
          await expect(dialog).toBeVisible({ timeout: step })
          await expect(
            dialog
              .getByText(copyFor("ui.pick.description"), { exact: true })
              .first()
          ).toBeVisible({ timeout: step })
          await expect(
            dialog.getByText(owedNumber).first()
          ).toBeVisible({
            timeout: step,
          })
          await expect(dialog.getByText(paidNumber)).toHaveCount(0)
          await shoot(extra.screen)
        }
        const creditCopy = copyLocale("sales-credit-note", locale)
        console.log(
          `sales credit create paths ${where}: ${EXTRA_CAPTURES.salesInvoiceDetailPaid.screen}`
        )
        await page.goto(
          `${WEB_URL}/organization/${orgId}/sales-invoices/${paid.invoiceId}`,
          { waitUntil: "load" }
        )
        await expect(
          page
            .getByText(creditCopy("ui.dialog.paidReason"), { exact: true })
            .first()
        ).toBeVisible({ timeout: step })
        await expect(
          page.getByRole("button", {
            name: creditCopy("ui.dialog.open"),
            exact: true,
          })
        ).toBeDisabled({ timeout: step })
        await shoot(EXTRA_CAPTURES.salesInvoiceDetailPaid.screen)
        // #1936: the receipt for the payment that settled this invoice, opened from its detail. The
        // settled line is asserted before the shot, so a dialog that opened without a document fails
        // here instead of being photographed as an empty frame.
        const receiptCopy = copyLocale("sales-invoice", locale)
        console.log(
          `sales receipt ${where}: ${EXTRA_CAPTURES.salesInvoiceReceipt.screen}`
        )
        await page
          .getByRole("button", {
            name: receiptCopy("ui.receiptDocument.action"),
            exact: true,
          })
          .first()
          .click({ timeout: step })
        const receiptDialog = page.getByRole("dialog")
        await expect(receiptDialog).toBeVisible({ timeout: step })
        await expect(
          receiptDialog
            .getByText(receiptCopy("ui.receiptDocument.settled"), { exact: true })
            .first()
        ).toBeVisible({ timeout: step })
        await shoot(EXTRA_CAPTURES.salesInvoiceReceipt.screen)
        await page.keyboard.press("Escape")
        const invoiceCopy = copyLocale("sales-invoice", locale)
        console.log(
          `sales credit create paths ${where}: ${EXTRA_CAPTURES.salesInvoiceDetailCredited.screen}`
        )
        await page.goto(
          `${WEB_URL}/organization/${orgId}/sales-invoices/${credited.invoiceId}`,
          { waitUntil: "load" }
        )
        // The credited line itself, by its label - a detail that leaves
        // creditedAmount unrendered fails here instead of being shot.
        await expect(
          page.getByText(invoiceCopy("ui.credited"), { exact: true }).first()
        ).toBeVisible({ timeout: step })
        await expect(
          page.getByText(creditedNumber).first()
        ).toBeVisible({ timeout: step })
        await shoot(EXTRA_CAPTURES.salesInvoiceDetailCredited.screen)
        // #1644: the invoices list itself, on the same seeded org - the
        // search box, a seeded invoice row and the footer total must all
        // be on the page, or the parity claim fails here.
        console.log(
          `sales credit create paths ${where}: ${EXTRA_CAPTURES.salesInvoicesListParity.screen}`
        )
        await page.goto(`${WEB_URL}/organization/${orgId}/sales-invoices`, {
          waitUntil: "load",
        })
        await expect(
          page.getByPlaceholder(invoiceCopy("ui.searchPlaceholder"))
        ).toBeVisible({ timeout: step })
        // #2173: the list renders two layouts at once - the table, hidden below `md`, and the
        // card - so the first text match can be the hidden table cell. Same narrowing this file
        // already uses elsewhere (`.filter({ visible: true })`), not a looser wait.
        await expect(
          page
            .getByText(owedNumber)
            .filter({ visible: true })
            .first()
        ).toBeVisible({
          timeout: step,
        })
        await expect(
          page.getByText(invoiceCopy("ui.footerTotal"), { exact: false }).first()
        ).toBeVisible({ timeout: step })
        await shoot(EXTRA_CAPTURES.salesInvoicesListParity.screen)
        await context.close()
      }
    }
  }
}

test("capture the tenant app: sales credit create paths", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureSalesCreditCreatePaths(browser, base)
  await browser.close()
  await base.api.dispose()
})

/**
 * #1500: the Balances tab with no employee chosen yet. The shot is only
 * taken once the select-first empty copy is visible and the Employee
 * picker is open on the seeded active employee by name — the old
 * free-text UUID box (placeholder "Employee ID", no options) fails here
 * instead of being photographed.
 */
async function captureLeaveBalancesEmployeePicker(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account, organization } = base
  const seed = await seedDraftLeaveAndExpense(api, account, organization.id)
  const step = STEP_TIMEOUT_MS
  const extra = EXTRA_CAPTURES.leaveBalancesEmployeePicker
  const accrual = EXTRA_CAPTURES.leaveAccrualRun
  for (const locale of LOCALES) {
    const copyFor = copyLocale("leave", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const where = `${locale} ${scheme} ${viewportName}`
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        console.log(`leave balances picker ${where}: ${extra.screen}`)
        await page.goto(`${WEB_URL}/organization/${organization.id}/hr/leave`, {
          waitUntil: "load",
        })
        await page
          .getByRole("tab", {
            name: copyFor("page.tabs.balances"),
            exact: true,
          })
          .click({ timeout: step })
        await expect(
          page.getByText(copyFor("balance.selectEmployee.title"), {
            exact: true,
          })
        ).toBeVisible({ timeout: step })
        await expect(
          page.getByText(copyFor("balance.selectEmployee.description"), {
            exact: true,
          })
        ).toBeVisible({ timeout: step })
        // #1791: run the accrual from the Balances tab and photograph
        // the result — counts plus why skipped employees were skipped.
        // A panel that only showed a bare skip count fails here.
        await expect(
          page.getByText(copyFor("accrual.title"), { exact: true })
        ).toBeVisible({ timeout: step })
        await page
          .getByRole("button", { name: copyFor("accrual.runLabel") })
          .click({ timeout: step })
        await expect(
          page.getByText(copyFor("accrual.processedLabel"), { exact: true })
        ).toBeVisible({ timeout: step })
        await expect(
          page
            .getByText(copyFor("accrual.reasonsTitle"), { exact: true })
            .or(page.getByText(copyFor("accrual.noReasons"), { exact: true }))
        ).toBeVisible({ timeout: step })
        const accrualFile = `${locale}-${scheme}-${viewportName}-${accrual.screen}.png`
        await page.screenshot({ path: resolve(OUT, accrualFile) })
        const accrualStat = await stat(resolve(OUT, accrualFile))
        shots.push({
          file: accrualFile,
          screen: accrual.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: accrualStat.size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} ${accrual.screen} (${accrualStat.size} bytes)`
        )
        await page
          .locator('[id="leave-balance-employee"]')
          .click({ timeout: step })
        await expect(
          page.getByRole("option", { name: seed.employeeName })
        ).toBeVisible({ timeout: step })
        await page.waitForTimeout(400)
        const file = `${locale}-${scheme}-${viewportName}-${extra.screen}.png`
        await page.screenshot({ path: resolve(OUT, file) })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: extra.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} ${extra.screen} (${size} bytes)`
        )
        await context.close()
      }
    }
  }
}

test("capture the tenant app: leave balances employee picker", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureLeaveBalancesEmployeePicker(browser, base)
  await browser.close()
  await base.api.dispose()
})

/**
 * #1743: the rates panel on a signed-off ACTIVE code. The code is arranged through the API (a
 * statutory TEST kind with a rate, a sign-off and ACTIVE), because the state that matters only
 * exists after a person has signed the code off, and the capture has to show the screen in that
 * state rather than describe it.
 *
 * Two frames per combination: the panel with the rule stated, then the save asking first and
 * naming what it revokes. The second is the change; the first is why the question is not a
 * surprise.
 */
async function captureTaxRateSignOffWarning(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account, organization } = base
  const extra = EXTRA_CAPTURES.taxRateSignOffWarning
  const rule = EXTRA_CAPTURES.taxRateSignOffRule
  const step = STEP_TIMEOUT_MS
  await createSignedOffActiveTestTaxCode(api, account, organization.id, "TEST-VAT", 1000)
  for (const locale of LOCALES) {
    const copyFor = copyLocale("tax", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const where = `${locale} ${scheme} ${viewportName}`
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        console.log(`tax rate sign-off warning ${where}: ${rule.screen}, ${extra.screen}`)
        await page.goto(`${WEB_URL}/organization/${organization.id}/tax`, {
          waitUntil: "load",
        })
        await page
          .getByRole("button", { name: copyFor("codes.rates") })
          .click({ timeout: step })
        const rates = page.getByTestId("rates-TEST-VAT")
        await expect(rates).toBeVisible({ timeout: step })
        // The rule, by its own copy: a panel that renders without it fails here instead of being
        // photographed as if it were the warning.
        await expect(
          page.getByTestId("rate-signoff-rule-TEST-VAT")
        ).toHaveText(copyFor("codes.rateSignoffRuleDraft"), { timeout: step })
        await page.waitForTimeout(400)
        const ruleFile = `${locale}-${scheme}-${viewportName}-${rule.screen}.png`
        await page.screenshot({ path: resolve(OUT, ruleFile) })
        const ruleSize = (await stat(resolve(OUT, ruleFile))).size
        shots.push({
          file: ruleFile,
          screen: rule.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: ruleSize,
        })
        console.log(
          `captured ${where} ${rule.screen} (${ruleSize} bytes)`
        )

        // The question itself, opened the way a person opens it: Add rate, a figure, Save.
        await rates
          .getByRole("button", { name: copyFor("codes.addRate") })
          .click({ timeout: step })
        await rates
          .getByLabel(copyFor("codes.ratePercent"))
          .fill("12", { timeout: step })
        await rates
          .getByLabel(copyFor("codes.effectiveFrom"))
          .fill("2026-07-01", { timeout: step })
        await rates
          .getByRole("button", { name: copyFor("common.save") })
          .click({ timeout: step })
        const confirm = page.getByTestId("rate-signoff-confirm-TEST-VAT")
        await expect(confirm).toBeVisible({ timeout: step })
        // The panel, not the page. Two attempts at framing this from the viewport failed for the
        // same reason: the app scrolls an inner container, so `fullPage` photographs one screen
        // (run 50164111754) and `scrollIntoViewIfNeeded` moves only as far as the element's edge
        // requires (run 50182431476) - both ended mid-sentence at 390px. An element screenshot is
        // the thing under review - the rule, the figures and the question - and a fold cannot cut
        // it at any viewport.
        await page.waitForTimeout(400)
        const file = `${locale}-${scheme}-${viewportName}-${extra.screen}.png`
        await rates.screenshot({ path: resolve(OUT, file) })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: extra.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(`captured ${where} ${extra.screen} (${size} bytes)`)
        await context.close()
      }
    }
  }
}

/**
 * #2075: tax names reading through `name_translations` on the three tabs, en
 * and ar. Rows are seeded written with the map; the server mirrors `nameAr`
 * and the map, so a frame cannot tell map-read from legacy-read - the unit
 * test proves map-wins, these frames prove the rendered locale names and the
 * class form seeding from the map.
 */
async function captureTaxNameTranslations(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account, organization } = base
  const step = STEP_TIMEOUT_MS
  const code = await createActiveTestTaxCode(api, account, organization.id, "TEST-NT", 1000)
  await createTestTaxGroup(api, account, organization.id, "TEST-NT-G", code.id)
  await createTestTaxClass(api, account, organization.id, "TEST-NT-C")
  const frames = [
    { extra: EXTRA_CAPTURES.taxNameTranslationsCodes, tab: null, row: "tax-code-TEST-NT" },
    { extra: EXTRA_CAPTURES.taxNameTranslationsGroups, tab: "tax-tab-groups", row: "tax-group-TEST-NT-G" },
    { extra: EXTRA_CAPTURES.taxNameTranslationsClasses, tab: "tax-tab-classes", row: "tax-class-TEST-NT-C" },
  ] as const
  for (const locale of LOCALES) {
    const copyFor = copyLocale("tax", locale)
    const context = await browser.newContext({
      viewport: VIEWPORTS.desktop,
      colorScheme: "light",
      reducedMotion: "reduce",
      locale: browserContextLocale(locale),
    })
    await context.addInitScript(
      ({ token, lng }) => {
        localStorage.setItem("accessToken", token)
        localStorage.setItem("i18nextLng", lng)
      },
      { token: account.accessToken, lng: locale }
    )
    const page = await context.newPage()
    await page.goto(`${WEB_URL}/organization/${organization.id}/tax`, {
      waitUntil: "load",
    })
    const screen = page.getByTestId("tax-page")
    await expect(screen).toBeVisible({ timeout: step })
    for (const frame of frames) {
      if (frame.tab) await page.getByTestId(frame.tab).click({ timeout: step })
      const row = page.getByTestId(frame.row)
      await expect(row).toBeVisible({ timeout: step })
      await expect(row).toContainText(
        locale === "ar" ? "اختبار TEST-NT" : "TEST TEST-NT",
        { timeout: step }
      )
      if (frame.tab === "tax-tab-classes") {
        // The edit form seeds both name fields from the stored row.
        await row
          .getByRole("button", { name: copyFor("codes.edit") })
          .click({ timeout: step })
        await expect(page.getByLabel(copyFor("common.nameEn"))).toHaveValue(
          "TEST TEST-NT-C",
          { timeout: step }
        )
        await expect(page.getByLabel(copyFor("common.nameAr"))).toHaveValue(
          "اختبار TEST-NT-C",
          { timeout: step }
        )
      }
      await page.waitForTimeout(400)
      const file = `${locale}-light-desktop-${frame.extra.screen}.png`
      await screen.screenshot({ path: resolve(OUT, file) })
      const { size } = await stat(resolve(OUT, file))
      shots.push({
        file,
        screen: frame.extra.screen,
        locale,
        scheme: "light",
        viewport: "desktop",
        bytes: size,
      })
      console.log(`captured ${locale} light desktop ${frame.extra.screen} (${size} bytes)`)
    }
    await context.close()
  }
}

test("capture the tenant app: tax name translations", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureTaxNameTranslations(browser, base)
  await browser.close()
  await base.api.dispose()
})

/**
 * #2254: the rates panel on a DRAFT code carrying a mistaken 0.14% rate, with
 * the add-rate form open and 14 typed as a percent. One frame per locale: the
 * percent label renders visibly beside the typed value (asserted below — it
 * was aria-only in the first cut, so the frame showed a bare "14") and the
 * mistaken row offers its delete.
 */
async function captureTaxRatePercentEntry(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account, organization } = base
  const extra = EXTRA_CAPTURES.taxRatePercentEntry
  const step = STEP_TIMEOUT_MS
  await createDraftTestTaxCode(api, account, organization.id, "TEST-VAT", 14)
  for (const locale of LOCALES) {
    const copyFor = copyLocale("tax", locale)
    const context = await browser.newContext({
      viewport: VIEWPORTS.desktop,
      colorScheme: "light",
      reducedMotion: "reduce",
      locale: browserContextLocale(locale),
    })
    await context.addInitScript(
      ({ token, lng }) => {
        localStorage.setItem("accessToken", token)
        localStorage.setItem("i18nextLng", lng)
      },
      { token: account.accessToken, lng: locale }
    )
    const page = await context.newPage()
    console.log(`tax rate percent entry ${locale} light desktop: ${extra.screen}`)
    await page.goto(`${WEB_URL}/organization/${organization.id}/tax`, {
      waitUntil: "load",
    })
    await page
      .getByRole("button", { name: copyFor("codes.rates") })
      .click({ timeout: step })
    const rates = page.getByTestId("rates-TEST-VAT")
    await expect(rates).toBeVisible({ timeout: step })
    await expect(rates).toContainText("0.14%", { timeout: step })
    await expect(
      rates.getByRole("button", {
        name: copyFor("codes.deleteRate").replace("{rate}", "0.14%"),
      })
    ).toBeVisible({ timeout: step })
    await rates
      .getByRole("button", { name: copyFor("codes.addRate") })
      .click({ timeout: step })
    await rates
      .getByLabel(copyFor("codes.ratePercent"))
      .fill("14", { timeout: step })
    // The unit must be on screen with the value typed, not only in the
    // accessible name (#2254 author pixel verdict).
    await expect(
      rates.getByText(copyFor("codes.ratePercent"), { exact: true })
    ).toBeVisible({ timeout: step })
    await page.waitForTimeout(400)
    const file = `${locale}-light-desktop-${extra.screen}.png`
    await rates.screenshot({ path: resolve(OUT, file) })
    const { size } = await stat(resolve(OUT, file))
    shots.push({
      file,
      screen: extra.screen,
      locale,
      scheme: "light",
      viewport: "desktop",
      bytes: size,
    })
    console.log(`captured ${locale} light desktop ${extra.screen} (${size} bytes)`)
    await context.close()
  }
}

test("capture the tenant app: tax rate percent entry", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureTaxRatePercentEntry(browser, base)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: tax rate sign-off warning", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureTaxRateSignOffWarning(browser, base)
  await browser.close()
  await base.api.dispose()
})

/**
 * Last, so it lists whatever the groups above actually produced. A group that failed names itself
 * in the run; the index then shows which images are missing instead of implying a complete set.
 */
/**
 * #1936: the printable sales order.
 *
 * The order detail screen holds the whole order, so the document opens from its Print action and reads
 * nothing new. The capture opens that action on a seeded confirmed order and waits for
 * `#sales-order-document`, then for the order's own number inside it - the two things a blank or
 * mis-mounted document would fail.
 */
async function captureSalesOrderPrint(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { account, organization } = base
  const seed = await seedConfirmedOrder(base.api, account, organization.id)
  const step = STEP_TIMEOUT_MS
  const extra = EXTRA_CAPTURES.salesOrderPrint
  for (const locale of LOCALES) {
    const copyFor = copyLocale("sales-order", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const where = `${locale} ${scheme} ${viewportName}`
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        console.log(`${where}: ${extra.screen}`)
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/sales-orders/${seed.orderId}`,
          { waitUntil: "load" }
        )
        await expect(page.locator("h1")).toBeVisible({ timeout: step })
        await page
          .getByRole("button", { name: copyFor("ui.print.action"), exact: true })
          .first()
          .click({ timeout: step })
        const document = page.locator("#sales-order-document")
        await expect(document).toBeVisible({ timeout: step })
        await expect(
          document.getByText(copyFor("ui.print.documentTitle"), { exact: true })
        ).toBeVisible({ timeout: step })
        await expect(
          document.getByText(seed.orderNumber, { exact: false }).first()
        ).toBeVisible({ timeout: step })
        await document.scrollIntoViewIfNeeded()
        await page.waitForTimeout(400)
        const file = `${locale}-${scheme}-${viewportName}-${extra.screen}.png`
        await page.screenshot({ path: resolve(OUT, file) })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: extra.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(`captured ${where} ${extra.screen} (${size} bytes)`)
        await context.close()
      }
    }
  }
}

test("capture the tenant app: sales order print document", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureSalesOrderPrint(browser, base)
})

test("write the capture index", async () => {
  // Sharded (#1963): this test lands in one shard and would judge a quarter of the set as
  // missing the rest. The merge job writes the index on the merged set instead, from the
  // shots.json fragments each shard leaves; the missing/unexpected verdict moves with it.
  test.skip(
    Boolean(CAPTURE_SHARD),
    "sharded run: the merge job writes the index on the merged set (#1963)"
  )
  await mkdir(OUT, { recursive: true })
  // Both halves of the manifest are read off the disk, not off what the groups reported: a file is
  // the only proof a shot happened, and a group that died mid-way can have reported less than it
  // wrote or the other way round.
  const present = (await readdir(OUT)).filter((file) => file.endsWith(".png"))
  const missing = expectedFiles.filter((file) => !present.includes(file))
  // A file on disk the expected set does not name is a capture somebody added without declaring
  // it. Without this the index would quietly ignore it.
  const unexpected = present.filter((file) => !expectedFiles.includes(file))
  const lines = [
    "# Tenant app captures",
    "",
    "Generated by `.github/workflows/captures.yml` (see `docs/ops/ui-captures.md`).",
    "Open the artifact, look at every image, then link it from the PR.",
    "",
    `Expected ${expectedFiles.length} images, on disk ${present.length}, reported by the groups ${shots.length}.`,
    "",
    ...(missing.length
      ? [
          `## Missing (${missing.length})`,
          "",
          "A group failed or timed out before these were taken. The run names the group; this list",
          "says what the artifact is short of, so a smaller set is never read as a complete one.",
          "",
          ...missing.map((file) => `- \`${file}\``),
          "",
        ]
      : []),
    ...(unexpected.length
      ? [
          `## Unexpected (${unexpected.length})`,
          "",
          "These files are in the artifact but no declared capture produces them. Declare the",
          "picture in SCREENS or EXTRA_CAPTURES, or delete it.",
          "",
          ...unexpected.map((file) => `- \`${file}\``),
          "",
        ]
      : []),
    "| screen | locale | scheme | viewport | file |",
    "| --- | --- | --- | --- | --- |",
    ...shots.map(
      (s) =>
        `| ${s.screen} | ${s.locale} | ${s.scheme} | ${s.viewport} | \`${s.file}\` |`
    ),
    "",
  ]
  await writeFile(resolve(OUT, "index.md"), lines.join("\n"), "utf8")
  // Written before the assertions, so the artifact carries both lists even when this fails.
  expect(
    missing,
    `the artifact is missing ${missing.length} of ${expectedFiles.length} images`
  ).toEqual([])
  expect(
    unexpected,
    `the artifact holds ${unexpected.length} images no declared capture produces`
  ).toEqual([])
})

/**
 * #2170: the credit-note dialog the sales-returns list opens. It has no route of its own - it is a
 * dialog behind the row action on a posted return - so the capture seeds that return with its
 * posted, partly-owed invoice, opens the action and waits for the dialog.
 *
 * It asserts the two things the picture has to be worth: the dialog is the credit-note form (its
 * amount field, which is the one control every locale has), and the invoice named inside it is the
 * seeded invoice. A dialog that opened on the wrong invoice, or on none, fails here instead of
 * being photographed as if it were right.
 */
async function captureSalesReturnCreditNote(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { api, account, organization } = base
  const orgId = organization.id
  const seeded = await seedPostedReturnWithOwedInvoice(api, account, orgId)
  for (const locale of LOCALES) {
    const copyFor = copyLocale("sales-return", locale)
    const noteCopy = copyLocale("sales-credit-note", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        await page.goto(`${WEB_URL}/organization/${orgId}/sales-returns`, {
          waitUntil: "load",
        })
        // Both layouts are in the DOM at once - the table is `hidden md:block`, the cards are
        // `md:hidden` - so a bare `.first()` resolves to the table's copy of the number and, on a
        // phone, waits on a hidden element until it times out. Ask for the one that is visible.
        await expect(
          page
            .getByText(seeded.returnNumber, { exact: false })
            .filter({ visible: true })
            .first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        // The row with its action, while the dialog is still shut (#2170). Taken here rather than
        // from the documents group because that group arranges no sales data and would photograph
        // the empty state, and taken before the click because the modal blurs its backdrop.
        await page.waitForTimeout(400)
        const rowFile = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.salesReturnRow.screen}.png`
        await page.screenshot({ path: resolve(OUT, rowFile) })
        const rowSize = (await stat(resolve(OUT, rowFile))).size
        shots.push({
          file: rowFile,
          screen: EXTRA_CAPTURES.salesReturnRow.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: rowSize,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} sales-returns-row (${rowSize} bytes)`
        )
        await page
          .getByRole("button", {
            name: copyFor("ui.creditNote.action"),
            exact: true,
          })
          .first()
          .click({ timeout: STEP_TIMEOUT_MS })
        // The amount field is the credit-note dialog's own control; waiting for it is waiting for
        // the dialog, in every locale, without depending on a sentence that carries a number.
        const amount = page.getByLabel(noteCopy("ui.dialog.amount"))
        await expect(amount).toBeVisible({ timeout: READY_TIMEOUT_MS })
        // The dialog has to be about THIS return's invoice, not some other invoice on the list.
        await expect(
          page.getByText(seeded.invoiceNumber, { exact: false }).first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await page.waitForTimeout(400)
        const file = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.salesReturnCreditNote.screen}.png`
        await page.screenshot({ path: resolve(OUT, file) })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: EXTRA_CAPTURES.salesReturnCreditNote.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} sales-return-credit-note (${size} bytes)`
        )
        await context.close()
      }
    }
  }
}

test("capture the tenant app: sales return credit note dialog", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureSalesReturnCreditNote(browser, base)
  await browser.close()
  await base.api.dispose()
})

/**
 * The purchase-return dialog (#2205). No route reaches it: it is behind the Returns action on a
 * posted receipt row, and its list is empty until a return exists, so the seeder writes a bill and a
 * posted return first. The frame is taken in the state a person types into - the new-return form,
 * whose five-column table is the widest thing the dialog has ever held - after asserting the posted
 * return is on the list, so a dialog that opened on nothing fails instead of photographing an empty
 * shell.
 */
async function capturePurchaseReturnReceiptDialog(
  browser: import("@playwright/test").Browser,
  base: Base,
  seed: PostedPurchaseReturnSeed
) {
  const { account, organization } = base
  for (const locale of LOCALES) {
    const panelCopy = copyLocale("purchase-receipt", locale)
    const returnCopy = copyLocale("purchase-return", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/purchase-orders/${seed.orderId}`,
          { waitUntil: "load" }
        )
        await page
          .getByRole("button", { name: panelCopy("ui.returns"), exact: true })
          .first()
          .click({ timeout: STEP_TIMEOUT_MS })
        const dialog = page.getByRole("dialog")
        await expect(dialog).toBeVisible({ timeout: READY_TIMEOUT_MS })
        // The posted return this seed wrote: the list state is what proves the dialog is about this
        // receipt rather than about an empty one.
        await expect(
          dialog.getByText(seed.returnNumber, { exact: false }).first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        // The form state: the five-column table a person types quantities into.
        await dialog
          .getByRole("button", { name: returnCopy("ui.new"), exact: true })
          .first()
          .click({ timeout: STEP_TIMEOUT_MS })
        await expect(
          dialog.getByText(returnCopy("ui.billedLeft"), { exact: true }).first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await expect(
          dialog.getByLabel(returnCopy("ui.quantity")).first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await page.waitForTimeout(400)
        const file = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.purchaseReturnReceiptDialog.screen}.png`
        // The frame is written before the assertions: a red capture that leaves no picture is a
        // red nobody can read. The test still fails, so the frame is evidence, not a pass.
        await page.screenshot({ path: resolve(OUT, file) })
        await expectDialogContentFits(
          page,
          dialog,
          `purchase-return dialog ${locale} ${scheme} ${viewportName}`
        )
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: EXTRA_CAPTURES.purchaseReturnReceiptDialog.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} purchase-return-receipt-dialog (${size} bytes)`
        )
        await context.close()
      }
    }
  }
}

test("capture the tenant app: purchase return receipt dialog", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  // A vendor, a confirmed order, a posted receipt, a posted bill and a posted return of 4 of the 10.
  const seed = await seedPostedPurchaseReturn(
    base.api,
    base.account,
    base.organization.id
  )
  const browser = await chromium.launch()
  await capturePurchaseReturnReceiptDialog(browser, base, seed)
  await browser.close()
  await base.api.dispose()
})

/**
 * The supplier credit-note create dialog (#2205). It is behind the Record credit note action on the
 * pending row of the credit-note list, and that row only exists for a posted return against billed
 * goods - which is the seeder above. The frame asserts the bill number the note credits, so a table
 * that rendered the return number in the bill column fails here instead of looking complete.
 */
async function captureSupplierCreditNoteCreateDialog(
  browser: import("@playwright/test").Browser,
  base: Base,
  seed: PostedPurchaseReturnSeed
) {
  const { account, organization } = base
  for (const locale of LOCALES) {
    const copyFor = copyLocale("supplier-credit-note", locale)
    // "Net credit ({currency})": the label carries the currency, so only its stem is known here.
    const creditValueStem = copyFor("ui.dialog.creditValue").split("{")[0]!
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/supplier-credit-notes`,
          { waitUntil: "load" }
        )
        await page
          .getByRole("button", {
            name: copyFor("ui.pending.record"),
            exact: true,
          })
          .first()
          .click({ timeout: STEP_TIMEOUT_MS })
        const dialog = page.getByRole("dialog")
        await expect(dialog).toBeVisible({ timeout: READY_TIMEOUT_MS })
        // The dialog is about this return: its title carries the return number.
        await expect(
          dialog.getByText(seed.returnNumber, { exact: false }).first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        // The bill column: the document the credit is measured against.
        await expect(
          dialog.getByText(seed.billNumber, { exact: false }).first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await expect(
          dialog.getByLabel(creditValueStem, { exact: false }).first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await page.waitForTimeout(400)
        const file = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.supplierCreditNoteCreateDialog.screen}.png`
        await page.screenshot({ path: resolve(OUT, file) })
        await expectDialogContentFits(
          page,
          dialog,
          `supplier credit-note dialog ${locale} ${scheme} ${viewportName}`
        )
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: EXTRA_CAPTURES.supplierCreditNoteCreateDialog.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} supplier-credit-note-create-dialog (${size} bytes)`
        )
        await context.close()
      }
    }
  }
}

test("capture the tenant app: supplier credit note create dialog", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const seed = await seedPendingSupplierCreditNote(
    base.api,
    base.account,
    base.organization.id
  )
  const browser = await chromium.launch()
  await captureSupplierCreditNoteCreateDialog(browser, base, seed)
  await browser.close()
  await base.api.dispose()
})

/**
 * The billing receipt dialog (#2205). It is behind the Receipt action on a paid invoice row in
 * Settings -> Billing, and the capture database has no paid invoice until the fixture writes one, so
 * the seed runs the fixture for this organization first. The frame asserts the invoice's own number,
 * a line description and the total, so a receipt that rendered a skeleton or a load error fails here.
 */
async function captureBillingReceiptDialog(
  browser: import("@playwright/test").Browser,
  base: Base,
  seed: { invoiceId: string; number: string }
) {
  const { account, organization } = base
  for (const locale of LOCALES) {
    const copyFor = copyLocale("organization", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/settings/billing`,
          { waitUntil: "load" }
        )
        await page
          .getByRole("button", {
            name: copyFor("billing.receiptView.viewReceipt"),
            exact: true,
          })
          .first()
          .click({ timeout: STEP_TIMEOUT_MS })
        const dialog = page.getByRole("dialog")
        await expect(dialog).toBeVisible({ timeout: READY_TIMEOUT_MS })
        // The invoice this receipt is for, and the figures the dialog prints.
        await expect(
          dialog.getByText(seed.number, { exact: false }).first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await expect(
          dialog.getByText("Capture Billing monthly", { exact: false }).first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await expect(
          dialog
            .getByText(copyFor("billing.receiptView.total"), { exact: true })
            .first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await page.waitForTimeout(400)
        const file = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.billingReceiptDialog.screen}.png`
        await page.screenshot({ path: resolve(OUT, file) })
        await expectDialogContentFits(
          page,
          dialog,
          `billing receipt dialog ${locale} ${scheme} ${viewportName}`
        )
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: EXTRA_CAPTURES.billingReceiptDialog.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} billing-receipt-dialog (${size} bytes)`
        )
        await context.close()
      }
    }
  }
}

test("capture the tenant app: billing receipt dialog", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  // One paid invoice on this capture's own organization, written by the test-support fixture.
  const seed = seedPaidBillingInvoice(base.organization.id)
  const browser = await chromium.launch()
  await captureBillingReceiptDialog(browser, base, seed)
  await browser.close()
  await base.api.dispose()
})

/**
 * Plan and billing while the subscription is trialing (#2253): the Trial badge beside the plan name
 * and the trial end date under it. The routed billing capture cannot show either - its organization
 * is on the e2e default Max plan, active rather than trialing - so the seed puts this capture's own
 * organization on trial first, through the same test-support fixture as the receipt dialog above.
 * The badge is asserted before the frame is taken: that assertion is the point of the scene, so a
 * non-trialing organization fails here instead of photographing the active state a second time.
 */
async function captureBillingTrial(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { account, organization } = base
  for (const locale of LOCALES) {
    const copyFor = copyLocale("organization", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        await page.goto(
          `${WEB_URL}/organization/${organization.id}/settings/billing`,
          { waitUntil: "load" }
        )
        await expect(page.locator("h1")).toBeVisible({
          timeout: READY_TIMEOUT_MS,
        })
        // The Trial badge itself, in this locale: the state the scene exists to photograph.
        await expect(
          page
            .getByText(copyFor("billing.trialStatus"), { exact: true })
            .first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await page.waitForTimeout(400)
        const file = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.billingTrial.screen}.png`
        await page.screenshot({ path: resolve(OUT, file) })
        const { size } = await stat(resolve(OUT, file))
        shots.push({
          file,
          screen: EXTRA_CAPTURES.billingTrial.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: size,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} billing-trial (${size} bytes)`
        )
        await context.close()
      }
    }
  }
}

test("capture the tenant app: billing trial", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  // This capture's own organization put on trial, written by the test-support fixture.
  seedTrialingBilling(base.organization.id)
  const browser = await chromium.launch()
  await captureBillingTrial(browser, base)
  await browser.close()
  await base.api.dispose()
})

/**
 * The shell banner for a suspended organization whose trial also lapsed (#2268): the
 * suspended/contact-support sentence with no Renew action, where the pre-fix banner said the
 * trial had ended and offered Renew - renewing does not lift a suspension. Two frames per combo,
 * because no single route renders both halves: the banner mounts in the dashboard layout and
 * settings routes bypass that layout entirely (`routes/organization/$orgId/route.tsx` returns a
 * bare outlet for settings), so the banner is shot on the shell route - shooting it on Settings
 * photographed a page the banner never mounts on, which is why the first head's scene timed out
 * on the sentence - and the status chip beside the slug, which rendered the raw status value so
 * the Arabic page read "Suspended" in English, is shot on Settings. No routed screen can show
 * either state as seeded - the capture organization is active - so the seed suspends this
 * capture's own organization and lapses its trial first, through the same test-support fixture
 * as the billing scenes above. The sentence, the localised chip and the absent Renew action are
 * asserted before each frame is taken: those assertions are the point of the scene, so a banner
 * that goes back to trial-ended (or a chip that goes back to English) fails here instead of
 * photographing the defect as if it were proof.
 */
async function captureSuspendedBanner(
  browser: import("@playwright/test").Browser,
  base: Base
) {
  const { account, organization } = base
  for (const locale of LOCALES) {
    const copyFor = copyLocale("organization", locale)
    for (const scheme of SCHEMES) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({
          viewport,
          colorScheme: scheme,
          reducedMotion: "reduce",
          locale: browserContextLocale(locale),
        })
        await context.addInitScript(
          ({ token, lng }) => {
            localStorage.setItem("accessToken", token)
            localStorage.setItem("i18nextLng", lng)
          },
          { token: account.accessToken, lng: locale }
        )
        const page = await context.newPage()
        // The shell route, where the dashboard layout mounts the banner: settings routes bypass
        // that layout, so the banner never renders there.
        await page.goto(`${WEB_URL}/organization/${organization.id}`, {
          waitUntil: "load",
        })
        // The suspended sentence itself, in this locale: suspension outranks the lapsed trial.
        await expect(
          page.getByText(copyFor("billing.banner.suspended"), { exact: true })
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        // No Renew action and no trial-ended sentence: renewing does not lift a suspension.
        await expect(
          page.getByRole("link", {
            name: copyFor("billing.banner.renew"),
            exact: true,
          })
        ).toHaveCount(0)
        await expect(
          page.getByText(copyFor("billing.banner.trialEnded"), { exact: true })
        ).toHaveCount(0)
        await page.waitForTimeout(400)
        const bannerFile = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.suspendedBanner.screen}.png`
        await page.screenshot({ path: resolve(OUT, bannerFile) })
        const bannerSize = (await stat(resolve(OUT, bannerFile))).size
        shots.push({
          file: bannerFile,
          screen: EXTRA_CAPTURES.suspendedBanner.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: bannerSize,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} suspended-banner (${bannerSize} bytes)`
        )
        // Settings, for the status chip beside the slug: the one place it renders, and a route
        // the banner never mounts on, so it is a second frame rather than the same one.
        await page.goto(`${WEB_URL}/organization/${organization.id}/settings`, {
          waitUntil: "load",
        })
        await expect(page.locator("h1")).toBeVisible({
          timeout: READY_TIMEOUT_MS,
        })
        // The status chip beside the slug, in this locale rather than the raw status value.
        await expect(
          page
            .getByText(copyFor("update.status.suspended"), { exact: true })
            .first()
        ).toBeVisible({ timeout: READY_TIMEOUT_MS })
        await page.waitForTimeout(400)
        const chipFile = `${locale}-${scheme}-${viewportName}-${EXTRA_CAPTURES.suspendedStatusChip.screen}.png`
        await page.screenshot({ path: resolve(OUT, chipFile) })
        const chipSize = (await stat(resolve(OUT, chipFile))).size
        shots.push({
          file: chipFile,
          screen: EXTRA_CAPTURES.suspendedStatusChip.screen,
          locale,
          scheme,
          viewport: viewportName,
          bytes: chipSize,
        })
        console.log(
          `captured ${locale} ${scheme} ${viewportName} suspended-status-chip (${chipSize} bytes)`
        )
        await context.close()
      }
    }
  }
}

test("capture the tenant app: suspended banner", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  // This capture's own organization suspended with its trial lapsed, written by the
  // test-support fixture: the exact shape #2268 was filed from.
  seedSuspendedBilling(base.organization.id)
  const browser = await chromium.launch()
  await captureSuspendedBanner(browser, base)
  await browser.close()
  await base.api.dispose()
})

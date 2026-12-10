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
  createOrganization,
  getViewerRoleId,
  inviteMember,
  registerAccount,
  setModule,
  uniqueId,
} from "../support/api.ts"
import { copyLocale } from "../support/copy.ts"
import {
  seedAdjustmentWithDifference,
  seedConfirmedAdjustmentWithDifference,
} from "../support/inventory-adjustment.ts"
import { seedDraftInvoice } from "../support/sales.ts"
import { seedWorkspaceApplication } from "../support/workspace.ts"
import {
  expectCaptureSettled,
  expectScreenRendered,
} from "./assert-rendered.ts"
import { API_URL, REPO_ROOT, WEB_URL, WEB_ROOT } from "../support/env.ts"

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
const LOCALES = ["en", "ar"] as const
const SCHEMES = ["light", "dark"] as const
const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
} as const

/**
 * The screens this app owns that a UI PR can change. Add one entry per screen worth reviewing.
 * `path` takes the captured organization, plus a warehouse the harness creates first, because
 * the location list lives under one.
 */
type CaptureScreen = {
  slug: string
  path: (ctx: { orgId: string; warehouseId: string }) => string
  ready: string
  /** Shoots this screen on another organization; defaults to the captured one (#1075). */
  orgId?: string
}

const SCREENS: CaptureScreen[] = [
  {
    slug: "dashboard",
    path: ({ orgId }) => `/organization/${orgId}`,
    // The screen's own page heading, not the app shell: `#root > *` resolves as soon as React
    // mounts and would photograph a skeleton (review on #1055).
    ready: "h1",
  },

  // The mode workspace screen (P5 #736): the application an organization is assigned, rendered as
  // a mode with its sections and destinations. #1075 asked for the populated layout rather than
  // the empty state, so this screen is shot on its own organization, seeded with a published
  // application, while every other screen keeps the fresh organization a new customer sees first.
  // The items list on the capture's fresh organization is always the first-run empty state
  // (#955): the screen a new organization meets first, and the one #955 changed.
  {
    slug: "items",
    path: ({ orgId }) => `/organization/${orgId}/items`,
    ready: "h1",
  },
  {
    slug: "workspace",
    path: ({ orgId }) => `/organization/${orgId}/workspace`,
    ready: "h1",
  },
  // The sales invoices list is where a user picks between creating an invoice and ringing up a
  // quick sale, so a change to which header action does what has to be visible here (#952).
  {
    slug: "sales-invoices",
    path: ({ orgId }) => `/organization/${orgId}/sales-invoices`,
    ready: "h1",
  },
  // Both module screens. `modules` is where a module is switched off, and the refusal is the thing
  // a reviewer has to see when an entitlement rule changes; `features` is the per-feature switches
  // beside it. One did not replace the other: both routes exist.
  {
    slug: "modules",
    path: ({ orgId }) => `/organization/${orgId}/settings/modules`,
    ready: "h1",
  },
  {
    slug: "features",
    path: ({ orgId }) => `/organization/${orgId}/settings/features`,
    ready: "h1",
  },

  // The five inventory master-data lists (#1177). Each one now says a request failed and offers a
  // retry instead of rendering its first-run copy, so a change to that wiring has to be visible
  // here. The normal-state picture is unchanged by that wiring: the failure itself is photographed
  // by the e2e cases in `query-error-states.e2e.ts`, which attach one screenshot per screen.
  {
    slug: "units",
    path: ({ orgId }) => `/organization/${orgId}/units`,
    ready: "h1",
  },
  {
    slug: "unit-collections",
    path: ({ orgId }) => `/organization/${orgId}/unit-collections`,
    ready: "h1",
  },
  {
    slug: "item-categories",
    path: ({ orgId }) => `/organization/${orgId}/item-categories`,
    ready: "h1",
  },
  {
    slug: "warehouses",
    path: ({ orgId }) => `/organization/${orgId}/warehouses`,
    ready: "h1",
  },
  {
    slug: "locations",
    path: ({ orgId, warehouseId }) =>
      `/organization/${orgId}/warehouses/${warehouseId}/locations`,
    ready: "h1",
  },
  // The two inventory operations lists (#1177 slice 2). Both now say a request failed and offer a
  // retry instead of rendering their empty copy, so a change to that wiring has to be visible here.
  {
    slug: "stock-movements",
    path: ({ orgId }) => `/organization/${orgId}/stock-movements`,
    ready: "h1",
  },
  {
    slug: "inventory-adjustments",
    path: ({ orgId }) => `/organization/${orgId}/inventory-adjustments`,
    ready: "h1",
  },
  // The two order lists that share the pagination block (#1236). Both passed literal English copy
  // into `DataTablePagination`, so a change to that copy has to be visible in both languages. The
  // pagination block renders on an empty list too, which is what these two screens photograph.
  //
  // They are also the first two of the five document lists wired for #1177 slice 3: each says the
  // request failed and offers a retry instead of rendering its empty copy, so a change to that
  // wiring has to be visible here as well.
  {
    slug: "purchase-orders",
    path: ({ orgId }) => `/organization/${orgId}/purchase-orders`,
    ready: "h1",
  },
  {
    slug: "sales-orders",
    path: ({ orgId }) => `/organization/${orgId}/sales-orders`,
    ready: "h1",
  },
  {
    slug: "boms",
    path: ({ orgId }) => `/organization/${orgId}/boms`,
    ready: "h1",
  },
  {
    slug: "assembly-orders",
    path: ({ orgId }) => `/organization/${orgId}/assembly-orders`,
    ready: "h1",
  },
  {
    slug: "assembly-cost-types",
    path: ({ orgId }) => `/organization/${orgId}/assembly-cost-types`,
    ready: "h1",
  },
  // The organization and access screens (#1177 slice 4). Each list now says a request failed and
  // offers a retry instead of its empty copy, and each was added to the capture set here because
  // the wiring is per screen. The party list is one component behind two routes.
  {
    slug: "customers",
    path: ({ orgId }) => `/organization/${orgId}/customers`,
    ready: "h1",
  },
  {
    slug: "vendors",
    path: ({ orgId }) => `/organization/${orgId}/vendors`,
    ready: "h1",
  },
  {
    slug: "roles",
    path: ({ orgId }) => `/organization/${orgId}/roles`,
    ready: "h1",
  },
  {
    slug: "users",
    path: ({ orgId }) => `/organization/${orgId}/users`,
    ready: "h1",
  },
  {
    slug: "invitations",
    path: ({ orgId }) => `/organization/${orgId}/invitations`,
    ready: "h1",
  },
]

/**
 * Routes this app owns that the artifact deliberately does not photograph, as path prefixes, each
 * with the reason there is no picture. A route that is neither captured above nor listed here is a
 * route nobody decided about: `scripts/capture-coverage.ts` fails the captures job when a pull
 * request adds one, so a new screen announces itself instead of hiding behind images of other pages.
 */
export const NOT_CAPTURED: { prefix: string; reason: string }[] = []

/**
 * One capture test per group of screens (#1291). The set used to be a single test, so a slow
 * screen could eat the whole budget and leave an artifact with its last images missing and
 * nothing saying so (run 48634090536: 13.6 MB against 15.2 MB, every screen through the
 * adjustment dialogs captured, the rest lost to the timeout). Each group now arranges its own
 * account and organization and carries its own budget, so one slow group costs that group and
 * names itself in the run instead of taking the rest of the set with it.
 *
 * Image names and the `after/` layout are unchanged: the artifact index and the before/after
 * comparison do not care how many tests produced the files.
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

/** One group's budget. Five groups stay inside the job's 45 minutes even if every one of them hangs. */
const GROUP_TIMEOUT_MS = 8 * 60_000

/**
 * What the artifact must contain (#1291). The index compares this against the shots the groups
 * actually took, so a group that failed or timed out shows up as named missing files instead of an
 * artifact that merely looks smaller. Without it the detector only ever runs on a complete set,
 * which is a claim rather than evidence.
 */
type Combo = {
  locale: (typeof LOCALES)[number]
  scheme: (typeof SCHEMES)[number]
  viewport: keyof typeof VIEWPORTS
}

const ALL_COMBOS: Combo[] = LOCALES.flatMap((locale) =>
  SCHEMES.flatMap((scheme) =>
    (Object.keys(VIEWPORTS) as (keyof typeof VIEWPORTS)[]).map((viewport) => ({
      locale,
      scheme,
      viewport,
    }))
  )
)
/** The role dashboards are shot at desktop width only. */
const DESKTOP_COMBOS = ALL_COMBOS.filter(
  (combo) => combo.viewport === "desktop"
)
/** The two module states are one deliberate picture each, not a matrix. */
const ONE_COMBO: Combo[] = [
  { locale: "en", scheme: "light", viewport: "desktop" },
]

/**
 * The captures that are not a route of their own: a dialog opened from a list, the same screen on a
 * second record, the dashboard for each role, the two module states. Declared here and only here -
 * the helpers below take their slug and combinations from this constant - so a picture is added in
 * one place and the expected set follows. `SCREENS` stays the only place a routed screen is
 * declared, and both feed the expected set, so a screen added to one and not the other is
 * impossible rather than a false Missing section.
 */
const EXTRA_CAPTURES = {
  inventoryAdjustmentDetails: {
    screen: "inventory-adjustment-details",
    combos: ALL_COMBOS,
  },
  inventoryAdjustmentDetailsConfirmed: {
    screen: "inventory-adjustment-details-confirmed",
    combos: ALL_COMBOS,
  },
  inventoryAdjustmentDialog: {
    screen: "inventory-adjustment-dialog",
    combos: ALL_COMBOS,
  },
  dashboardOwner: { screen: "dashboard-owner", combos: DESKTOP_COMBOS },
  dashboardViewer: { screen: "dashboard-viewer", combos: DESKTOP_COMBOS },
  modulesBlocked: { screen: "modules-blocked", combos: ONE_COMBO },
  moduleLockedDeepLink: {
    screen: "module-locked-deep-link",
    combos: ONE_COMBO,
  },
} as const

const EXPECTED: { screen: string; combos: readonly Combo[] }[] = [
  ...SCREENS.map((screen) => ({ screen: screen.slug, combos: ALL_COMBOS })),
  ...Object.values(EXTRA_CAPTURES).map(({ screen, combos }) => ({
    screen,
    combos,
  })),
]

const expectedFiles = EXPECTED.flatMap(({ screen, combos }) =>
  combos.map(
    (combo) => `${combo.locale}-${combo.scheme}-${combo.viewport}-${screen}.png`
  )
)

type Base = Awaited<ReturnType<typeof arrangeBase>>
type Inventory = Awaited<ReturnType<typeof arrangeInventory>>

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

  return { api, account, organization, populated, warehouseId }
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

function buildScreens(
  base: Base,
  inventory: Inventory | null,
  slugs: readonly string[]
): CaptureScreen[] {
  const selected = SCREENS.filter((screen) => slugs.includes(screen.slug)).map(
    (screen): CaptureScreen =>
      screen.slug === "workspace"
        ? { ...screen, orgId: base.populated.id }
        : screen
  )
  if (!inventory) return selected
  return [
    ...selected,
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
          locale: locale === "ar" ? "ar" : "en-US",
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
            `captured ${locale} ${scheme} ${viewportName} ${screen.slug} (${size} bytes)`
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
          locale: locale === "ar" ? "ar" : "en-US",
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
  const browser = await chromium.launch()
  await captureScreens(
    browser,
    base,
    buildScreens(base, null, [
      "dashboard",
      "items",
      "workspace",
      "sales-invoices",
    ])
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
  const browser = await chromium.launch()
  await captureScreens(
    browser,
    base,
    buildScreens(base, null, ["modules", "features"])
  )
  await captureModulesBlocked(browser, base)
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
    buildScreens(base, null, [
      "units",
      "unit-collections",
      "item-categories",
      "warehouses",
      "locations",
    ])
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
    buildScreens(base, inventory, ["stock-movements", "inventory-adjustments"])
  )
  await captureAdjustmentDialog(browser, base)
  await browser.close()
  await base.api.dispose()
})

test("capture the tenant app: documents", async () => {
  test.setTimeout(GROUP_TIMEOUT_MS)
  await mkdir(OUT, { recursive: true })
  const base = await arrangeBase()
  const browser = await chromium.launch()
  await captureScreens(
    browser,
    base,
    buildScreens(base, null, [
      "purchase-orders",
      "sales-orders",
      "boms",
      "assembly-orders",
      "assembly-cost-types",
    ])
  )
  await browser.close()
  await base.api.dispose()
})

/**
 * Last, so it lists whatever the groups above actually produced. A group that failed names itself
 * in the run; the index then shows which images are missing instead of implying a complete set.
 */
test("write the capture index", async () => {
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

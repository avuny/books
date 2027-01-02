import { mkdir, stat, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { chromium, test, type Page } from "@playwright/test"

import { SITE_BLOCK_DEFAULTS, SITE_BLOCK_TYPES } from "@avuny/contracts/platform-admin"

import { expectScreenRendered } from "./assert-rendered.ts"
import { CAPTURE_ADMIN } from "./credentials.ts"
import { totpCode } from "./totp.ts"
import {
  CAPTURE_API_URL,
  seedDocument,
  seedOrganizationAppType,
  seedPublishedBusinessApplication,
} from "./seeds.ts"

/**
 * Screenshots of the back office for the UI review rule (2026-12-03, #479).
 *
 * Two combinations, not four, and the reason is in the product rather than in this file: the admin
 * app is English only in v1 (decision Q22, `apps/platform-web/src/i18n/i18n.ts`) and it has no dark
 * styles at all (no `dark:` class in `apps/platform-web/src`), so an Arabic or dark capture would be
 * the same image under a different name. Desktop and mobile are both captured.
 */

const APP_URL = process.env.PLATFORM_WEB_URL ?? "http://localhost:5274"
// The API is its own origin here, and the seeding below has to talk to it rather than to the app.
const API_URL = CAPTURE_API_URL
const OUT = resolve(process.cwd(), process.env.CAPTURE_OUT_DIR ?? "captures")

/**
 * A capture waits for a specific element, never for the network to go quiet: a screen that polls
 * never goes idle, and `waitForLoadState("networkidle")` then burns the whole test timeout instead
 * of failing (#1015, `docs/ops/ui-captures.md`).
 */
const READY_TIMEOUT_MS = 60_000

/**
 * Screens that exist to show seeded data are anchored on the data, not on the heading (review on
 * #1055). A heading renders on mount, so a capture that waits only for it can photograph a list that
 * is still empty, and the artifact then reads as evidence of a screen that failed to load. The
 * seeded thing itself is the only anchor that cannot pass while the content is missing.
 */
const waitForTableRow = async (page: Page) => {
  await page
    .locator("table tbody tr")
    .first()
    .waitFor({ state: "attached", timeout: READY_TIMEOUT_MS })
}

/**
 * The organisation record's app-type section (#1772) is anchored on its
 * selects: the heading renders while its queries are still in flight, so
 * only the two selects prove the wired section loaded real data. Since
 * #989 slice 1 it is also anchored on the seeded assignment row itself:
 * the seed assigns the published capture application to this organisation,
 * so a capture without that row would not prove the assignments list.
 */
const waitForAppTypeSection = async (page: Page) => {
  await page
    .getByRole("heading", { name: "App type and business application" })
    .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
  await page
    .locator("#org-app-type")
    .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
  await page
    .locator("#org-business-application")
    .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
  await page
    .locator('[data-testid="org-assignment-row"]')
    .first()
    .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
  // #989 slice 2: a non-primary row's action proves both row kinds rendered.
  await page
    .getByRole("button", { name: "Make primary" })
    .first()
    .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
}

/**
 * The app-types list (#1772 criteria 2, 6, 7) is anchored on the seeded rows
 * themselves: the populated Capture ERP type and the empty type's "No
 * business applications yet" row, so the capture cannot pass while the list
 * is still loading or the empty state renders as an error. The populated row
 * anchors on its key cell, not its name: the name cell renders the English
 * name and the Arabic name in one cell ("Capture ERP · …"), so no element's
 * text is exactly "Capture ERP" and an exact-text anchor on the name can
 * never match (the red on #1949 at c6abd361). The key cell holds only the
 * key, and the empty-state text is the whole of its cell.
 */
const waitForAppTypesList = async (page: Page) => {
  await page
    .getByText("capture-erp", { exact: true })
    .first()
    .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
  // Scoped to the seeded empty row itself: the deploy-seeded gym/dental
  // types are empty too, so an unscoped empty-state anchor would not prove
  // the capture-empty row reads as empty.
  await page
    .locator("table tbody tr")
    .filter({ hasText: "capture-empty" })
    .getByText("No business applications yet", { exact: true })
    .first()
    .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
}

/**
 * The Business Application editor is anchored on the versions list, which only renders once the
 * application has loaded: the revert control sits under it, and a capture that waits for the
 * heading would photograph the editor's loading state.
 */
const waitForVersionsList = async (page: Page) => {
  await page
    .locator("#ba-versions-title")
    .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
}

/** The settings screen is a form, so its seeded content is a field holding a value. */
const waitForFilledField = async (page: Page) => {
  await page.waitForFunction(
    () =>
      Array.from(document.querySelectorAll("input, textarea")).some(
        (element) => ((element as HTMLInputElement).value ?? "").trim() !== ""
      ),
    undefined,
    { timeout: READY_TIMEOUT_MS }
  )
}

/**
 * Content for the seeded blocks. The hero carries both locales on purpose: the admin app is English
 * only (Q22), but these are content fields for a bilingual product, so the artifact has to show the
 * Arabic inputs holding Arabic text and laid out right to left rather than two empty boxes.
 */

const SEED_BLOCK_DATA: Record<string, Record<string, unknown>> = {
  hero: {
    headline: {
      en: "Run the whole back office from one place",
      ar: "\u0623\u062f\u0631 \u0645\u0643\u062a\u0628\u0643 \u0627\u0644\u062e\u0644\u0641\u064a \u0643\u0644\u0647 \u0645\u0646 \u0645\u0643\u0627\u0646 \u0648\u0627\u062d\u062f",
    },
    subheadline: {
      en: "Modules, plans and invoices, set up once and shared by every organization.",
      ar: "\u0648\u062d\u062f\u0627\u062a \u0648\u062e\u0637\u0637 \u0648\u0641\u0648\u0627\u062a\u064a\u0631\u060c \u062a\u064f\u0636\u0628\u0637 \u0645\u0631\u0629 \u0648\u0627\u062d\u062f\u0629 \u0648\u062a\u064f\u0634\u0627\u0631\u0643 \u0628\u064a\u0646 \u0643\u0644 \u0627\u0644\u0645\u0624\u0633\u0633\u0627\u062a",
    },
  },
  // The rich text editor is only worth photographing with something in it: a paragraph with a bold
  // run, and a bullet list, so the artifact shows the editor's real state and not its empty one.
  rich_text: {
    blocks: [
      {
        kind: "paragraph",
        spans: [
          { text: "One price for the whole back office, ", bold: false, href: null },
          { text: "no add-ons", bold: true, href: null },
          { text: ".", bold: false, href: null },
        ],
      },
      {
        kind: "bullets",
        items: [
          { spans: [{ text: "Invoices and payments in one ledger", bold: false, href: null }] },
          { spans: [{ text: "Only the modules your plan includes", bold: false, href: null }] },
        ],
      },
    ],
  },
}

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  // The narrow end of the desktop range: the nav is one row here too, and #1008 is about a
  // destination hiding at this width rather than about the phone.
  "desktop-narrow": { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
} as const

/** The back-office screens a UI PR can change. */
const SCREENS = [
  { slug: "dashboard", path: "/dashboard" },
  // The new-organization defaults (#1088): a form, so it is anchored on a field holding a value.
  { slug: "settings", path: "/settings", ready: waitForFilledField },
  // The three screens below exist to show seeded data, so they wait for the data. The run seeds two
  // comparison rows, a page with a block of every type and the settings document before any of them
  // is photographed; a heading anchor would pass with every one of those still loading.
  { slug: "site-settings", path: "/site/settings", ready: waitForFilledField },
  { slug: "site-versions", path: "/site/versions" },
  // The pages list is the index of /site; /site/pages matches the editor route with pageId="pages".
  { slug: "site-pages", path: "/site", ready: waitForTableRow },
  { slug: "site-matrix", path: "/site/matrix", ready: waitForTableRow },
  { slug: "plans", path: "/plans" },
  { slug: "business-applications", path: "/business-applications" },
  // The app-types list (#1772): seeded rows, incl. an empty type, anchor it.
  { slug: "app-types", path: "/app-types", ready: waitForAppTypesList },
  { slug: "organizations", path: "/organizations" },
  { slug: "subscriptions", path: "/subscriptions" },
] as const

test("capture the back office", async () => {
  await mkdir(OUT, { recursive: true })

  const browser = await chromium.launch()
  const shots: { file: string; screen: string; viewport: string; bytes: number }[] = []

  for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
    const context = await browser.newContext({
      viewport,
      reducedMotion: "reduce",
      locale: "en-US",
    })
    const page = await context.newPage()

    // Sign in the real way: password, then the second factor, because the session is a cookie the
    // API sets and nothing else can mint it.
    await page.goto(`${APP_URL}/sign-in`)
    await page.locator('input[type="email"]').fill(CAPTURE_ADMIN.email)
    await page.locator('input[type="password"]').fill(CAPTURE_ADMIN.password)
    await page.getByRole("button").first().click()

    const codeInput = page.locator('input[name="code"], input[inputmode="numeric"]').first()
    await codeInput.waitFor({ state: "visible", timeout: 30_000 })
    await codeInput.fill(totpCode(CAPTURE_ADMIN.totpSecret))
    await page.getByRole("button").first().click()
    await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"), {
      timeout: 30_000,
    })

    // Seed one page with a block of every type, so the page editor - the screen this PR changes -
    // can be captured at all. Without it the editor is only reachable through an id that does not
    // exist, and the run would photograph its "no such page" state instead.
    const pages = await page.request.get(`${API_URL}/api/platform-site/pages`)
    if (!pages.ok()) {
      throw new Error(`could not list site pages: ${pages.status()} ${await pages.text()}`)
    }
    const listed = (await pages.json()) as { data?: { id: string }[] }
    let seededPageId = listed.data?.[0]?.id
    if (!seededPageId) {
      const created = await page.request.post(`${API_URL}/api/platform-site/pages`, {
        data: { key: "capture-home", slug: { en: "home", ar: "\u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629" } },
      })
      if (!created.ok()) {
        throw new Error(`could not seed a site page: ${created.status()} ${await created.text()}`)
      }
      const createdBody = (await created.json()) as { data?: { id?: string } }
      seededPageId = createdBody.data?.id
      if (!seededPageId) throw new Error("the created site page came back without an id")

      for (const type of SITE_BLOCK_TYPES) {
        const block = await page.request.post(
          `${API_URL}/api/platform-site/pages/${seededPageId}/blocks`,
          // A block's data is validated against its type's strict schema, so start from the
          // type's own blank document and only override the fields this file seeds.
          { data: { type, data: { ...SITE_BLOCK_DEFAULTS[type], ...(SEED_BLOCK_DATA[type] ?? {}) } } }
        )
        if (!block.ok()) {
          throw new Error(
            `could not seed a ${type} block: ${block.status()} ${await block.text()}`
          )
        }
      }
    }

    // The settings document, so the settings screen is captured holding real values in both locales
    // instead of eight empty pairs and the three ordered lists show their controls.
    await seedDocument(page.request, "siteSettings")

    // Seed two comparison rows for the same reason: the matrix capture showed its empty state, which
    // says nothing about the rows, their controls or the order. The keys come from the catalog because
    // the matrix cannot invent one.
    const catalog = await page.request.get(`${API_URL}/api/platform-catalog`)
    if (!catalog.ok()) {
      throw new Error(`could not read the catalog: ${catalog.status()} ${await catalog.text()}`)
    }
    const catalogBody = (await catalog.json()) as { data?: { modules?: { key: string }[] } }
    const catalogKeys = (catalogBody.data?.modules ?? []).slice(0, 2).map((m) => m.key)
    if (catalogKeys.length < 2) {
      throw new Error("the catalog has fewer than two modules, so the matrix cannot be seeded")
    }
    const seededMatrix = await page.request.put(`${API_URL}/api/platform-site/matrix`, {
      data: {
        // A catalog key can be dotted (inventory.advanced); the group is the bare segment before the
        // first dot, which is the shape the contract accepts.
        rows: catalogKeys.map((key) => ({
          catalogKey: key,
          group: key.split(".")[0] ?? key,
          isPublic: true,
        })),
      },
    })
    if (!seededMatrix.ok()) {
      throw new Error(
        `could not seed the site matrix: ${seededMatrix.status()} ${await seededMatrix.text()}`
      )
    }

    // The plan editor is only reachable through a plan id, so follow the first row's own link rather
    // than guessing one: the marketing section this PR adds lives on that screen, and without a
    // capture of it the change would be judged from a list it does not appear on.
    await page.goto(`${APP_URL}/plans`, { waitUntil: "load" })
    const planEditorHref = await page
      .locator('a[href^="/plans/"]')
      .first()
      .getAttribute("href", { timeout: READY_TIMEOUT_MS })
    if (!planEditorHref) {
      throw new Error("no plan link on the plans list, so the plan editor cannot be captured")
    }

    // The marketing copy sits on the plan's draft version, so the screen can only be photographed
    // holding text once that plan has some. Without this the capture shows an empty form, which
    // proves the section renders and says nothing about whether it loads what was saved.
    const planId = planEditorHref.split("/").filter(Boolean).pop()
    if (!planId) throw new Error(`no plan id in the plan link: ${planEditorHref}`)
    await seedDocument(page.request, "planMarketing", { planId })
    await seedDocument(page.request, "newOrgDefaults")

    // A screen that never finishes loading would otherwise be captured as a spinner and read as
    // "this is what the page looks like". Collect the failures so a red run names the endpoint:
    // every failed response, not only /api/ ones — a hand-written call missing the /api prefix
    // 404s outside /api/ and must not read as "failed API calls: none" (#1830).
    const failedRequests: string[] = []
    page.on("response", (response) => {
      if (response.status() >= 400) {
        failedRequests.push(
          `${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`
        )
      }
    })

    // The editor's revert control only exists on a published version with no open draft, and the
    // editor is only reachable through an application id, so the run seeds that state and follows
    // the id it seeded rather than guessing one.
    const { applicationId: seededApplicationId } =
      await seedPublishedBusinessApplication(page.request)
    // The organisation record with its wired app-type section (#1772): seed
    // the type, the classified application and the typed organisation, then
    // photograph that record rather than the list it does not appear on.
    const { organizationId: seededOrganizationId } =
      await seedOrganizationAppType(page.request, seededApplicationId)

    const screens = [
      ...SCREENS,
      // The Admins list and its invite dialog (#1439). The role picker only exists once the dialog
      // is open, and its name/description alignment is the state a UI change there is about, so
      // the run opens it and waits for the seeded roles themselves: a dialog photographed before
      // the roles arrive would show an empty picker and prove nothing about the labels.
      { slug: "admins", path: "/admins", ready: waitForTableRow },
      {
        slug: "admins-invite",
        path: "/admins",
        ready: waitForTableRow,
        action: async (target: Page) => {
          await target
            .getByRole("button", { name: "Invite admin", exact: true })
            .click({ timeout: READY_TIMEOUT_MS })
          const dialog = target.getByRole("dialog")
          await dialog
            .getByText("Invite an admin", { exact: true })
            .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
          await dialog
            .locator('label[for^="role-"]')
            .first()
            .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
        },
      },
      {
        slug: "business-application-editor",
        path: `/business-applications/${seededApplicationId}`,
        ready: waitForVersionsList,
      },
      {
        slug: "organization-detail",
        path: `/organizations/${seededOrganizationId}`,
        ready: waitForAppTypeSection,
      },
      { slug: "plan-editor", path: planEditorHref },
      { slug: "site-editor", path: `/site/${seededPageId}` },
      // A block form only exists once its row is open, so the run opens the row it needs to show.
      { slug: "site-editor-form", path: `/site/${seededPageId}`, openBlockForm: "hero" },
      { slug: "site-editor-richtext", path: `/site/${seededPageId}`, openBlockForm: "rich_text" },
      // The missing-locale hint (#158 A8-02). The seeded settings document holds text in both
      // locales, so the warning only exists once a field is emptied: the run empties the first Arabic
      // input on the screen and waits for the hint, which is the state the change is about.
      {
        slug: "site-settings-missing-locale",
        path: "/site/settings",
        action: async (target: Page) => {
          const arabic = target.locator('input[dir="rtl"]').first()
          await arabic.fill("", { timeout: READY_TIMEOUT_MS })
          await target
            .getByText("No Arabic text yet")
            .first()
            .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
        },
      },
      // The publish panel's three states (#1028). Publishing runs the pre-flight as part of its own
      // path now, so the confirmation, the notice after publishing and a draft the rules refuse are
      // the states the change is about, and none of them exists on a freshly loaded screen.
      {
        slug: "site-publish-confirm",
        path: "/site/versions",
        action: async (target: Page) => {
          // Give the page a title of its own so the draft differs from what is live and the
          // confirmation shows a hash that actually moves. On the first viewport nothing is live
          // yet, so the shot shows the first-publish wording instead.
          const titled = await target.request.patch(
            `${API_URL}/api/platform-site/pages/${seededPageId}`,
            {
              data: {
                seo: {
                  title: {
                    en: `Avuny capture home ${viewportName}`,
                    ar: "\u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629",
                  },
                  description: { en: "Captured back office", ar: "\u0645\u0643\u062a\u0628" },
                  ogImageUrl: null,
                },
              },
            }
          )
          if (!titled.ok())
            throw new Error(
              `could not give the page a title for the capture: ${titled.status()} ${await titled.text()}`
            )
          await target.getByRole("button", { name: "Publish", exact: true }).click()
          await target
            .getByText("Publish this draft?")
            .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
        },
      },
      {
        slug: "site-publish-published",
        path: "/site/versions",
        action: async (target: Page) => {
          await target.getByRole("button", { name: "Publish", exact: true }).click()
          await target
            .getByText("Publish this draft?")
            .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
          await target.getByRole("button", { name: "Publish now", exact: true }).click()
          await target
            .getByText(/Published\. The landing|Nothing to publish/)
            .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
        },
      },
      {
        slug: "site-publish-unchanged",
        path: "/site/versions",
        action: async (target: Page) => {
          // Straight after a publish the draft matches live, which is the state where the
          // confirmation has to say the click would change nothing.
          await target.getByRole("button", { name: "Publish", exact: true }).click()
          await target
            .getByText("The live content has not changed")
            .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
        },
      },
      {
        slug: "site-publish-issues",
        path: "/site/versions",
        action: async (target: Page) => {
          // LR1 refuses a page with no Arabic slug, and the seeded page has one. Drop it for the
          // shot and put it back, so the artifact shows a real refusal rather than a staged one.
          const broken = await target.request.patch(
            `${API_URL}/api/platform-site/pages/${seededPageId}`,
            { data: { slug: { en: "home" } } }
          )
          if (!broken.ok())
            throw new Error(
              `could not drop the Arabic slug for the capture: ${broken.status()} ${await broken.text()}`
            )
          await target.getByRole("button", { name: "Publish", exact: true }).click()
          await target
            .getByText(/issue\(s\) to fix first/)
            .waitFor({ state: "visible", timeout: READY_TIMEOUT_MS })
          const restored = await target.request.patch(
            `${API_URL}/api/platform-site/pages/${seededPageId}`,
            { data: { slug: { en: "home", ar: "\u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629" } } }
          )
          if (!restored.ok())
            throw new Error(
              `could not restore the Arabic slug after the capture: ${restored.status()} ${await restored.text()}`
            )
        },
      },
    ]

    for (const screen of screens) {
      const shotStartedAt = Date.now()
      failedRequests.length = 0
      // Load, then the spinner gate below decides whether the screen is ready to photograph.
      await page.goto(`${APP_URL}${screen.path}`, { waitUntil: "load" })

      if ("openBlockForm" in screen && screen.openBlockForm) {
        // Open the row for the named block type rather than the first one: which editor to
        // photograph depends on the type the change is about.
        const row = page
          .locator("li")
          .filter({ has: page.getByText(screen.openBlockForm, { exact: true }) })
          .first()
        await row.getByRole("button", { name: "Edit", exact: true }).click()
        await page.getByRole("button", { name: "Save block" }).first().waitFor({
          state: "visible",
          timeout: 15_000,
        })
      }

      // Give a slow query a chance, then refuse to screenshot a page that is still loading.
      const spinner = page.getByText("Loading…")
      if ((await spinner.count()) > 0) {
        await spinner
          .first()
          .waitFor({ state: "detached", timeout: 15_000 })
          .catch(() => undefined)
      }
      if ((await spinner.count()) > 0) {
        throw new Error(
          `${viewportName} ${screen.slug} is still loading after 15s; failed API calls: ${
            failedRequests.length ? failedRequests.join(", ") : "none"
          }`
        )
      }

      if ("ready" in screen) {
        try {
          await (screen.ready as (target: Page) => Promise<void>)(page)
        } catch {
          throw new Error(
            `${viewportName} ${screen.slug}: the seeded content never arrived within ${READY_TIMEOUT_MS}ms, so the screen would have been photographed empty; failed API calls: ${
              failedRequests.length ? failedRequests.join(", ") : "none"
            }`
          )
        }
      }

      // A state that only exists after a click is a state a freshly loaded screen cannot show, and
      // the publish panel's confirmation, notice and refusal are exactly those (#1028).
      if ("action" in screen && screen.action) await screen.action(page)

      await expectScreenRendered(page, screen.slug, screen.path)
      await page.waitForTimeout(400)
      // A full-page screenshot scrolls the page, and a sticky header is then painted wherever the
      // scroll stopped, so it lands across the middle of the page and reads as a layout bug. Take
      // the shot with sticky elements static: the artifact should show the page as a reader meets
      // it at the top, not as the capture engine stitches it.
      await page.addStyleTag({ content: ".sticky { position: static !important; }" })
      const file = `${viewportName}-${screen.slug}.png`
      await page.screenshot({ path: resolve(OUT, file), fullPage: true })
      const { size } = await stat(resolve(OUT, file))
      shots.push({ file, screen: screen.slug, viewport: viewportName, bytes: size })
      console.log(
        `captured ${viewportName} ${screen.slug} (${size} bytes) in ${Date.now() - shotStartedAt}ms`
      )
    }

    await context.close()
  }

  await browser.close()

  const lines = [
    "# Back office captures",
    "",
    "Generated by `.github/workflows/captures.yml` (see `docs/ops/ui-captures.md`).",
    "English only and light only: the admin app is English in v1 (Q22) and has no dark styles.",
    "",
    "| screen | viewport | file |",
    "| --- | --- | --- |",
    ...shots.map((s) => `| ${s.screen} | ${s.viewport} | \`${s.file}\` |`),
    "",
  ]
  await writeFile(resolve(OUT, "index.md"), lines.join("\n"), "utf8")
})

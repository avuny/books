import { mkdir, stat, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { chromium, test } from "@playwright/test"

import { SITE_BLOCK_DEFAULTS, SITE_BLOCK_TYPES } from "@avuny/contracts/platform-admin"

import { CAPTURE_ADMIN } from "./credentials.ts"
import { totpCode } from "./totp.ts"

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
const API_URL = process.env.PLATFORM_API_URL ?? "http://localhost:8788"
const OUT = resolve(process.cwd(), "captures")

/**
 * Content for the seeded blocks. The hero carries both locales on purpose: the admin app is English
 * only (Q22), but these are content fields for a bilingual product, so the artifact has to show the
 * Arabic inputs holding Arabic text and laid out right to left rather than two empty boxes.
 */
/**
 * The settings document the settings screen reads. Seeded for the same reason the page is: an empty
 * form proves the screen renders, not that it loads what was saved, and the three lists only show
 * their move and remove controls once they hold something. Both locales carry text because these are
 * content fields for a bilingual product (the admin app itself is English only, Q22).
 */
const SEED_SETTINGS = {
  version: 1,
  brand: {
    name: { en: "Avuny", ar: "\u0623\u0641\u0648\u0646\u064a" },
    tagline: {
      en: "One price for the whole back office.",
      ar: "\u0633\u0639\u0631 \u0648\u0627\u062d\u062f \u0644\u0643\u0644 \u0623\u0639\u0645\u0627\u0644\u0643.",
    },
  },
  contact: {
    email: "hello@avuny.example",
    phone: "+20 100 000 0000",
    address: {
      en: "12 Nile Street, Giza",
      ar: "\u0661\u0662 \u0634\u0627\u0631\u0639 \u0627\u0644\u0646\u064a\u0644\u060c \u0627\u0644\u062c\u064a\u0632\u0629",
    },
  },
  social: [{ platform: "x", url: "https://x.com/avuny" }],
  navigation: [
    { label: { en: "Plans", ar: "\u0627\u0644\u062e\u0637\u0637" }, href: "/plans" },
  ],
  footer: {
    note: {
      en: "Avuny. All rights reserved.",
      ar: "\u0623\u0641\u0648\u0646\u064a. \u062c\u0645\u064a\u0639 \u0627\u0644\u062d\u0642\u0648\u0642 \u0645\u062d\u0641\u0648\u0638\u0629.",
    },
    columns: [
      {
        heading: { en: "Product", ar: "\u0627\u0644\u0645\u0646\u062a\u062c" },
        links: [
          { label: { en: "Plans", ar: "\u0627\u0644\u062e\u0637\u0637" }, href: "/plans" },
        ],
      },
    ],
  },
  defaultSeo: {
    title: {
      en: "Avuny: the whole back office, one price",
      ar: "\u0623\u0641\u0648\u0646\u064a: \u0643\u0644 \u0627\u0644\u0639\u0645\u0644 \u0627\u0644\u062e\u0644\u0641\u064a \u0628\u0633\u0639\u0631 \u0648\u0627\u062d\u062f",
    },
    description: {
      en: "Modules, plans and invoices, set up once and shared by every organization.",
      ar: "\u0648\u062d\u062f\u0627\u062a \u0648\u062e\u0637\u0637 \u0648\u0641\u0648\u0627\u062a\u064a\u0631\u060c \u062a\u064f\u0636\u0628\u0637 \u0645\u0631\u0629 \u0648\u0627\u062d\u062f\u0629.",
    },
    ogImageUrl: null,
  },
} as const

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
  { slug: "site-settings", path: "/site/settings" },
  { slug: "site-versions", path: "/site/versions" },
  // The pages list is the index of /site; /site/pages matches the editor route with pageId="pages".
  { slug: "site-pages", path: "/site" },
  { slug: "site-matrix", path: "/site/matrix" },
  { slug: "plans", path: "/plans" },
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

    // Seed the settings document too, so the settings screen is captured holding real values in both
    // locales instead of eight empty pairs, and the three ordered lists show their controls.
    const seededSettings = await page.request.put(`${API_URL}/api/platform-site/settings/site`, {
      data: { data: SEED_SETTINGS },
    })
    if (!seededSettings.ok()) {
      throw new Error(
        `could not seed the site settings: ${seededSettings.status()} ${await seededSettings.text()}`
      )
    }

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
    await page.goto(`${APP_URL}/plans`)
    await page.waitForLoadState("networkidle")
    const planEditorHref = await page.locator('a[href^="/plans/"]').first().getAttribute("href")
    if (!planEditorHref) {
      throw new Error("no plan link on the plans list, so the plan editor cannot be captured")
    }

    // A screen that never finishes loading would otherwise be captured as a spinner and read as
    // "this is what the page looks like". Collect the API failures so a red run names the endpoint.
    const failedRequests: string[] = []
    page.on("response", (response) => {
      if (response.url().includes("/api/") && response.status() >= 400) {
        failedRequests.push(
          `${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`
        )
      }
    })

    const screens = [
      ...SCREENS,
      { slug: "plan-editor", path: planEditorHref },
      { slug: "site-editor", path: `/site/${seededPageId}` },
      // A block form only exists once its row is open, so the run opens the row it needs to show.
      { slug: "site-editor-form", path: `/site/${seededPageId}`, openBlockForm: "hero" },
      { slug: "site-editor-richtext", path: `/site/${seededPageId}`, openBlockForm: "rich_text" },
    ]

    for (const screen of screens) {
      failedRequests.length = 0
      await page.goto(`${APP_URL}${screen.path}`)
      await page.waitForLoadState("networkidle")

      if ("openBlockForm" in screen) {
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
      console.log(`captured ${viewportName} ${screen.slug} (${size} bytes)`)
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

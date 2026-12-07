import { mkdir, stat, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { chromium, test } from "@playwright/test"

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
const OUT = resolve(process.cwd(), "captures")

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

    for (const screen of SCREENS) {
      failedRequests.length = 0
      await page.goto(`${APP_URL}${screen.path}`)
      await page.waitForLoadState("networkidle")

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

import type { Page } from "@playwright/test"

/**
 * Fails a capture that photographed something other than the screen it names.
 *
 * A capture of the app's own not-found page is worse than a missing capture: the job goes green,
 * the artifact looks like evidence, and a reviewer approves on it. That happened on 2026-12-07,
 * when four of the seven configured screens had no route and every one of their images was the
 * "Page not found." page.
 *
 * Two conditions cover the ways a `SCREENS` entry goes wrong: the route does not exist, or the
 * route exists but redirects somewhere else because a guard sent the visitor away.
 */
export async function expectScreenRendered(
  page: Page,
  screen: string,
  expectedPath: string
): Promise<void> {
  const body = await page.locator("body").innerText()
  if (/page not found/i.test(body)) {
    throw new Error(
      `capture "${screen}": ${expectedPath} rendered the not-found page, so the route does not exist`
    )
  }
  const landed = new URL(page.url()).pathname.replace(/\/$/, "")
  const expected = expectedPath.replace(/\/$/, "")
  if (landed !== expected) {
    throw new Error(
      `capture "${screen}": ${expectedPath} redirected to ${landed}, so the screen was never reached`
    )
  }
}

/**
 * Waits until the app shell and the screen body have settled (#1157).
 *
 * The screen heading renders before the sidebar query and the body's own queries resolve, so
 * waiting for `h1` alone photographs skeleton placeholder bars — on a sidebar change, evidence
 * of nothing. Two conditions, neither a fixed delay nor `networkidle` (the app may poll):
 *
 * 1. The sidebar-settled marker, rendered by `OrgDashboardSidebar` only after the sidebar and
 *    footer user queries resolve (a legitimate empty sidebar still settles).
 * 2. No loading skeleton (`data-slot="skeleton"`) anywhere on the page, which covers the
 *    sidebar and async page bodies (dashboard widgets, list tables) alike.
 *
 * A screen whose skeleton never clears fails the capture loudly instead of passing as evidence.
 */
export async function expectCaptureSettled(
  page: Page,
  screen: string,
  timeoutMs: number
): Promise<void> {
  await page
    .getByTestId("org-sidebar-settled")
    .waitFor({ state: "attached", timeout: timeoutMs })
  await page.waitForFunction(
    () => document.querySelectorAll('[data-slot="skeleton"]').length === 0,
    undefined,
    { timeout: timeoutMs }
  )
  const skeletons = await page.locator('[data-slot="skeleton"]').count()
  if (skeletons !== 0) {
    throw new Error(
      `capture "${screen}": ${skeletons} loading skeleton(s) still rendered after the sidebar settled`
    )
  }
}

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

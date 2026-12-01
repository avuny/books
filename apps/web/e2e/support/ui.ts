import type { Locator } from "@playwright/test"

/**
 * Wait until every running CSS animation and transition on the element and its children has finished,
 * so a screenshot shows the settled render instead of a half-faded dialog.
 */
export async function settled(locator: Locator): Promise<void> {
  await locator.evaluate((el) =>
    Promise.all(
      [el, ...Array.from(el.querySelectorAll("*"))]
        .flatMap((node) => node.getAnimations())
        .map((a) => a.finished.catch(() => undefined))
    )
  )
}

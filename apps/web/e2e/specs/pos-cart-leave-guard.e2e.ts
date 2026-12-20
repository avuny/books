import type { Locator, Page } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { seedCatalog } from "../support/sales.ts"
import { copy } from "../support/copy.ts"

const t = copy("pos-sale")
const tOrg = copy("organization")

/**
 * Leaving a non-empty quick-sale cart asks before it happens (#624 criterion 3).
 *
 * The criterion is that a cashier cannot *silently* lose an active cart, and the reload journeys in
 * `pos-cart-restore.e2e.ts` only prove the persistence half: they never leave the screen. This proves
 * the other half - the guard the shell asks before a mode switch, an organization switch or a sidebar
 * navigation - in a real browser, because that path is a promise held across two components and a
 * click, and `apps/web` has no DOM environment in which to render it any other way.
 *
 * Three answers and no fourth: stay, discard, or keep the cart and leave. Closing the dialog counts
 * as staying, because a dismissal must never be read as consent to discard a cart.
 */

/** A sidebar link that goes somewhere other than the screen we are on. */
async function linkAway(page: Page): Promise<Locator> {
  const sidebar = page.getByRole("navigation", { name: tOrg("dashboard.sidebarLabel") })
  await expect(sidebar).toBeVisible({ timeout: 30_000 })
  const here = new URL(page.url()).pathname
  const links = sidebar.getByRole("link")
  const count = await links.count()
  for (let i = 0; i < count; i += 1) {
    const link = links.nth(i)
    const href = await link.getAttribute("href")
    if (href && new URL(href, page.url()).pathname !== here) return link
  }
  throw new Error("the sidebar offers no way off the POS screen")
}

async function parkALine(page: Page, seed: { itemName: string }) {
  const omni = page.getByRole("combobox", { name: t("ui.omniLabel") })
  await omni.fill(seed.itemName)
  await page.getByTestId("pos-omni-option").first().click()
  await expect(page.getByTestId("pos-cart")).toContainText(seed.itemName)
}

const savedCartKeys = (page: Page) =>
  page.evaluate(() => {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key && key.startsWith("avuny:pos-cart:")) keys.push(key)
    }
    return keys.length
  })

test.describe("leaving a non-empty quick-sale cart (#624 criterion 3)", () => {
  test("asks before leaving, and staying keeps the cart", async ({ signedInPage: page, account, request }) => {
    const org = await createOrganization(request, account)
    const seed = await seedCatalog(request, account, org.id)
    await page.goto(`/organization/${org.id}/pos-sales/new`)
    await parkALine(page, seed)
    const before = page.url()

    await (await linkAway(page)).click()

    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible({ timeout: 30_000 })
    await expect(dialog).toContainText(t("ui.parkTitle"))

    await dialog.getByRole("button", { name: t("ui.parkStay") }).click()
    await expect(dialog).toHaveCount(0, { timeout: 30_000 })
    // Stayed put, and nothing was taken away for asking.
    expect(page.url()).toBe(before)
    await expect(page.getByTestId("pos-cart")).toContainText(seed.itemName)
    await expect.poll(() => savedCartKeys(page), { timeout: 15_000 }).toBe(1)
  })

  test("discarding leaves and clears the device copy", async ({ signedInPage: page, account, request }) => {
    const org = await createOrganization(request, account)
    const seed = await seedCatalog(request, account, org.id)
    await page.goto(`/organization/${org.id}/pos-sales/new`)
    await parkALine(page, seed)
    await expect.poll(() => savedCartKeys(page), { timeout: 15_000 }).toBe(1)
    const before = page.url()

    await (await linkAway(page)).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible({ timeout: 30_000 })
    await dialog.getByRole("button", { name: t("ui.parkDiscard") }).click()

    // It really left, and the discarded cart is not waiting to come back.
    await expect.poll(() => page.url(), { timeout: 30_000 }).not.toBe(before)
    await expect.poll(() => savedCartKeys(page), { timeout: 15_000 }).toBe(0)

    await page.goto(`/organization/${org.id}/pos-sales/new`)
    await expect(page.getByTestId("pos-cart")).toContainText(t("ui.emptyCart"), { timeout: 30_000 })
    await expect(page.getByTestId("pos-restore-notice")).toHaveCount(0)
  })

  test("an empty cart leaves without asking", async ({ signedInPage: page, account, request }) => {
    const org = await createOrganization(request, account)
    await seedCatalog(request, account, org.id)
    await page.goto(`/organization/${org.id}/pos-sales/new`)
    const before = page.url()

    await (await linkAway(page)).click()

    await expect.poll(() => page.url(), { timeout: 30_000 }).not.toBe(before)
    await expect(page.getByRole("dialog")).toHaveCount(0)
  })
})

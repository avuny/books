import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { call, seedCatalog } from "../support/sales.ts"
import { copyLocale } from "../support/copy.ts"

/**
 * Quick-sale price lockdown evidence (#801, SPEC POS-11 and POS-12).
 *
 * The owner settled pricing as server-authoritative with no cashier override: the screen shows
 * the resolved unit price as read-only text, offers no discount input while the manual-discount
 * org feature is off, and an item with no selling price cannot be charged instead of silently
 * passing a zero price. This spec photographs the cart line in English and Arabic, light and
 * dark, desktop and phone width, and asserts there is no price or discount textbox, the price
 * renders as text, and the no-price item blocks the charge button.
 */
const desktop = { width: 1440, height: 900 }
const mobile = { width: 390, height: 844 }
const BOOT = { timeout: 30_000 }

// The screen scopes stock to its default warehouse (warehouseList[0]), not the seed
// warehouse the fixtures stock. Since #1577 a stocked item reads as zero-stock there and
// is refused, so pick the seed warehouse (and its stockable bin) before adding.
async function pickSeedWarehouse(
  page: Page,
  seed: { warehouseId: string; locationId: string }
) {
  // Select by option value (the ids), not label: the rendered option text is not the seed
  // name the label lookup assumed, and selectOption({ label }) timed out waiting for it.
  // The selects render only when there is more than one warehouse/location; with one, the
  // screen already scopes stock to it, so a missing option is not a failure.
  const warehouseOption = page.locator(`option[value="${seed.warehouseId}"]`)
  if (
    await warehouseOption.waitFor({ state: "attached", timeout: 30_000 }).then(
      () => true,
      () => false
    )
  ) {
    await page
      .locator("select")
      .filter({ has: warehouseOption })
      .first()
      .selectOption(seed.warehouseId)
  }
  const binOption = page.locator(`option[value="${seed.locationId}"]`)
  if (
    await binOption.waitFor({ state: "attached", timeout: 3_000 }).then(
      () => true,
      () => false
    )
  ) {
    const bin = page.locator("select").filter({ has: binOption }).first()
    if ((await bin.inputValue()) !== seed.locationId)
      await bin.selectOption(seed.locationId)
  }
}

const variants = [
  { name: "en-light-desktop", locale: "en", theme: "light", viewport: desktop },
  { name: "en-dark-desktop", locale: "en", theme: "dark", viewport: desktop },
  { name: "ar-light-desktop", locale: "ar", theme: "light", viewport: desktop },
  { name: "ar-dark-desktop", locale: "ar", theme: "dark", viewport: desktop },
  { name: "en-light-mobile", locale: "en", theme: "light", viewport: mobile },
  { name: "en-dark-mobile", locale: "en", theme: "dark", viewport: mobile },
  { name: "ar-light-mobile", locale: "ar", theme: "light", viewport: mobile },
  { name: "ar-dark-mobile", locale: "ar", theme: "dark", viewport: mobile },
] as const

for (const v of variants) {
  const t = copyLocale("pos-sale", v.locale)

  test.describe(`quick-sale price lockdown, ${v.name}`, () => {
    test.use({ viewport: v.viewport })

    test.beforeEach(async ({ page }) => {
      await page.addInitScript(
        ([l, theme]) => {
          localStorage.setItem("i18nextLng", l!)
          localStorage.setItem("theme", theme!)
        },
        [v.locale, v.theme]
      )
    })

    test("the price is read-only text and there is no discount input", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      const seed = await seedCatalog(request, account, org.id)
      await page.goto(`/organization/${org.id}/pos-sales/new`)
      await pickSeedWarehouse(page, seed)

      const omni = page.getByRole("combobox", { name: t("ui.omniLabel") })
      await omni.fill(seed.itemName)
      await omni.press("ArrowDown")
      await omni.press("Enter")

      const cart = page.getByTestId("pos-cart")
      await expect(cart).toContainText(seed.itemName, BOOT)
      // The resolved price shows as text, never as an editable field.
      await expect(cart.getByTestId("pos-line-price")).toHaveText("100")
      await expect(
        cart.getByRole("textbox", { name: t("ui.priceColumn") })
      ).toHaveCount(0)
      await expect(
        cart.getByRole("textbox", { name: t("ui.discountColumn") })
      ).toHaveCount(0)
      await testInfo.attach(`price-lockdown-${v.name}`, {
        body: await page.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      })
    })
  })
}

test.describe("quick-sale price lockdown, no-price item", () => {
  test.use({ viewport: desktop })

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(
      ([l]) => localStorage.setItem("i18nextLng", l!),
      ["en"]
    )
  })

  test("an item without a selling price explains itself and cannot be charged", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const t = copyLocale("pos-sale", "en")
    const org = await createOrganization(request, account)
    const seed = await seedCatalog(request, account, org.id)
    const priceless = `Priceless ${seed.tag}`
    await call<{ id: string }>(
      request,
      account,
      "POST",
      `/item${seed.org}/items`,
      {
        name: priceless,
        categoryId: seed.categoryId,
        baseUnitId: seed.unitId,
        costPrice: "10",
        // Stock on hand: a tracked item with none is refused at add time since #1577;
        // this spec is about the missing price, so the item must reach the cart.
        openingStock: {
          lines: [{ locationId: seed.locationId, quantity: "10", cost: "10" }],
        },
      }
    )

    await page.goto(`/organization/${org.id}/pos-sales/new`)
    await pickSeedWarehouse(page, seed)
    const omni = page.getByRole("combobox", { name: t("ui.omniLabel") })
    await omni.fill(priceless)
    await omni.press("ArrowDown")
    await omni.press("Enter")

    const cart = page.getByTestId("pos-cart")
    await expect(cart).toContainText(priceless, BOOT)
    await expect(cart).toContainText(t("ui.noPrice"))
    await expect(cart.getByTestId("pos-line-price")).toHaveText("-")
    // No silent zero: the charge stays disabled while a line has no server price.
    const charge = page.getByRole("button", { name: /Charge/ })
    await expect(charge).toBeDisabled()
    await testInfo.attach("price-lockdown-no-price", {
      body: await page.screenshot({ animations: "disabled" }),
      contentType: "image/png",
    })
  })
})

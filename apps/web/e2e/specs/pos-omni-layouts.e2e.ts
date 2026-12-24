import type { Page, TestInfo } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { call, seedCatalog } from "../support/sales.ts"
import { copyLocale } from "../support/copy.ts"

/**
 * Layout evidence for the quick sale omni field (#572): English and Arabic (RTL), light and dark,
 * desktop and phone width. Each variant attaches screenshots of the results list, the not-found
 * state and the unit choice to the report, and fails if the page scrolls sideways. Screenshots
 * are the evidence a person reads; the assertions only catch gross breakage.
 */
const desktop = { width: 1280, height: 720 }
const mobile = { width: 390, height: 844 }

const variants = [
  { name: "en-light", locale: "en", theme: "light", viewport: desktop },
  { name: "en-dark", locale: "en", theme: "dark", viewport: desktop },
  { name: "ar-light", locale: "ar", theme: "light", viewport: desktop },
  { name: "ar-dark", locale: "ar", theme: "dark", viewport: desktop },
  { name: "en-light-mobile", locale: "en", theme: "light", viewport: mobile },
  { name: "en-dark-mobile", locale: "en", theme: "dark", viewport: mobile },
  { name: "ar-light-mobile", locale: "ar", theme: "light", viewport: mobile },
  { name: "ar-dark-mobile", locale: "ar", theme: "dark", viewport: mobile },
] as const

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

async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  )
  expect(overflow, "page does not scroll sideways").toBeLessThanOrEqual(1)
}

async function attach(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({ animations: "disabled" }),
    contentType: "image/png",
  })
}

for (const v of variants) {
  test.describe(`quick sale omni field, ${v.name}`, () => {
    test.use({ viewport: v.viewport })

    test.beforeEach(async ({ signedInPage: page }) => {
      await page.addInitScript(
        ([locale, theme]) => {
          localStorage.setItem("i18nextLng", locale!)
          localStorage.setItem("theme", theme!)
        },
        [v.locale, v.theme]
      )
    })

    test("results, not found and unit choice", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const t = copyLocale("pos-sale", v.locale)
      const org = await createOrganization(request, account)
      const seed = await seedCatalog(request, account, org.id)
      const box = await call<{ id: string }>(
        request,
        account,
        "POST",
        `/unit${seed.org}/units`,
        {
          name: `Box ${seed.tag}`,
          symbol: `bx${seed.tag}`.slice(0, 8),
          type: "count",
        }
      )
      const collection = await call<{ id: string }>(
        request,
        account,
        "POST",
        `/unitCollection${seed.org}/unit-collections`,
        {
          baseUnitId: seed.unitId,
          units: [{ unitId: box.id, conversionFactor: "12" }],
        }
      )
      const barcode = `572${seed.tag.replace(/\D/g, "").padEnd(9, "2").slice(0, 9)}`
      await call<unknown>(request, account, "POST", `/item${seed.org}/items`, {
        name: `Boxed ${seed.tag}`,
        categoryId: seed.categoryId,
        unitCollectionId: collection.id,
        sellingPrice: "10",
        costPrice: "4",
        barcode,
        // Stock on hand: a tracked item with none is refused at add time since #1577,
        // before the unit choice this spec photographs.
        openingStock: {
          lines: [{ locationId: seed.locationId, quantity: "10", cost: "4" }],
        },
      })

      await page.goto(`/organization/${org.id}/pos-sales/new`)
      await pickSeedWarehouse(page, seed)
      const omni = page.getByRole("combobox", { name: t("ui.omniLabel") })
      await expect(omni).toBeVisible()

      await omni.fill(seed.itemName)
      await expect(page.getByTestId("pos-omni-option").first()).toContainText(
        seed.itemName
      )
      await expectNoSidewaysScroll(page)
      await attach(page, testInfo, `pos-omni-results-${v.name}`)

      await omni.fill("NO-SUCH-CODE-000")
      await omni.press("Enter")
      await expect(page.getByTestId("pos-omni-notfound")).toContainText(
        t("ui.itemNotFound")
      )
      await expectNoSidewaysScroll(page)
      await attach(page, testInfo, `pos-omni-not-found-${v.name}`)

      await omni.fill(barcode)
      await omni.press("Enter")
      await expect(
        page.getByRole("group", {
          name: t("ui.chooseUnit").replace("{name}", `Boxed ${seed.tag}`),
        })
      ).toBeVisible()
      await expectNoSidewaysScroll(page)
      await attach(page, testInfo, `pos-omni-unit-choice-${v.name}`)
    })
  })
}

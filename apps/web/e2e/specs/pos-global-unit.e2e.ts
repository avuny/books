import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copyLocale } from "../support/copy.ts"
import { call, seedCatalog } from "../support/sales.ts"

/**
 * POS quick sale in a globally convertible unit (#570, the last #570 criterion).
 *
 * Arrange through the API: a single-unit item (base price 100) whose base unit has a global
 * conversion rule to a dozen-like unit (1 dozen = 12 base), and a collection item whose
 * collection holds a pack unit. The journey is the till: picking the single-unit item offers
 * the base unit first, then the global unit marked "via global rule"; choosing it puts the
 * line in the cart at base price x factor (100 x 12 = 1200). The cart price is read-only
 * text at the till (price lockdown #801, POS-11/POS-12), so unlike a document line it is not
 * editable here. The collection item offers its collection units only — no global unit, no
 * marker. English and Arabic (RTL); screenshots are attached for reviewer inspection, not
 * claimed as inspected here.
 */
const variants = [
  { name: "en", locale: "en" },
  { name: "ar", locale: "ar" },
] as const

// The screen scopes stock to its default warehouse (warehouseList[0]), not the seed
// warehouse the fixtures stock. Since #1577 a stocked item reads as zero-stock there and
// is refused, so pick the seed warehouse (and its stockable bin) before adding.
async function pickSeedWarehouse(
  page: Page,
  seed: { warehouseId: string; locationId: string }
) {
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

for (const v of variants) {
  test.describe(`pos global unit, ${v.name}`, () => {
    test.beforeEach(async ({ signedInPage: page }) => {
      await page.addInitScript((locale) => {
        localStorage.setItem("i18nextLng", locale)
      }, v.locale)
    })

    test("global unit is marked and prefills base x factor; collection item stays collection-only", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const t = copyLocale("pos-sale", v.locale)
      const marker = copyLocale("item", v.locale)("form.unitViaGlobalRule")

      const org = await createOrganization(request, account)
      const catalog = await seedCatalog(request, account, org.id)
      const { org: orgPath, tag } = catalog

      const dozenName = `Dozen ${tag}`
      const dozen = await call<{ id: string }>(
        request,
        account,
        "POST",
        `/unit${orgPath}/units`,
        {
          name: dozenName,
          symbol: `dz${tag}`.slice(0, 8),
          type: "count",
        }
      )
      // 1 dozen = 12 base units, so the global entry's factor is 12 and its price 100 x 12.
      await call(
        request,
        account,
        "POST",
        `/unitConversion${orgPath}/unit-conversions`,
        {
          fromUnitId: dozen.id,
          toUnitId: catalog.unitId,
          factor: "12",
        }
      )

      const globalItemName = `Global widget ${tag}`
      await call(request, account, "POST", `/item${orgPath}/items`, {
        name: globalItemName,
        categoryId: catalog.categoryId,
        baseUnitId: catalog.unitId,
        sellingPrice: "100",
        costPrice: "40",
        openingStock: {
          lines: [
            { locationId: catalog.locationId, quantity: "50", cost: "40" },
          ],
        },
      })

      const packName = `Pack ${tag}`
      const pack = await call<{ id: string }>(
        request,
        account,
        "POST",
        `/unit${orgPath}/units`,
        {
          name: packName,
          symbol: `pk${tag}`.slice(0, 8),
          type: "count",
        }
      )
      const collection = await call<{ id: string }>(
        request,
        account,
        "POST",
        `/unitCollection${orgPath}/unit-collections`,
        {
          baseUnitId: catalog.unitId,
          name: `Collection ${tag}`,
          units: [{ unitId: pack.id, conversionFactor: "24" }],
        }
      )
      const collectionItemName = `Collected widget ${tag}`
      await call(request, account, "POST", `/item${orgPath}/items`, {
        name: collectionItemName,
        categoryId: catalog.categoryId,
        unitCollectionId: collection.id,
        sellingPrice: "10",
        costPrice: "4",
        unitPrices: [{ unitId: pack.id, sellingPrice: "240" }],
        openingStock: {
          lines: [
            { locationId: catalog.locationId, quantity: "50", cost: "4" },
          ],
        },
      })

      await page.goto(`/organization/${org.id}/pos-sales/new`)
      await pickSeedWarehouse(page, catalog)
      const omni = page.getByRole("combobox", { name: t("ui.omniLabel") })

      // The single-unit item: base unit first, then the global unit, marked.
      await omni.fill(globalItemName)
      const option = page.getByTestId("pos-omni-option").first()
      await expect(option).toContainText(globalItemName)
      await option.click()
      const chooser = page.getByRole("group", {
        name: t("ui.chooseUnit").replace("{name}", globalItemName),
      })
      const unitButtons = chooser.getByRole("button")
      // Base, dozen, cancel.
      await expect(unitButtons).toHaveCount(3)
      await expect(unitButtons.nth(0)).not.toContainText(marker)
      await expect(unitButtons.nth(1)).toContainText(dozenName)
      await expect(unitButtons.nth(1)).toContainText(marker)
      await testInfo.attach(`pos-global-unit-chooser-${v.name}`, {
        body: await page.screenshot({ fullPage: true, animations: "disabled" }),
        contentType: "image/png",
      })
      await unitButtons.nth(1).click()

      const cart = page.getByTestId("pos-cart")
      await expect(cart).toContainText(globalItemName)
      // Prefill is base price x factor, shown as read-only text (price lockdown #801).
      await expect(cart.getByTestId("pos-line-price").first()).toHaveText(
        "1200"
      )

      // The collection item: collection units only — no global unit, no marker.
      await omni.fill(collectionItemName)
      const collectionOption = page.getByTestId("pos-omni-option").first()
      await expect(collectionOption).toContainText(collectionItemName)
      await collectionOption.click()
      const collectionChooser = page.getByRole("group", {
        name: t("ui.chooseUnit").replace("{name}", collectionItemName),
      })
      const collectionButtons = collectionChooser.getByRole("button")
      await expect(collectionButtons).toHaveCount(3)
      const labels = await collectionButtons.allTextContents()
      expect(labels[1]).toContain(packName)
      for (const label of labels) {
        expect(label).not.toContain(marker)
        expect(label).not.toContain(dozenName)
      }
      await collectionButtons.nth(1).click()
      await expect(cart).toContainText(collectionItemName)
      await expect(cart.getByTestId("pos-line-price").nth(1)).toHaveText("240")
      await testInfo.attach(`pos-global-unit-cart-${v.name}`, {
        body: await page.screenshot({ fullPage: true, animations: "disabled" }),
        contentType: "image/png",
      })
    })
  })
}

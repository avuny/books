import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copyLocale } from "../support/copy.ts"
import { call, seedCatalog } from "../support/sales.ts"

/**
 * A document line using a globally convertible unit (#570).
 *
 * Arrange through the API: a single-unit item (base price 100) whose base unit has a global
 * conversion rule to a dozen-like unit (1 dozen = 12 base), and a collection item whose
 * collection holds a pack unit. The journey is the sales order form: the single-unit line
 * offers the base unit first, then the global unit marked "via global rule"; choosing it
 * prefills the price at base x factor (100 x 12 = 1200) and the price stays editable. The
 * collection line offers its collection units only — no global unit, no marker. The saved
 * draft is read back through the API, so the line that lands carries the global unit and the
 * edited price. English and Arabic (RTL); screenshots are attached for reviewer inspection,
 * not claimed as inspected here.
 */
const variants = [
  { name: "en", locale: "en" },
  { name: "ar", locale: "ar" },
] as const

interface ItemUnits {
  units: {
    unitId: string
    source: string
    factor: string
    sellingPrice: string | null
  }[]
}

interface OrderDetail {
  lines: {
    itemId: string
    unitId: string
    orderedQty: string
    unitPrice: string
  }[]
}

for (const v of variants) {
  test.describe(`sales order global unit, ${v.name}`, () => {
    test.beforeEach(async ({ signedInPage: page }) => {
      await page.addInitScript((locale) => {
        localStorage.setItem("i18nextLng", locale)
      }, v.locale)
    })

    test("global unit is marked, prefills base x factor, stays editable; collection line stays collection-only", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const t = copyLocale("sales-order", v.locale)
      const itemT = copyLocale("item", v.locale)
      const marker = itemT("form.unitViaGlobalRule")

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
      const lookup = await call<ItemUnits>(
        request,
        account,
        "GET",
        `/item${orgPath}/items/${catalog.itemId}/units`
      )
      expect(lookup.units.map((u) => u.source)).toEqual(["base", "global"])
      expect(lookup.units[1]).toMatchObject({ unitId: dozen.id, factor: "12" })
      expect(Number(lookup.units[1]!.sellingPrice)).toBe(1200)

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
      const collectionItem = await call<{ id: string }>(
        request,
        account,
        "POST",
        `/item${orgPath}/items`,
        {
          name: collectionItemName,
          categoryId: catalog.categoryId,
          unitCollectionId: collection.id,
          sellingPrice: "10",
          costPrice: "4",
          unitPrices: [{ unitId: pack.id, sellingPrice: "240" }],
        }
      )

      const customerName = `Customer ${tag}`
      await call(request, account, "POST", `/party${orgPath}/parties`, {
        roles: ["CUSTOMER"],
        partyType: "ORGANIZATION",
        displayName: customerName,
      })

      await page.goto(`/organization/${org.id}/sales-orders/new`)
      await expect(
        page.getByRole("heading", { name: t("form.title") })
      ).toBeVisible()

      const customerSearch = page.getByRole("combobox", {
        name: t("form.customer"),
      })
      await customerSearch.click()
      await customerSearch.fill(customerName)
      await page.getByRole("option", { name: customerName }).first().click()

      // Point the form at the seeded warehouse so its stockable bin is the location offered.
      // The options endpoint labels a warehouse "name (code)", so this match is not exact.
      await page.locator('[id="warehouseId"]').click()
      await page
        .getByRole("option", { name: catalog.warehouseName })
        .first()
        .click()

      // Line fields repeat their labels per row, so rows are addressed by field id (the
      // inventory-adjustment spec does the same); the label copy is asserted beside row 0.
      const itemSearch = page.locator('[id="lines.0.itemId"]')
      await itemSearch.click()
      await itemSearch.fill(catalog.itemName)
      // Exact: the search is a contains match, so "Widget <tag>" also returns
      // "Collected widget <tag>" — and it sorts first, which would pick the wrong item.
      const pickedItem = page.getByRole("option", {
        name: catalog.itemName,
        exact: true,
      })
      await pickedItem.first().click()
      // The picker must report closed before the unit select is clicked, for the same reason
      // as the collection line below (#2182).
      await expect(page.locator('[id="lines.0.itemId"]')).toHaveAttribute(
        "aria-expanded",
        "false"
      )

      // The location is not picked by hand: choosing the item defaults it to the seeded
      // warehouse's first stockable bin (and submit fills it if still blank). The location
      // options label is "warehouse code · full code", not the bin's name.
      const price = page.locator('[id="lines.0.unitPrice"]')
      await expect(page.locator('label[for="lines.0.unitPrice"]')).toHaveText(
        t("form.unitPrice")
      )
      await expect(price).toHaveValue("100")

      await page.locator('[id="lines.0.unitId"]').click()
      // Scope to the unit popup that is open, and assert each unit by name so every read
      // retries: the list arrives after the click, and a one-shot allTextContents() read
      // caught it mid-render (#2182).
      const options = page.locator(
        '[data-slot="select-content"]:visible [data-slot="select-item"]'
      )
      await expect(options).toHaveCount(2)
      const baseUnitOption = options.filter({ hasText: `Piece ${tag}` })
      const dozenUnitOption = options.filter({ hasText: dozenName })
      await expect(baseUnitOption).toHaveCount(1)
      await expect(dozenUnitOption).toHaveCount(1)
      await expect(baseUnitOption).not.toContainText(marker)
      await expect(dozenUnitOption).toContainText(marker)
      await dozenUnitOption.click()

      // Prefill is base price x factor, and the field stays editable.
      await expect(price).toHaveValue("1200")
      await price.fill("1100")
      await page.locator('[id="lines.0.orderedQty"]').fill("2")

      // The collection line: choosing the item auto-appended row 1.
      const collectionSearch = page.locator('[id="lines.1.itemId"]')
      await collectionSearch.click()
      await collectionSearch.fill(collectionItemName)
      const pickedCollectionItem = page.getByRole("option", {
        name: collectionItemName,
        exact: true,
      })
      await pickedCollectionItem.first().click()
      // The item picker has to report closed before the unit select is clicked. With its
      // popup still mounted the click only dismissed it, and the unscoped option read below
      // then read the item's option instead of a unit (#2182).
      await expect(page.locator('[id="lines.1.itemId"]')).toHaveAttribute(
        "aria-expanded",
        "false"
      )

      await page.locator('[id="lines.1.unitId"]').click()
      const collectionOptions = page.locator(
        '[data-slot="select-content"]:visible [data-slot="select-item"]'
      )
      await expect(collectionOptions).toHaveCount(2)
      const baseCollectionOption = collectionOptions.filter({
        hasText: `Piece ${tag}`,
      })
      const packOption = collectionOptions.filter({ hasText: packName })
      await expect(baseCollectionOption).toHaveCount(1)
      await expect(packOption).toHaveCount(1)
      // Per option, not on the pair: `not.toContainText` on a locator that resolves to two
      // elements is a strict-mode violation, which is how the first version of this fix failed
      // the tier at `6a5cf744`.
      for (const option of [baseCollectionOption, packOption]) {
        await expect(option).not.toContainText(marker)
        await expect(option).not.toContainText(dozenName)
      }
      await baseCollectionOption.click()

      await testInfo.attach(`sales-order-global-unit-${v.name}`, {
        body: await page.screenshot({ fullPage: true, animations: "disabled" }),
        contentType: "image/png",
      })

      await page
        .getByRole("button", { name: t("form.save"), exact: true })
        .click()

      // The saved draft, read back through the API: the global line kept the dozen unit and
      // the edited price (1100 major = 110000 minor), the collection line its base unit.
      await expect
        .poll(async () => {
          const list = await call<{ items: { id: string }[] }>(
            request,
            account,
            "GET",
            `/salesOrder${orgPath}/sales-orders`
          )
          return list.items.length
        })
        .toBe(1)
      const list = await call<{ items: { id: string }[] }>(
        request,
        account,
        "GET",
        `/salesOrder${orgPath}/sales-orders`
      )
      const order = await call<OrderDetail>(
        request,
        account,
        "GET",
        `/salesOrder${orgPath}/sales-orders/${list.items[0]!.id}`
      )
      const globalLine = order.lines.find((l) => l.itemId === catalog.itemId)
      expect(globalLine).toMatchObject({
        unitId: dozen.id,
        unitPrice: "110000",
      })
      expect(Number(globalLine!.orderedQty)).toBe(2)
      const collectionLine = order.lines.find(
        (l) => l.itemId === collectionItem.id
      )
      expect(collectionLine).toMatchObject({ unitId: catalog.unitId })
    })
  })
}

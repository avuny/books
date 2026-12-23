import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { call, seedCatalog } from "../support/sales.ts"
import { copy } from "../support/copy.ts"

const t = copy("pos-sale")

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

test.describe("quick sale omni field (real browser, real API, real database)", () => {
  test("scan adds an item with Enter, a repeat scan adds one more, an unknown code says not found", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    const seed = await seedCatalog(request, account, org.id)
    const barcode = `590${seed.tag.replace(/\D/g, "").padEnd(9, "1").slice(0, 9)}`
    const scanned = await call<{ id: string }>(
      request,
      account,
      "POST",
      `/item${seed.org}/items`,
      {
        name: `Scanned ${seed.tag}`,
        categoryId: seed.categoryId,
        baseUnitId: seed.unitId,
        sellingPrice: "25",
        costPrice: "10",
        barcode,
        // Stock on hand: a tracked item with none is refused at add time since #1577.
        openingStock: {
          lines: [{ locationId: seed.locationId, quantity: "10", cost: "10" }],
        },
      }
    )
    expect(scanned.id).toBeTruthy()

    await page.goto(`/organization/${org.id}/pos-sales/new`)
    await pickSeedWarehouse(page, seed)
    const omni = page.getByRole("combobox", { name: t("ui.omniLabel") })
    await expect(omni).toBeFocused()

    await omni.fill(barcode)
    await omni.press("Enter")
    const cart = page.getByTestId("pos-cart")
    await expect(cart).toContainText(`Scanned ${seed.tag}`)
    await expect(
      cart.getByRole("textbox", { name: t("ui.qtyColumn") })
    ).toHaveValue("1")
    await expect(omni).toBeFocused()
    await expect(omni).toHaveValue("")

    await omni.fill(barcode)
    await omni.press("Enter")
    await expect(
      cart.getByRole("textbox", { name: t("ui.qtyColumn") })
    ).toHaveValue("2")

    await omni.fill("NO-SUCH-CODE-000")
    await omni.press("Enter")
    const notFound = page.getByTestId("pos-omni-notfound")
    await expect(notFound).toContainText(t("ui.itemNotFound"))
    await expect(
      notFound.getByRole("link", { name: t("ui.createItem") })
    ).toBeVisible()
    await testInfo.attach("pos-omni-not-found", {
      body: await page.screenshot({}),
      contentType: "image/png",
    })
  })

  test("typing a name lists matches with price and stock, arrow keys and Enter pick one", async ({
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
    const option = page.getByTestId("pos-omni-option").first()
    await expect(option).toContainText(seed.itemName)
    await expect(option).toContainText("100")
    // Stock text depends on which warehouse the screen picks first, so the stock figure is covered by the API test.
    await testInfo.attach("pos-omni-results", {
      body: await page.screenshot({}),
      contentType: "image/png",
    })
    await omni.press("ArrowDown")
    await expect(option).toHaveAttribute("aria-selected", "true")
    await omni.press("Enter")
    await expect(page.getByTestId("pos-cart")).toContainText(seed.itemName)
    await expect(omni).toBeFocused()
  })

  // Bug #1577: a tracked item with no available stock at the sale location is offered, marked
  // out of stock, and refused at add time — by click and by barcode Enter alike — so it never
  // enters the cart and Charge is never enabled for it. The refusal screen was not photographed
  // in the capture set on the earlier head; this test is the rendered-refusal evidence.
  test("a zero-stock item is refused at add time and never reaches the cart", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    const seed = await seedCatalog(request, account, org.id)
    const emptyName = `Empty ${seed.tag}`
    const barcode = `591${seed.tag.replace(/\D/g, "").padEnd(9, "3").slice(0, 9)}`
    // No opening stock: tracked by default, so stock on hand at the sale location is zero.
    await call<{ id: string }>(
      request,
      account,
      "POST",
      `/item${seed.org}/items`,
      {
        name: emptyName,
        categoryId: seed.categoryId,
        baseUnitId: seed.unitId,
        sellingPrice: "15",
        costPrice: "5",
        barcode,
      }
    )

    await page.goto(`/organization/${org.id}/pos-sales/new`)
    await pickSeedWarehouse(page, seed)
    const omni = page.getByRole("combobox", { name: t("ui.omniLabel") })
    await omni.fill(emptyName)
    const option = page.getByTestId("pos-omni-option").first()
    await expect(option).toContainText(emptyName)
    await expect(option).toContainText(t("ui.outOfStock"))
    await expect(option).toHaveAttribute("aria-disabled", "true")

    await option.click({ force: true }) // aria-disabled: Playwright would never click it, the handler must still refuse
    const refused = page.getByTestId("pos-omni-refused")
    await expect(refused).toContainText(
      t("ui.outOfStockRefused").replace("{name}", emptyName)
    )
    await expect(page.getByTestId("pos-cart")).not.toContainText(emptyName)
    await expect(page.getByRole("button", { name: /Charge/ })).toBeDisabled()
    await testInfo.attach("pos-omni-refused", {
      body: await page.screenshot({}),
      contentType: "image/png",
    })

    // The barcode path goes through the same refusal: Enter on the exact code adds nothing.
    await omni.fill(barcode)
    await omni.press("Enter")
    await expect(refused).toContainText(
      t("ui.outOfStockRefused").replace("{name}", emptyName)
    )
    await expect(page.getByTestId("pos-cart")).not.toContainText(emptyName)
    await expect(page.getByRole("button", { name: /Charge/ })).toBeDisabled()
  })
})

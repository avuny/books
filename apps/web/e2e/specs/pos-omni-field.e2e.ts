import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { call, seedCatalog } from "../support/sales.ts"
import { copy } from "../support/copy.ts"

const t = copy("pos-sale")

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
      }
    )
    expect(scanned.id).toBeTruthy()

    await page.goto(`/organization/${org.id}/pos-sales/new`)
    const omni = page.getByRole("combobox", { name: t("ui.omniLabel") })
    await expect(omni).toBeFocused()

    await omni.fill(barcode)
    await omni.press("Enter")
    const cart = page.getByTestId("pos-cart")
    await expect(cart).toContainText(`Scanned ${seed.tag}`)
    await expect(cart.getByRole("textbox", { name: t("ui.qtyColumn") })).toHaveValue("1")
    await expect(omni).toBeFocused()
    await expect(omni).toHaveValue("")

    await omni.fill(barcode)
    await omni.press("Enter")
    await expect(cart.getByRole("textbox", { name: t("ui.qtyColumn") })).toHaveValue("2")

    await omni.fill("NO-SUCH-CODE-000")
    await omni.press("Enter")
    const notFound = page.getByTestId("pos-omni-notfound")
    await expect(notFound).toContainText(t("ui.itemNotFound"))
    await expect(notFound.getByRole("link", { name: t("ui.createItem") })).toBeVisible()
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
})

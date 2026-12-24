import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { call, seedCatalog } from "../support/sales.ts"

/**
 * #990: quantities reached the screen as the raw API decimal. The reorder point on the item detail
 * read "50.000000" beside prices rendered as "0.09", and the dashboard's lowest stock list printed
 * the on-hand the same way. Both render sites now go through `formatQuantity`.
 */
test.describe("item quantities render formatted (#990)", () => {
  test("the reorder point is the formatted quantity, not the raw API decimal", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const base = `/organizations/${org.id}`
    const tag = uniqueId()

    const unit = await call<{ id: string }>(
      request,
      account,
      "POST",
      `/unit${base}/units`,
      { name: `Piece ${tag}`, symbol: `pc${tag}`.slice(0, 8), type: "count" }
    )
    const category = await call<{ id: string }>(
      request,
      account,
      "POST",
      `/itemCategory${base}/item-categories`,
      { name: `Category ${tag}` }
    )
    const item = await call<{ id: string }>(
      request,
      account,
      "POST",
      `/item${base}/items`,
      {
        name: `Cement bag ${tag}`,
        categoryId: category.id,
        baseUnitId: unit.id,
        costPrice: "10",
        sellingPrice: "20",
        reorderPoint: "50",
      }
    )

    await page.goto(`/organization/${org.id}/items/${item.id}`)
    await expect(page.getByText("Reorder point")).toBeVisible()
    await expect(page.getByText("50.000000")).toHaveCount(0)
    await expect(page.getByText("50", { exact: true })).toBeVisible()
  })

  test("the dashboard stock card prints the lowest on-hand as a quantity", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    // seedCatalog supplies the warehouse and its stockable bin, so this item can carry opening stock.
    const catalog = await seedCatalog(request, account, org.id)
    const tag = uniqueId()
    const itemName = `Low stock ${tag}`
    // 50 on hand against a reorder point of 100, so the stock card's lowest list carries the row.
    const item = await call<{ id: string }>(
      request,
      account,
      "POST",
      `/item${catalog.org}/items`,
      {
        name: itemName,
        categoryId: catalog.categoryId,
        baseUnitId: catalog.unitId,
        costPrice: "40",
        sellingPrice: "100",
        reorderPoint: "100",
        openingStock: {
          lines: [
            { locationId: catalog.locationId, quantity: "50", cost: "40" },
          ],
        },
      }
    )
    expect(item.id).toBeTruthy()

    const ready = page.waitForResponse(
      (r) =>
        r
          .url()
          .includes(
            `/dashboard/organizations/${org.id}/widgets/stock_snapshot`
          ) && r.status() === 200,
      { timeout: 20_000 }
    )
    await page.goto(`/organization/${org.id}`)
    await ready

    const card = page.getByTestId("widget-stock_snapshot")
    await expect(card).toHaveAttribute("data-state", "ready")
    await expect(card).toContainText(itemName)
    // The API sends "50.000000"; the card must not print the padding.
    await expect(card).not.toContainText("50.000000")
    await expect(card).toContainText("50")
    await testInfo.attach("dashboard-stock-card-lowest", {
      body: await card.screenshot({ animations: "disabled" }),
      contentType: "image/png",
    })
  })
})

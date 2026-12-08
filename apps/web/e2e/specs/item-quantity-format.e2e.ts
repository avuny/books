import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { call } from "../support/sales.ts"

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
})

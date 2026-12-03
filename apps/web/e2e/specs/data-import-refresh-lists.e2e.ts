import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { chooseFile, uploadAndMap } from "../support/data-import.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

// Regression: the item table was opened before an import and kept showing the old rows after it,
// because nothing told the cached list to refetch. The page is never reloaded between the steps
// here (client-side navigation only), so only the app's own cache refresh can show the new row.
test.describe("lists refresh after an import (real browser, real API, real database)", () => {
  test("an item table opened before the import shows the imported item afterwards", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const id = uniqueId().slice(-6)
    const headers = { authorization: `Bearer ${account.accessToken}` }
    const unit = { name: `E2E Piece ${id}`, symbol: `pc${id}` }
    const category = { name: `E2E Category ${id}` }
    const u = await request.post(
      `${API_URL}/api/unit/organizations/${org.id}/units`,
      {
        data: { ...unit, type: "count" },
        headers,
      }
    )
    expect(u.ok(), await u.text()).toBe(true)
    const c = await request.post(
      `${API_URL}/api/itemCategory/organizations/${org.id}/item-categories`,
      {
        data: category,
        headers,
      }
    )
    expect(c.ok(), await c.text()).toBe(true)

    const itemName = `E2E Refresh Widget ${id}`
    const csv = [
      "name,sku,categoryId,baseUnitId,sellingPrice",
      `${itemName},RW-${id},${category.name},${unit.symbol},25`,
    ].join("\n")

    // Client-side navigation: no reload, so the query cache survives.
    const navigate = (path: string) =>
      page.evaluate((p) => {
        window.history.pushState({}, "", p)
        window.dispatchEvent(new PopStateEvent("popstate"))
      }, path)

    // 1. Open the item table first. It is empty and now cached.
    await page.goto(`/organization/${org.id}/items`)
    await expect(page).toHaveURL(new RegExp(`/organization/${org.id}/items`))
    await page.waitForLoadState("networkidle")
    await expect(page.getByRole("table").getByText(itemName)).toHaveCount(0)

    // 2. Import one item without reloading the page.
    await navigate(`/organization/${org.id}/data/import`)
    await page.getByLabel(t("import.entity")).selectOption({ label: "Items" })
    await chooseFile(page, "items.csv", "text/csv", csv)
    await uploadAndMap(page, 1, [
      "name",
      "sku",
      "categoryId",
      "baseUnitId",
      "sellingPrice",
    ])
    await page.getByRole("checkbox", { name: t("import.run.confirm") }).check()
    await page.getByRole("button", { name: t("import.run.start") }).click()
    await expect(page.getByText(t("import.run.done"))).toBeVisible({
      timeout: 30_000,
    })

    // 3. Back to the item table, still without a reload: the new row is there.
    await navigate(`/organization/${org.id}/items`)
    await expect(page.getByRole("table").getByText(itemName)).toBeVisible({
      timeout: 15_000,
    })
  })
})

import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { chooseFile, fill, uploadAndMap } from "../support/data-import.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

interface ItemRow {
  name: string
  sku?: string | null
}

// Happy path for items. The category and the unit are named in the file and resolved by the
// import to the records created in the arrange step. The file is synthetic, built here.
test.describe("items import (real browser, real API, real database)", () => {
  test("a CSV of items is imported, with its category and unit resolved by name", async ({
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
      { data: { ...unit, type: "count" }, headers }
    )
    expect(u.ok(), await u.text()).toBe(true)
    const c = await request.post(
      `${API_URL}/api/itemCategory/organizations/${org.id}/item-categories`,
      { data: category, headers }
    )
    expect(c.ok(), await c.text()).toBe(true)

    const rows = [
      { name: `E2E Widget A ${id}`, sku: `WA-${id}` },
      { name: `E2E Widget B ${id}`, sku: `WB-${id}` },
    ]
    const csv = [
      "name,sku,categoryId,baseUnitId,sellingPrice",
      ...rows.map(
        (r) => `${r.name},${r.sku},${category.name},${unit.symbol},25`
      ),
    ].join("\n")

    await page.goto(`/organization/${org.id}/data/import`)
    await page.getByLabel(t("import.entity")).selectOption({ label: "Items" })
    await chooseFile(page, "items.csv", "text/csv", csv)
    await uploadAndMap(page, 2, [
      "name",
      "sku",
      "categoryId",
      "baseUnitId",
      "sellingPrice",
    ])

    await expect(
      page.getByText(fill(t("import.run.valid"), { count: 2 }))
    ).toBeVisible()
    await page.getByRole("checkbox", { name: t("import.run.confirm") }).check()
    await page.getByRole("button", { name: t("import.run.start") }).click()
    await expect(page.getByText(t("import.run.done"))).toBeVisible({
      timeout: 30_000,
    })
    await expect(
      page.getByText(fill(t("import.run.created"), { count: 2 }))
    ).toBeVisible()

    // Read back through the real API: both items exist with their SKUs.
    const res = await request.get(
      `${API_URL}/api/item/organizations/${org.id}/items?limit=100`,
      { headers }
    )
    expect(res.ok(), await res.text()).toBe(true)
    const body = (await res.json()) as {
      data: ItemRow[] | { items: ItemRow[] }
    }
    const items = Array.isArray(body.data) ? body.data : body.data.items
    for (const r of rows) {
      const found = items.find((i) => i.name === r.name)
      expect(found, `item ${r.name} exists`).toBeTruthy()
      expect(found?.sku).toBe(r.sku)
    }
  })
})

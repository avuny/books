import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { chooseFile, fill, uploadAndMap } from "../support/data-import.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

type IdOnly = { id: string }

// The items-with-opening-columns path of the items import: the flat opening stock columns become
// openingStock on the create input, and creating the item posts the stock. The reconciliation
// panel only covers the dedicated opening-stock import, so this test reads the stock back through
// the real API. Synthetic data only: one made-up unit, category, warehouse and item.
test.describe("items import with opening stock columns (real browser, real API, real database)", () => {
  test("a new item imported with opening stock columns carries its stock afterwards", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    // Posting stock takes longer than the default 30 s.
    test.setTimeout(120_000)
    const org = await createOrganization(request, account)
    const id = uniqueId().slice(-6)
    const headers = { authorization: `Bearer ${account.accessToken}` }
    const base = `${API_URL}/api`
    const orgPath = `/organizations/${org.id}`

    // Arrange: a unit, a category and a warehouse with a stockable default location.
    const unit = { name: `E2E Piece ${id}`, symbol: `pc${id}` }
    const u = await request.post(`${base}/unit${orgPath}/units`, {
      data: { ...unit, type: "count" },
      headers,
    })
    expect(u.ok(), await u.text()).toBe(true)
    const category = { name: `E2E Category ${id}` }
    const c = await request.post(
      `${base}/itemCategory${orgPath}/item-categories`,
      { data: category, headers }
    )
    expect(c.ok(), await c.text()).toBe(true)
    const w = await request.post(`${base}/warehouse${orgPath}/warehouses`, {
      data: {
        code: `W${id}`.toUpperCase(),
        name: `E2E Warehouse ${id}`,
        createDefaultLocation: true,
      },
      headers,
    })
    expect(w.ok(), await w.text()).toBe(true)
    const warehouse = ((await w.json()) as { data: IdOnly }).data
    const lres = await request.get(
      `${base}/warehouseLocation${orgPath}/locations`,
      { headers }
    )
    expect(lres.ok(), await lres.text()).toBe(true)
    const lbody = ((await lres.json()) as { data: unknown }).data
    const locations = Array.isArray(lbody)
      ? (lbody as (IdOnly & { warehouseId?: string; isStockable?: boolean })[])
      : ((
          lbody as {
            items?: (IdOnly & { warehouseId?: string; isStockable?: boolean })[]
          }
        ).items ?? [])
    const mine = locations.filter((l) => l.warehouseId === warehouse.id)
    const location = mine.find((l) => l.isStockable) ?? mine[0]
    expect(location, "the warehouse has a default location").toBeTruthy()

    const item = { name: `E2E Widget ${id}`, sku: `W-${id}` }
    const csv = [
      "name,sku,categoryId,baseUnitId,sellingPrice,openingLocationId,openingQuantity,openingCost",
      `${item.name},${item.sku},${category.name},${unit.symbol},25,${location.id},12,40`,
    ].join("\n")

    await page.goto(`/organization/${org.id}/data/import`)
    await page.getByLabel(t("import.entity")).selectOption({ label: "Items" })
    await chooseFile(page, "items-opening.csv", "text/csv", csv)
    await uploadAndMap(page, 1, [
      "name",
      "sku",
      "categoryId",
      "baseUnitId",
      "sellingPrice",
      "openingLocationId",
      "openingQuantity",
      "openingCost",
    ])

    await expect(
      page.getByText(fill(t("import.run.valid"), { count: 1 }))
    ).toBeVisible()
    await page.getByRole("checkbox", { name: t("import.run.confirm") }).check()
    await page.getByRole("button", { name: t("import.run.start") }).click()
    // On failure, show what the page said instead of a bare timeout.
    await expect(page.getByText(t("import.run.done")))
      .toBeVisible({
        timeout: 45_000,
      })
      .catch(async (e: unknown) => {
        const seen = await page
          .locator("body")
          .innerText()
          .catch(() => "")
        throw new Error(
          `import did not finish. Page text: ${seen.slice(0, 1500)}\n${String(e)}`
        )
      })
    // On a failed row, fetch the rejected-rows CSV so the error is in the failure message
    // instead of a bare "Created: 1 not found".
    const readRejected = async (): Promise<string> => {
      const jobs = await request.get(
        `${base}/dataExchange${orgPath}/data-exchange/imports?limit=5`,
        { headers }
      )
      if (!jobs.ok())
        return `listing the import jobs failed: ${await jobs.text()}`
      const jobList = (
        (await jobs.json()) as {
          data: { items?: { id: string }[] } | { id: string }[]
        }
      ).data
      const first = Array.isArray(jobList) ? jobList[0] : jobList.items?.[0]
      if (!first) return "no import job found"
      const rejected = await request.get(
        `${base}/dataExchange${orgPath}/data-exchange/imports/${first.id}/rejected`,
        { headers }
      )
      return rejected.ok()
        ? await rejected.text()
        : `rejected fetch failed: ${await rejected.text()}`
    }
    await expect(page.getByText(fill(t("import.run.created"), { count: 1 })))
      .toBeVisible()
      .catch(async (e: unknown) => {
        const seen = await page
          .locator("body")
          .innerText()
          .catch(() => "")
        const rejected = await readRejected().catch(() => "")
        throw new Error(
          `row did not import. Page text: ${seen.slice(0, 800)}\nRejected CSV: ${rejected.slice(0, 800)}\n${String(e)}`
        )
      })

    // Read back through the real API: the item exists and its opening stock is posted.
    const res = await request.get(`${base}/item${orgPath}/items?limit=100`, {
      headers,
    })
    expect(res.ok(), await res.text()).toBe(true)
    const body = (await res.json()) as {
      data:
        | (IdOnly & { name: string; sku?: string | null })[]
        | { items: (IdOnly & { name: string; sku?: string | null })[] }
    }
    const items = Array.isArray(body.data) ? body.data : body.data.items
    const found = items.find((i) => i.sku === item.sku)
    expect(found, `item ${item.sku} exists`).toBeTruthy()
    const stock = await request.get(
      `${base}/stockMovement${orgPath}/items/${found!.id}/stock`,
      { headers }
    )
    expect(stock.ok(), await stock.text()).toBe(true)
    const stockBody = ((await stock.json()) as { data: { onHand: string } })
      .data
    expect(Number(stockBody.onHand)).toBe(12)
  })
})

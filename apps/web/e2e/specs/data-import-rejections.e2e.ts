import { readFile } from "node:fs/promises"
import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import {
  chooseFile,
  fill,
  listUnits,
  startUnitsImport,
  uploadAndMap,
} from "../support/data-import.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

interface ItemRow {
  name: string
  sku?: string | null
}

// Rows the import refuses, with the rest of the file still imported. Files are synthetic.
test.describe("data import rejections (real browser, real API, real database)", () => {
  test("a unit that already exists is skipped and not created twice, a new one is created", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const id = uniqueId().slice(-6)
    const headers = { authorization: `Bearer ${account.accessToken}` }
    const existing = { name: `E2E Existing ${id}`, symbol: `ex${id}` }
    const fresh = { name: `E2E Fresh ${id}`, symbol: `fr${id}` }
    const made = await request.post(
      `${API_URL}/api/unit/organizations/${org.id}/units`,
      { data: { ...existing, type: "count" }, headers }
    )
    expect(made.ok(), await made.text()).toBe(true)

    const csv = [
      "name,symbol,type",
      `${existing.name},${existing.symbol},count`,
      `${fresh.name},${fresh.symbol},count`,
    ].join("\n")
    await startUnitsImport(page, org.id)
    await chooseFile(page, "units.csv", "text/csv", csv)
    await uploadAndMap(page, 2)

    await expect(
      page.getByText(fill(t("import.run.valid"), { count: 1 }))
    ).toBeVisible()
    await expect(
      page.getByText(fill(t("import.run.invalid"), { count: 1 }))
    ).toBeVisible()
    await page.getByRole("checkbox", { name: t("import.run.confirm") }).check()
    await page.getByRole("button", { name: t("import.run.start") }).click()
    await expect(page.getByText(t("import.run.done"))).toBeVisible({
      timeout: 30_000,
    })
    await expect(
      page.getByText(fill(t("import.run.created"), { count: 1 }))
    ).toBeVisible()

    const symbols = (await listUnits(request, account.accessToken, org.id)).map(
      (u) => u.symbol
    )
    expect(symbols.filter((s) => s === existing.symbol)).toHaveLength(1)
    expect(symbols).toContain(fresh.symbol)
  })

  test("an item whose category does not exist is rejected and the valid item is still imported", async ({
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

    const good = { name: `E2E Good Item ${id}`, sku: `GD-${id}` }
    const bad = { name: `E2E Bad Item ${id}`, sku: `BD-${id}` }
    const csv = [
      "name,sku,categoryId,baseUnitId",
      `${good.name},${good.sku},${category.name},${unit.symbol}`,
      `${bad.name},${bad.sku},No Such Category ${id},${unit.symbol}`,
    ].join("\n")
    await page.goto(`/organization/${org.id}/data/import`)
    await page.getByLabel(t("import.entity")).selectOption({ label: "Items" })
    await chooseFile(page, "items.csv", "text/csv", csv)
    await uploadAndMap(page, 2, ["name", "sku", "categoryId", "baseUnitId"])

    await expect(
      page.getByText(fill(t("import.run.valid"), { count: 1 }))
    ).toBeVisible()
    await expect(
      page.getByText(fill(t("import.run.invalid"), { count: 1 }))
    ).toBeVisible()
    // The rejected rows file names the rejected row and not the good one.
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page
        .getByRole("button", { name: t("import.run.downloadRejected") })
        .click(),
    ])
    const report = await readFile(await download.path(), "utf8")
    expect(report).toContain(bad.sku)
    expect(report).not.toContain(good.sku)

    await page.getByRole("checkbox", { name: t("import.run.confirm") }).check()
    await page.getByRole("button", { name: t("import.run.start") }).click()
    await expect(page.getByText(t("import.run.done"))).toBeVisible({
      timeout: 30_000,
    })
    await expect(
      page.getByText(fill(t("import.run.created"), { count: 1 }))
    ).toBeVisible()

    const res = await request.get(
      `${API_URL}/api/item/organizations/${org.id}/items?limit=100`,
      { headers }
    )
    expect(res.ok(), await res.text()).toBe(true)
    const body = (await res.json()) as {
      data: ItemRow[] | { items: ItemRow[] }
    }
    const items = Array.isArray(body.data) ? body.data : body.data.items
    expect(items.map((i) => i.name)).toContain(good.name)
    expect(items.map((i) => i.name)).not.toContain(bad.name)
  })
})

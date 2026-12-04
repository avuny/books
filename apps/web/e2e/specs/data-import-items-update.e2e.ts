import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { chooseFile, fill, uploadAndMap } from "../support/data-import.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

interface ItemRow {
  id: string
  name: string
  sku?: string | null
  description?: string | null
  sellingPrice?: string | null
}

// Update mode on items, matched by SKU. A blank description cell keeps the old text
// (blank cells never erase). Files are synthetic, built here.
test.describe("items import update mode (real browser, real API, real database)", () => {
  for (const mode of ["UPDATE_ONLY", "UPSERT"] as const) {
    test(`${mode}: a matching item is updated, ${mode === "UPSERT" ? "an unknown one is added" : "an unknown one is rejected"}`, async ({
      signedInPage: page,
      account,
      request,
    }) => {
      const org = await createOrganization(request, account)
      const id = uniqueId().slice(-6)
      const headers = { authorization: `Bearer ${account.accessToken}` }

      const u = await request.post(
        `${API_URL}/api/unit/organizations/${org.id}/units`,
        {
          data: { name: `E2E Piece ${id}`, symbol: `pc${id}`, type: "count" },
          headers,
        }
      )
      expect(u.ok(), await u.text()).toBe(true)
      const unitId = ((await u.json()) as { data: { id: string } }).data.id
      const c = await request.post(
        `${API_URL}/api/itemCategory/organizations/${org.id}/item-categories`,
        { data: { name: `E2E Category ${id}` }, headers }
      )
      expect(c.ok(), await c.text()).toBe(true)
      const categoryId = ((await c.json()) as { data: { id: string } }).data.id

      const itemA = {
        name: `E2E UpdItem A ${id}`,
        sku: `UA-${id}`,
        description: `Keep desc ${id}`,
        categoryId,
        baseUnitId: unitId,
        sellingPrice: "25",
      }
      const created = await request.post(
        `${API_URL}/api/item/organizations/${org.id}/items`,
        { data: itemA, headers }
      )
      expect(created.ok(), await created.text()).toBe(true)

      const ghost = `E2E UpdItem New ${id}`
      const csv = [
        "name,sku,description,categoryId,baseUnitId,sellingPrice",
        // Blank description on purpose: the old text must survive. Price changes.
        `${itemA.name},${itemA.sku},,E2E Category ${id},pc${id},99`,
        `${ghost},UN-${id},New desc ${id},E2E Category ${id},pc${id},55`,
      ].join("\n")

      await page.goto(`/organization/${org.id}/data/import`)
      await page.getByLabel(t("import.entity")).selectOption({ label: "Items" })
      await chooseFile(page, "items.csv", "text/csv", csv)
      const select = page.locator("#import-mode")
      await expect(select).toHaveValue("CREATE_ONLY")
      await select.selectOption({ label: t(`import.modes.${mode}`) })
      // The file always has 2 rows; the mode decides how many are valid.
      await uploadAndMap(page, 2, [
        "name",
        "sku",
        "description",
        "categoryId",
        "baseUnitId",
        "sellingPrice",
      ])
      await page
        .getByRole("checkbox", { name: t("import.run.confirm") })
        .check()
      await page.getByRole("button", { name: t("import.run.start") }).click()
      await expect(page.getByText(t("import.run.done"))).toBeVisible({
        timeout: 30_000,
      })
      await expect(
        page.getByText(fill(t("import.run.updated"), { count: 1 }))
      ).toBeVisible()
      await expect(
        page.getByText(
          fill(t("import.run.created"), { count: mode === "UPSERT" ? 1 : 0 })
        )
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
      const readDetail = async (name: string) => {
        const row = items.find((i) => i.name === name)
        expect(row, `item ${name} exists`).toBeTruthy()
        const one = await request.get(
          `${API_URL}/api/item/organizations/${org.id}/items/${row!.id}`,
          { headers }
        )
        expect(one.ok(), await one.text()).toBe(true)
        return {
          list: row!,
          detail: ((await one.json()) as { data: ItemRow }).data,
        }
      }

      const a = await readDetail(itemA.name)
      expect(a.detail.description).toBe(itemA.description)
      expect(Number(a.detail.sellingPrice)).toBe(99)

      const ghostRow = items.find((i) => i.name === ghost)
      if (mode === "UPSERT") {
        expect(ghostRow, `item ${ghost} created`).toBeTruthy()
        const ghostDetail = (await readDetail(ghost)).detail
        expect(Number(ghostDetail.sellingPrice)).toBe(55)
      } else {
        expect(ghostRow).toBeUndefined()
      }
    })
  }
})

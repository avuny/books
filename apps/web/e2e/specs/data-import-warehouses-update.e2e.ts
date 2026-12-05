import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { chooseFile, fill, uploadAndMap } from "../support/data-import.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

interface WarehouseRow {
  id: string
  code: string
  name: string
  city?: string | null
}

// Update mode on warehouses, matched by code. A blank city cell keeps the old city (blank cells
// never erase). Files are synthetic, built here.
test.describe("warehouses import update mode (real browser, real API, real database)", () => {
  for (const mode of ["UPDATE_ONLY", "UPSERT"] as const) {
    test(`${mode}: a matching warehouse is updated, ${mode === "UPSERT" ? "an unknown one is added" : "an unknown one is rejected"}`, async ({
      signedInPage: page,
      account,
      request,
    }) => {
      const org = await createOrganization(request, account)
      const id = uniqueId().slice(-6).toUpperCase()
      const headers = { authorization: `Bearer ${account.accessToken}` }
      const a = {
        code: `UA${id}`,
        name: `E2E Old WH ${id}`,
        city: `Keep City ${id}`,
      }
      const created = await request.post(
        `${API_URL}/api/warehouse/organizations/${org.id}/warehouses`,
        { data: { ...a, createDefaultLocation: true }, headers }
      )
      expect(created.ok(), await created.text()).toBe(true)

      const ghost = { code: `UN${id}`, name: `E2E New WH ${id}` }
      const csv = [
        "code,name,city",
        // Blank city on purpose: the old city must survive. The name changes.
        `${a.code},E2E Renamed WH ${id},`,
        `${ghost.code},${ghost.name},New City ${id}`,
      ].join("\n")

      await page.goto(`/organization/${org.id}/data/import`)
      await page
        .getByLabel(t("import.entity"))
        .selectOption({ label: "Warehouses" })
      await chooseFile(page, "warehouses.csv", "text/csv", csv)
      const select = page.locator("#import-mode")
      await expect(select).toHaveValue("CREATE_ONLY")
      await select.selectOption({ label: t(`import.modes.${mode}`) })
      await uploadAndMap(page, 2, ["code", "name", "city"])
      await page
        .getByRole("checkbox", { name: t("import.run.confirm") })
        .check()
      await page.getByRole("button", { name: t("import.run.start") }).click()
      await expect(page.getByText(t("import.run.done"))).toBeVisible({
        timeout: 30_000,
      })
      // Whole page text, so a failure here shows what the run actually reported. The app shell
      // nests a <main> inside a <main>, so read the inner content one.
      const wanted = fill(t("import.run.created"), {
        count: mode === "UPSERT" ? 1 : 0,
      })
      const summary = await page.locator("main").last().innerText()
      let rejected = ""
      if (summary.includes("Download rejected rows")) {
        const [dl] = await Promise.all([
          page.waitForEvent("download"),
          page.getByText("Download rejected rows").click(),
        ])
        const path = await dl.path()
        rejected = (await import("node:fs")).readFileSync(path, "utf8")
      }
      expect(summary + "\n--- rejected rows ---\n" + rejected).toContain(
        wanted
      )
      await expect(
        page.getByText(fill(t("import.run.updated"), { count: 1 }))
      ).toBeVisible()
      await expect(
        page.getByText(
          fill(t("import.run.created"), { count: mode === "UPSERT" ? 1 : 0 })
        )
      ).toBeVisible()

      const res = await request.get(
        `${API_URL}/api/warehouse/organizations/${org.id}/warehouses?limit=100`,
        { headers }
      )
      expect(res.ok(), await res.text()).toBe(true)
      const body = (await res.json()) as {
        data: WarehouseRow[] | { items: WarehouseRow[] }
      }
      const list = Array.isArray(body.data) ? body.data : body.data.items
      const readDetail = async (row: WarehouseRow) => {
        const one = await request.get(
          `${API_URL}/api/warehouse/organizations/${org.id}/warehouses/${row.id}`,
          { headers }
        )
        expect(one.ok(), await one.text()).toBe(true)
        return ((await one.json()) as { data: WarehouseRow }).data
      }

      const rowA = list.find((w) => w.code === a.code)
      expect(rowA, "warehouse A exists").toBeTruthy()
      const detailA = await readDetail(rowA!)
      expect(detailA.name).toBe(`E2E Renamed WH ${id}`)
      expect(detailA.city).toBe(a.city)

      const rowGhost = list.find((w) => w.code === ghost.code)
      if (mode === "UPSERT") {
        expect(rowGhost, "warehouse created").toBeTruthy()
        expect((await readDetail(rowGhost!)).city).toBe(`New City ${id}`)
      } else {
        expect(rowGhost).toBeUndefined()
      }
    })
  }
})

import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { chooseFile, fill, uploadAndMap } from "../support/data-import.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

interface CategoryRow {
  id: string
  name: string
  description: string | null
}

// Update mode on item categories, matched by name (root categories: parentId|name). One row
// changes the description, one has a blank description cell and keeps its old value (blank cells
// never erase). Files are synthetic, built here.
test.describe("item categories import update mode (real browser, real API, real database)", () => {
  for (const mode of ["UPDATE_ONLY", "UPSERT"] as const) {
    test(`${mode}: matching categories are updated, ${mode === "UPSERT" ? "an unknown one is added" : "an unknown one is rejected"}`, async ({
      signedInPage: page,
      account,
      request,
    }) => {
      const org = await createOrganization(request, account)
      const id = uniqueId().slice(-6)
      const headers = { authorization: `Bearer ${account.accessToken}` }
      const url = `${API_URL}/api/itemCategory/organizations/${org.id}/item-categories`
      const a = { name: `E2E Cat A ${id}`, description: `Old Desc A ${id}` }
      const b = { name: `E2E Cat B ${id}`, description: `Keep Desc B ${id}` }
      for (const category of [a, b]) {
        const r = await request.post(url, { data: category, headers })
        expect(r.ok(), await r.text()).toBe(true)
      }

      const ghost = `E2E Cat New ${id}`
      const csv = [
        "name,description",
        `${a.name},New Desc A ${id}`,
        // Blank description on purpose: the old text must survive.
        `${b.name},`,
        `${ghost},Ghost Desc ${id}`,
      ].join("\n")

      await page.goto(`/organization/${org.id}/data/import`)
      await page
        .getByLabel(t("import.entity"))
        .selectOption({ label: "Item categories" })
      await chooseFile(page, "item-categories.csv", "text/csv", csv)
      const select = page.locator("#import-mode")
      await expect(select).toHaveValue("CREATE_ONLY")
      await select.selectOption({ label: t(`import.modes.${mode}`) })
      await uploadAndMap(page, 3, ["name", "description"])
      await page
        .getByRole("checkbox", { name: t("import.run.confirm") })
        .check()
      await page.getByRole("button", { name: t("import.run.start") }).click()
      await expect(page.getByText(t("import.run.done"))).toBeVisible({
        timeout: 30_000,
      })
      // Whole page text, so a failure here shows what the run actually reported. The app shell
      // nests a <main> inside a <main>, so read the inner content one.
      const main = await page.locator("main").last().innerText()
      let rejected = ""
      if (main.includes("Download rejected rows")) {
        const [dl] = await Promise.all([
          page.waitForEvent("download"),
          page.getByText("Download rejected rows").click(),
        ])
        const path = await dl.path()
        rejected = (await import("node:fs")).readFileSync(path, "utf8")
      }
      const report = main + "\n--- rejected rows ---\n" + rejected
      // The changed description updates; the blank-cell row is a no-change match and
      // counts as unchanged (AC9).
      expect(report).toContain(fill(t("import.run.updated"), { count: 1 }))
      expect(report).toContain(fill(t("import.run.unchanged"), { count: 1 }))
      expect(report).toContain(
        fill(t("import.run.created"), { count: mode === "UPSERT" ? 1 : 0 })
      )

      const res = await request.get(`${url}?limit=100`, { headers })
      expect(res.ok(), await res.text()).toBe(true)
      const body = (await res.json()) as {
        data: CategoryRow[] | { items: CategoryRow[] }
      }
      const categories = Array.isArray(body.data) ? body.data : body.data.items
      expect(categories.find((x) => x.name === a.name)?.description).toBe(
        `New Desc A ${id}`
      )
      expect(categories.find((x) => x.name === b.name)?.description).toBe(
        b.description
      )
      const created = categories.find((x) => x.name === ghost)
      if (mode === "UPSERT")
        expect(created?.description).toBe(`Ghost Desc ${id}`)
      else expect(created).toBeUndefined()
    })
  }
})

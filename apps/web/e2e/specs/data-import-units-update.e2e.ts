import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { chooseFile, fill, uploadAndMap } from "../support/data-import.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

interface UnitRow {
  id: string
  name: string
  symbol: string
}

// Update mode on units. A unit is found by its symbol (strong) or its name (weak), so the test
// renames one unit through the symbol and re-symbols another through the name. The type column is
// immutable on update, so the update rows leave it blank (blank cells never reach the input) and
// only the UPSERT create carries it. Files are synthetic, built here.
test.describe("units import update mode (real browser, real API, real database)", () => {
  for (const mode of ["UPDATE_ONLY", "UPSERT"] as const) {
    test(`${mode}: matching units are updated, ${mode === "UPSERT" ? "an unknown one is added" : "an unknown one is rejected"}`, async ({
      signedInPage: page,
      account,
      request,
    }) => {
      const org = await createOrganization(request, account)
      const id = uniqueId().slice(-6)
      const headers = { authorization: `Bearer ${account.accessToken}` }
      const url = `${API_URL}/api/unit/organizations/${org.id}/units`
      const a = { name: `E2E Unit A ${id}`, symbol: `ua${id}`, type: "count" }
      const b = { name: `E2E Unit B ${id}`, symbol: `ub${id}`, type: "weight" }
      for (const unit of [a, b]) {
        const r = await request.post(url, { data: unit, headers })
        expect(r.ok(), await r.text()).toBe(true)
      }

      const ghost = { name: `E2E Unit New ${id}`, symbol: `un${id}` }
      const csv = [
        "name,symbol,type",
        // Matched by symbol, the name changes. Blank type on purpose: it is immutable on update.
        `E2E Renamed Unit ${id},${a.symbol},`,
        // Matched by name, the symbol changes.
        `${b.name},uc${id},`,
        `${ghost.name},${ghost.symbol},count`,
      ].join("\n")

      await page.goto(`/organization/${org.id}/data/import`)
      await page.getByLabel(t("import.entity")).selectOption({ label: "Units" })
      await chooseFile(page, "units.csv", "text/csv", csv)
      const select = page.locator("#import-mode")
      await expect(select).toHaveValue("CREATE_ONLY")
      await select.selectOption({ label: t(`import.modes.${mode}`) })
      await uploadAndMap(page, 3, ["name", "symbol", "type"])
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
      expect(report).toContain(fill(t("import.run.updated"), { count: 2 }))
      expect(report).toContain(
        fill(t("import.run.created"), { count: mode === "UPSERT" ? 1 : 0 })
      )

      const res = await request.get(`${url}?limit=100`, { headers })
      expect(res.ok(), await res.text()).toBe(true)
      const body = (await res.json()) as {
        data: UnitRow[] | { items: UnitRow[] }
      }
      const units = Array.isArray(body.data) ? body.data : body.data.items
      const rowA = units.find((x) => x.symbol === a.symbol)
      expect(rowA?.name).toBe(`E2E Renamed Unit ${id}`)
      const rowB = units.find((x) => x.symbol === `uc${id}`)
      expect(rowB?.name).toBe(b.name)
      const created = units.find((x) => x.symbol === ghost.symbol)
      if (mode === "UPSERT") expect(created?.name).toBe(ghost.name)
      else expect(created).toBeUndefined()
    })
  }
})

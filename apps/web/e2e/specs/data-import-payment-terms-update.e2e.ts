import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { chooseFile, fill, uploadAndMap } from "../support/data-import.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

interface TermRow {
  id: string
  name: string
  days: number
}

// Update mode on payment terms, matched by name. One row changes the days, one has a blank days
// cell and keeps its old value (blank cells never erase). Files are synthetic, built here.
test.describe("payment terms import update mode (real browser, real API, real database)", () => {
  for (const mode of ["UPDATE_ONLY", "UPSERT"] as const) {
    test(`${mode}: matching terms are updated, ${mode === "UPSERT" ? "an unknown one is added" : "an unknown one is rejected"}`, async ({
      signedInPage: page,
      account,
      request,
    }) => {
      const org = await createOrganization(request, account)
      const id = uniqueId().slice(-6)
      const headers = { authorization: `Bearer ${account.accessToken}` }
      const url = `${API_URL}/api/paymentTerm/organizations/${org.id}/payment-terms`
      const a = { name: `E2E Term A ${id}`, method: "NET_DAYS", days: 30 }
      const b = { name: `E2E Term B ${id}`, method: "NET_DAYS", days: 15 }
      for (const term of [a, b]) {
        const r = await request.post(url, { data: term, headers })
        expect(r.ok(), await r.text()).toBe(true)
      }

      const ghost = `E2E Term New ${id}`
      const csv = [
        "name,days",
        `${a.name},45`,
        // Blank days on purpose: the old 15 must survive.
        `${b.name},`,
        `${ghost},10`,
      ].join("\n")

      await page.goto(`/organization/${org.id}/data/import`)
      await page
        .getByLabel(t("import.entity"))
        .selectOption({ label: "Payment terms" })
      await chooseFile(page, "payment-terms.csv", "text/csv", csv)
      const select = page.locator("#import-mode")
      await expect(select).toHaveValue("CREATE_ONLY")
      await select.selectOption({ label: t(`import.modes.${mode}`) })
      await uploadAndMap(page, 3, ["name", "days"])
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
      // The changed row updates; the blank-days row is a no-change match and counts as
      // unchanged (AC9).
      expect(report).toContain(fill(t("import.run.updated"), { count: 1 }))
      expect(report).toContain(fill(t("import.run.unchanged"), { count: 1 }))
      expect(report).toContain(
        fill(t("import.run.created"), { count: mode === "UPSERT" ? 1 : 0 })
      )

      const res = await request.get(url, { headers })
      expect(res.ok(), await res.text()).toBe(true)
      const body = (await res.json()) as {
        data: TermRow[] | { items: TermRow[] }
      }
      const terms = Array.isArray(body.data) ? body.data : body.data.items
      expect(terms.find((x) => x.name === a.name)?.days).toBe(45)
      expect(terms.find((x) => x.name === b.name)?.days).toBe(15)
      const created = terms.find((x) => x.name === ghost)
      if (mode === "UPSERT") expect(created?.days).toBe(10)
      else expect(created).toBeUndefined()
    })
  }
})

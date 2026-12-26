import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { chooseFile, fill, uploadAndMap } from "../support/data-import.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

interface AccountRow {
  id: string
  code: string
  name: string
  description: string | null
}

// Update mode on chart-of-accounts, matched by code. Row A changes the name and keeps its old
// description through a blank cell; row B keeps its name through a blank cell and changes the
// description (blank cells never erase). Type is immutable, so the column only feeds the UPSERT
// create. Files are synthetic, built here.
test.describe("accounts import update mode (real browser, real API, real database)", () => {
  for (const mode of ["UPDATE_ONLY", "UPSERT"] as const) {
    test(`${mode}: matching accounts are updated, ${mode === "UPSERT" ? "an unknown one is added" : "an unknown one is rejected"}`, async ({
      signedInPage: page,
      account,
      request,
    }) => {
      const org = await createOrganization(request, account)
      const id = uniqueId().slice(-6).toUpperCase()
      const headers = { authorization: `Bearer ${account.accessToken}` }
      const url = `${API_URL}/api/accounting/organizations/${org.id}/accounts`
      const a = {
        code: `EA${id}`,
        name: `E2E Account A ${id}`,
        description: `Keep Desc A ${id}`,
        type: "EXPENSE",
      }
      const b = {
        code: `EB${id}`,
        name: `E2E Account B ${id}`,
        description: `Old Desc B ${id}`,
        type: "EXPENSE",
      }
      for (const account of [a, b]) {
        const r = await request.post(url, { data: account, headers })
        expect(r.ok(), await r.text()).toBe(true)
      }

      const ghost = { code: `EN${id}`, name: `E2E Account New ${id}` }
      const csv = [
        "code,name,description,type",
        // Blank description on purpose: the old text must survive.
        `${a.code},E2E Renamed Acc ${id},,EXPENSE`,
        // Blank name on purpose: the old name must survive.
        `${b.code},,New Desc B ${id},EXPENSE`,
        `${ghost.code},${ghost.name},Ghost Desc ${id},EXPENSE`,
      ].join("\n")

      await page.goto(`/organization/${org.id}/data/import`)
      await page
        .getByLabel(t("import.entity"))
        .selectOption({ label: "Chart of accounts" })
      await chooseFile(page, "accounts.csv", "text/csv", csv)
      const select = page.locator("#import-mode")
      await expect(select).toHaveValue("CREATE_ONLY")
      await select.selectOption({ label: t(`import.modes.${mode}`) })
      await uploadAndMap(page, 3, ["code", "name", "description", "type"])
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

      // A new organization comes out of creation with the default chart of accounts (#1552), so the
      // chart no longer fits one page and the codes created here sort after the seeded ones. Look
      // each row up by code instead of paging the whole list.
      const findByCode = async (code: string) => {
        const res = await request.get(
          `${url}?search=${encodeURIComponent(code)}`,
          {
            headers,
          }
        )
        expect(res.ok(), await res.text()).toBe(true)
        const body = (await res.json()) as {
          data: AccountRow[] | { items: AccountRow[] }
        }
        const rows = Array.isArray(body.data) ? body.data : body.data.items
        return rows.find((x) => x.code === code)
      }
      const rowA = await findByCode(a.code)
      expect(rowA?.name).toBe(`E2E Renamed Acc ${id}`)
      expect(rowA?.description).toBe(a.description)
      const rowB = await findByCode(b.code)
      expect(rowB?.name).toBe(b.name)
      expect(rowB?.description).toBe(`New Desc B ${id}`)
      const created = await findByCode(ghost.code)
      if (mode === "UPSERT")
        expect(created?.description).toBe(`Ghost Desc ${id}`)
      else expect(created).toBeUndefined()
    })
  }
})

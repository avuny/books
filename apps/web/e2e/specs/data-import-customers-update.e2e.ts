import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { chooseFile, fill, uploadAndMap } from "../support/data-import.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

interface PartyRow {
  id: string
  displayName: string
  legalName?: string | null
  taxNumber?: string | null
}

// Update mode on customers, matched by display name. A blank tax number cell keeps the old
// value (blank cells never erase). Files are synthetic, built here.
test.describe("customers import update mode (real browser, real API, real database)", () => {
  for (const mode of ["UPDATE_ONLY", "UPSERT"] as const) {
    test(`${mode}: a matching customer is updated, ${mode === "UPSERT" ? "an unknown one is added" : "an unknown one is rejected"}`, async ({
      signedInPage: page,
      account,
      request,
    }) => {
      const org = await createOrganization(request, account)
      const id = uniqueId().slice(-6)
      const headers = { authorization: `Bearer ${account.accessToken}` }
      const a = {
        displayName: `E2E Cust A ${id}`,
        legalName: `Old A ${id}`,
        taxNumber: `TX-KEEP-${id}`,
      }
      const created = await request.post(
        `${API_URL}/api/party/organizations/${org.id}/parties`,
        {
          data: { roles: ["CUSTOMER"], partyType: "ORGANIZATION", ...a },
          headers,
        }
      )
      expect(created.ok(), await created.text()).toBe(true)

      const ghost = `E2E Cust New ${id}`
      const csv = [
        "displayName,legalName,taxNumber",
        // Blank tax number on purpose: the old one must survive. Legal name changes.
        `${a.displayName},New A ${id},`,
        `${ghost},New Ghost ${id},TX-NEW-${id}`,
      ].join("\n")

      await page.goto(`/organization/${org.id}/data/import`)
      await page
        .getByLabel(t("import.entity"))
        .selectOption({ label: "Customers" })
      await chooseFile(page, "customers.csv", "text/csv", csv)
      const select = page.locator("#import-mode")
      await expect(select).toHaveValue("CREATE_ONLY")
      await select.selectOption({ label: t(`import.modes.${mode}`) })
      await uploadAndMap(page, 2, ["displayName", "legalName", "taxNumber"])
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
        `${API_URL}/api/party/organizations/${org.id}/parties?role=CUSTOMER&limit=100`,
        { headers }
      )
      expect(res.ok(), await res.text()).toBe(true)
      const body = (await res.json()) as {
        data: PartyRow[] | { items: PartyRow[] }
      }
      const list = Array.isArray(body.data) ? body.data : body.data.items
      const readDetail = async (row: PartyRow) => {
        const one = await request.get(
          `${API_URL}/api/party/organizations/${org.id}/parties/${row.id}?role=CUSTOMER`,
          { headers }
        )
        expect(one.ok(), await one.text()).toBe(true)
        return ((await one.json()) as { data: PartyRow }).data
      }

      const rowA = list.find((p) => p.displayName === a.displayName)
      expect(rowA, "customer A exists").toBeTruthy()
      const detailA = await readDetail(rowA!)
      expect(detailA.legalName).toBe(`New A ${id}`)
      expect(detailA.taxNumber).toBe(a.taxNumber)

      const rowGhost = list.find((p) => p.displayName === ghost)
      if (mode === "UPSERT") {
        expect(rowGhost, "customer created").toBeTruthy()
        const detail = await readDetail(rowGhost!)
        expect(detail.taxNumber).toBe(`TX-NEW-${id}`)
      } else {
        expect(rowGhost).toBeUndefined()
      }
    })
  }
})

import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { uploadAndMap, chooseFile, fill } from "../support/data-import.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

interface PartyRow {
  id: string
  displayName: string
  taxNumber?: string | null
  legalName?: string | null
}

// Happy path for a second data type. Customers have optional columns and a natural key, so this
// covers more than the Units flow. The file is synthetic, built here.
test.describe("customers import (real browser, real API, real database)", () => {
  test("a CSV of customers is imported and the customers exist afterwards", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const id = uniqueId().slice(-6)
    const rows = [
      {
        displayName: `E2E Customer A ${id}`,
        legalName: `E2E A Trading ${id}`,
        taxNumber: `TX-A-${id}`,
      },
      {
        displayName: `E2E Customer B ${id}`,
        legalName: `E2E B Trading ${id}`,
        taxNumber: `TX-B-${id}`,
      },
    ]
    const csv = [
      "displayName,legalName,taxNumber",
      ...rows.map((r) => `${r.displayName},${r.legalName},${r.taxNumber}`),
    ].join("\n")

    await page.goto(`/organization/${org.id}/data/import`)
    await page
      .getByLabel(t("import.entity"))
      .selectOption({ label: "Customers" })
    await chooseFile(page, "customers.csv", "text/csv", csv)
    await uploadAndMap(page, 2, ["displayName", "legalName", "taxNumber"])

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

    // Read back through the real API: both customers exist with the imported fields.
    const res = await request.get(
      `${API_URL}/api/party/organizations/${org.id}/parties?role=CUSTOMER&limit=100`,
      { headers: { authorization: `Bearer ${account.accessToken}` } }
    )
    expect(res.ok(), await res.text()).toBe(true)
    const body = (await res.json()) as {
      data: PartyRow[] | { items: PartyRow[] }
    }
    const parties = Array.isArray(body.data) ? body.data : body.data.items
    for (const r of rows) {
      const found = parties.find((p) => p.displayName === r.displayName)
      expect(found, `customer ${r.displayName} exists`).toBeTruthy()
      // The list does not carry every field, so read the record itself.
      const one = await request.get(
        `${API_URL}/api/party/organizations/${org.id}/parties/${found!.id}?role=CUSTOMER`,
        { headers: { authorization: `Bearer ${account.accessToken}` } }
      )
      expect(one.ok(), await one.text()).toBe(true)
      const detail = ((await one.json()) as { data: PartyRow }).data
      expect(detail.taxNumber).toBe(r.taxNumber)
      expect(detail.legalName).toBe(r.legalName)
    }
  })
})

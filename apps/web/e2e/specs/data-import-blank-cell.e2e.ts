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
}

// On update, a blank cell leaves the existing value unchanged (PR #600). Unit tested
// there; this spec proves it end to end in a real browser. Files are synthetic.
test.describe("blank cell on update keeps the value (real browser, real API, real database)", () => {
  test("a blank cell keeps the old value, a filled cell updates it", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const id = uniqueId().slice(-6)
    const headers = { authorization: `Bearer ${account.accessToken}` }
    const a = { displayName: `E2E Blank A ${id}`, legalName: `Keep A ${id}` }
    const b = { displayName: `E2E Blank B ${id}`, legalName: `Old B ${id}` }
    for (const v of [a, b]) {
      const res = await request.post(
        `${API_URL}/api/party/organizations/${org.id}/parties`,
        {
          data: { roles: ["VENDOR"], partyType: "ORGANIZATION", ...v },
          headers,
        }
      )
      expect(res.ok(), await res.text()).toBe(true)
    }

    const csv = [
      "displayName,legalName",
      `${a.displayName},`,
      `${b.displayName},New B ${id}`,
    ].join("\n")
    await page.goto(`/organization/${org.id}/data/import`)
    await page.getByLabel(t("import.entity")).selectOption({ label: "Vendors" })
    await chooseFile(page, "vendors.csv", "text/csv", csv)
    await page
      .locator("#import-mode")
      .selectOption({ label: t("import.modes.UPDATE_ONLY") })
    await uploadAndMap(page, 2, ["displayName", "legalName"])
    await expect(
      page.getByText(fill(t("import.run.valid"), { count: 2 }))
    ).toBeVisible()
    await page.getByRole("checkbox", { name: t("import.run.confirm") }).check()
    await page.getByRole("button", { name: t("import.run.start") }).click()
    await expect(page.getByText(t("import.run.done"))).toBeVisible({
      timeout: 30_000,
    })
    // The row with a filled cell updates; the all-blank row is a no-change match and
    // counts as unchanged (AC9).
    await expect(
      page.getByText(fill(t("import.run.updated"), { count: 1 }))
    ).toBeVisible()
    await expect(
      page.getByText(fill(t("import.run.unchanged"), { count: 1 }))
    ).toBeVisible()

    const res = await request.get(
      `${API_URL}/api/party/organizations/${org.id}/parties?role=VENDOR&limit=100`,
      { headers }
    )
    expect(res.ok(), await res.text()).toBe(true)
    const body = (await res.json()) as {
      data: PartyRow[] | { items: PartyRow[] }
    }
    const list = Array.isArray(body.data) ? body.data : body.data.items
    const read = async (pid: string) => {
      const one = await request.get(
        `${API_URL}/api/party/organizations/${org.id}/parties/${pid}?role=VENDOR`,
        { headers }
      )
      expect(one.ok(), await one.text()).toBe(true)
      return ((await one.json()) as { data: PartyRow }).data
    }
    const rowA = await read(
      list.find((v) => v.displayName === a.displayName)!.id
    )
    const rowB = await read(
      list.find((v) => v.displayName === b.displayName)!.id
    )
    // Blank cell: untouched. Filled cell: updated.
    expect(rowA.legalName).toBe(a.legalName)
    expect(rowB.legalName).toBe(`New B ${id}`)
  })

  // #778: a blank Name cell on a customer/vendor update row keeps the existing name. The party
  // create schema carries contact refinements, so it has no partial() and update rows validate
  // against the PATCH schema instead.
  test("a blank Name cell keeps the existing name (customer and vendor)", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const id = uniqueId().slice(-6)
    const headers = { authorization: `Bearer ${account.accessToken}` }
    for (const role of ["CUSTOMER", "VENDOR"]) {
      const res = await request.post(
        `${API_URL}/api/party/organizations/${org.id}/parties`,
        {
          data: {
            roles: [role],
            partyType: "ORGANIZATION",
            displayName: `E2E BlankName ${role} ${id}`,
            taxNumber: `TAX-${role}-${id}`,
            legalName: `Old ${role} ${id}`,
          },
          headers,
        }
      )
      expect(res.ok(), await res.text()).toBe(true)
    }

    for (const [entityLabel, role, fileName] of [
      ["Customers", "CUSTOMER", "customers.csv"],
      ["Vendors", "VENDOR", "vendors.csv"],
    ] as const) {
      const csv = [
        "taxNumber,displayName,legalName",
        `TAX-${role}-${id},,New ${role} ${id}`,
      ].join("\n")
      await page.goto(`/organization/${org.id}/data/import`)
      await page
        .getByLabel(t("import.entity"))
        .selectOption({ label: entityLabel })
      await chooseFile(page, fileName, "text/csv", csv)
      await page
        .locator("#import-mode")
        .selectOption({ label: t("import.modes.UPDATE_ONLY") })
      await uploadAndMap(page, 1, ["taxNumber", "displayName", "legalName"])
      await expect(
        page.getByText(fill(t("import.run.valid"), { count: 1 }))
      ).toBeVisible()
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
    }

    for (const role of ["CUSTOMER", "VENDOR"]) {
      const res = await request.get(
        `${API_URL}/api/party/organizations/${org.id}/parties?role=${role}&limit=100`,
        { headers }
      )
      expect(res.ok(), await res.text()).toBe(true)
      const body = (await res.json()) as {
        data: PartyRow[] | { items: PartyRow[] }
      }
      const list = Array.isArray(body.data) ? body.data : body.data.items
      const found = list.find(
        (v) => v.displayName === `E2E BlankName ${role} ${id}`
      )!
      // legalName is on the detail view, not the list.
      const one = await request.get(
        `${API_URL}/api/party/organizations/${org.id}/parties/${found.id}?role=${role}`,
        { headers }
      )
      expect(one.ok(), await one.text()).toBe(true)
      const row = ((await one.json()) as { data: PartyRow }).data
      expect(row.legalName).toBe(`New ${role} ${id}`)
    }
  })
})

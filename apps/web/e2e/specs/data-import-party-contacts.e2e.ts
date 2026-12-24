import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { chooseFile, fill, uploadAndMap } from "../support/data-import.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

interface PartyDetail {
  id: string
  displayName: string
  emails: { email: string; isPrimary: boolean }[]
  phones: { phone: string; isPrimary: boolean }[]
  addresses: {
    addressLine1: string
    city: string | null
    state: string | null
    postalCode: string | null
    countryCode: string | null
    isPrimary: boolean
  }[]
}

// The import-only contact columns of parties: email, phone and the address columns become one
// primary email, phone and address on the party aggregate (prepare in the parties descriptor).
// Synthetic data only: two made-up customers.
test.describe("party contact columns import (real browser, real API, real database)", () => {
  test("a CSV of customers with contact columns is imported, contacts read back from the record", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const id = uniqueId().slice(-6)
    const headers = { authorization: `Bearer ${account.accessToken}` }
    const rows = [
      {
        displayName: `E2E Customer A ${id}`,
        email: `customer-a-${id}@example.com`,
        phone: "+201000000001",
        addressLine1: "1 Nile Street",
        city: "Cairo",
        state: "Cairo",
        postalCode: "11511",
        countryCode: "EG",
      },
      {
        displayName: `E2E Customer B ${id}`,
        email: `customer-b-${id}@example.com`,
        phone: "+201000000002",
        addressLine1: "2 Palm Avenue",
        city: "Giza",
        state: "Giza",
        postalCode: "12511",
        countryCode: "EG",
      },
    ]
    const csv = [
      "displayName,email,phone,addressLine1,city,state,postalCode,countryCode",
      ...rows.map(
        (r) =>
          `${r.displayName},${r.email},${r.phone},${r.addressLine1},${r.city},${r.state},${r.postalCode},${r.countryCode}`
      ),
    ].join("\n")

    await page.goto(`/organization/${org.id}/data/import`)
    await page
      .getByLabel(t("import.entity"))
      .selectOption({ label: "Customers" })
    await chooseFile(page, "customers-contacts.csv", "text/csv", csv)
    await uploadAndMap(page, 2, [
      "displayName",
      "email",
      "phone",
      "addressLine1",
      "city",
      "state",
      "postalCode",
      "countryCode",
    ])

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

    // Read back through the real API: each customer carries its primary email, phone and address.
    const res = await request.get(
      `${API_URL}/api/party/organizations/${org.id}/parties?role=CUSTOMER&limit=100`,
      { headers }
    )
    expect(res.ok(), await res.text()).toBe(true)
    const body = (await res.json()) as {
      data:
        | { id: string; displayName: string }[]
        | { items: { id: string; displayName: string }[] }
    }
    const parties = Array.isArray(body.data) ? body.data : body.data.items
    for (const r of rows) {
      const found = parties.find((p) => p.displayName === r.displayName)
      expect(found, `customer ${r.displayName} exists`).toBeTruthy()
      // The list does not carry every field, so read the record itself.
      const one = await request.get(
        `${API_URL}/api/party/organizations/${org.id}/parties/${found!.id}?role=CUSTOMER`,
        { headers }
      )
      expect(one.ok(), await one.text()).toBe(true)
      const detail = ((await one.json()) as { data: PartyDetail }).data
      expect(detail.emails.map((e) => e.email)).toContain(r.email)
      expect(detail.emails.find((e) => e.email === r.email)?.isPrimary).toBe(
        true
      )
      expect(detail.phones.map((p) => p.phone)).toContain(r.phone)
      expect(detail.phones.find((p) => p.phone === r.phone)?.isPrimary).toBe(
        true
      )
      const address = detail.addresses.find(
        (a) => a.addressLine1 === r.addressLine1
      )
      expect(address, `address of ${r.displayName} exists`).toBeTruthy()
      expect(address?.city).toBe(r.city)
      expect(address?.postalCode).toBe(r.postalCode)
      expect(address?.countryCode).toBe(r.countryCode)
      expect(address?.isPrimary).toBe(true)
    }
  })
})

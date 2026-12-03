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

type Req = Parameters<Parameters<typeof test>[2]>[0]["request"]
type Account = { accessToken: string }

async function createVendor(
  request: Req,
  account: Account,
  orgId: string,
  v: { displayName: string; legalName: string }
) {
  const res = await request.post(
    `${API_URL}/api/party/organizations/${orgId}/parties`,
    {
      data: { roles: ["VENDOR"], partyType: "ORGANIZATION", ...v },
      headers: { authorization: `Bearer ${account.accessToken}` },
    }
  )
  expect(res.ok(), await res.text()).toBe(true)
}

async function listVendors(request: Req, account: Account, orgId: string) {
  const headers = { authorization: `Bearer ${account.accessToken}` }
  const res = await request.get(
    `${API_URL}/api/party/organizations/${orgId}/parties?role=VENDOR&limit=100`,
    { headers }
  )
  expect(res.ok(), await res.text()).toBe(true)
  const body = (await res.json()) as {
    data: PartyRow[] | { items: PartyRow[] }
  }
  const list = Array.isArray(body.data) ? body.data : body.data.items
  // The list does not carry every field, so read each record.
  const out: PartyRow[] = []
  for (const p of list) {
    const one = await request.get(
      `${API_URL}/api/party/organizations/${orgId}/parties/${p.id}?role=VENDOR`,
      { headers }
    )
    expect(one.ok(), await one.text()).toBe(true)
    out.push(((await one.json()) as { data: PartyRow }).data)
  }
  return out
}

// Importing a file over records that already exist. Files are synthetic and built here.
test.describe("import update mode (real browser, real API, real database)", () => {
  for (const mode of ["UPDATE_ONLY", "UPSERT"] as const) {
    test(`${mode}: a matching vendor is updated, ${mode === "UPSERT" ? "an unknown one is added" : "an unknown one is rejected"}`, async ({
      signedInPage: page,
      account,
      request,
    }) => {
      const org = await createOrganization(request, account)
      const id = uniqueId().slice(-6)
      const a = { displayName: `E2E Upd A ${id}`, legalName: `Old A ${id}` }
      const b = { displayName: `E2E Upd B ${id}`, legalName: `Old B ${id}` }
      await createVendor(request, account, org.id, a)
      await createVendor(request, account, org.id, b)

      const ghost = `E2E Upd New ${id}`
      const csv = [
        "displayName,legalName",
        `${a.displayName},New A ${id}`,
        `${ghost},New Ghost ${id}`,
      ].join("\n")
      await page.goto(`/organization/${org.id}/data/import`)
      await page
        .getByLabel(t("import.entity"))
        .selectOption({ label: "Vendors" })
      await chooseFile(page, "vendors.csv", "text/csv", csv)

      // Safe by default: nothing existing changes unless the user chooses to.
      const select = page.locator("#import-mode")
      await expect(select).toHaveValue("CREATE_ONLY")
      await select.selectOption({ label: t(`import.modes.${mode}`) })
      await expect(select).toHaveValue(mode)

      await uploadAndMap(page, 2, ["displayName", "legalName"])
      const ready = mode === "UPSERT" ? 2 : 1
      await expect(
        page.getByText(fill(t("import.run.valid"), { count: ready }))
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
      await expect(
        page.getByText(
          fill(t("import.run.created"), { count: mode === "UPSERT" ? 1 : 0 })
        )
      ).toBeVisible()

      const vendors = await listVendors(request, account, org.id)
      expect(
        vendors.find((v) => v.displayName === a.displayName)?.legalName
      ).toBe(`New A ${id}`)
      // A record the file does not mention is untouched.
      expect(
        vendors.find((v) => v.displayName === b.displayName)?.legalName
      ).toBe(b.legalName)
      const created = vendors.find((v) => v.displayName === ghost)
      if (mode === "UPSERT") expect(created?.legalName).toBe(`New Ghost ${id}`)
      else expect(created).toBeUndefined()
    })
  }
})

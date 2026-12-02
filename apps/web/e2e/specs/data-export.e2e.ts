import { readFile } from "node:fs/promises"
import type { APIRequestContext } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import {
  createOrganization,
  registerAccount,
  uniqueId,
} from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

async function createUnit(
  request: APIRequestContext,
  token: string,
  orgId: string,
  unit: { name: string; symbol: string }
) {
  const res = await request.post(
    `${API_URL}/api/unit/organizations/${orgId}/units`,
    {
      data: { ...unit, type: "count" },
      headers: { authorization: `Bearer ${token}` },
    }
  )
  expect(res.ok(), await res.text()).toBe(true)
}

// Real export through the screen, with the downloaded file read back and checked.
test.describe("data export (real browser, real API, real database)", () => {
  test("the downloaded CSV holds this organization's units and none from another organization", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const id = uniqueId().slice(-6)
    const orgA = await createOrganization(request, account)
    const other = await registerAccount(request)
    const orgB = await createOrganization(request, other)
    const mine = { name: `E2E Mine ${id}`, symbol: `em${id}` }
    const theirs = { name: `E2E Theirs ${id}`, symbol: `et${id}` }
    await createUnit(request, account.accessToken, orgA.id, mine)
    await createUnit(request, other.accessToken, orgB.id, theirs)

    await page.goto(`/organization/${orgA.id}/data/export`)
    await page.getByLabel(t("export.entity")).selectOption({ label: "Units" })

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: t("export.download") }).click(),
    ])
    expect(download.suggestedFilename()).toMatch(/\.csv$/)
    const csv = await readFile(await download.path(), "utf8")

    // Header row carries the chosen fields, and the file has this organization's row.
    const header = csv.replace(/^\uFEFF/, "").split(/\r?\n/)[0] ?? ""
    expect(header).toBe("name,symbol,type,isActive")
    expect(csv).toContain(mine.symbol)
    expect(csv).toContain(mine.name)
    // Nothing from the other organization.
    expect(csv).not.toContain(theirs.symbol)
    expect(csv).not.toContain(theirs.name)
  })

  test("a user outside an organization cannot export its data through the API", async ({
    account,
    request,
  }) => {
    const id = uniqueId().slice(-6)
    const org = await createOrganization(request, account)
    const unit = { name: `E2E Private ${id}`, symbol: `ep${id}` }
    await createUnit(request, account.accessToken, org.id, unit)
    const outsider = await registerAccount(request)
    const url = `${API_URL}/api/dataExchange/organizations/${org.id}/data-exchange/exports/sync`
    const data = { entity: "unit", format: "csv" }

    // Control: the owner can export with this exact request, so a refusal below is about access.
    const owner = await request.post(url, {
      data,
      headers: { authorization: `Bearer ${account.accessToken}` },
    })
    expect(owner.status()).toBe(200)
    expect(await owner.text()).toContain(unit.symbol)

    const refused = await request.post(url, {
      data,
      headers: { authorization: `Bearer ${outsider.accessToken}` },
    })
    expect(refused.status()).not.toBe(200)
    expect(refused.status()).toBeLessThan(500)
    expect(await refused.text()).not.toContain(unit.symbol)
  })
})

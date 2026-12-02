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
    expect(header).toContain("Symbol")
    expect(csv).toContain(mine.symbol)
    expect(csv).toContain(mine.name)
    // Nothing from the other organization.
    expect(csv).not.toContain(theirs.symbol)
    expect(csv).not.toContain(theirs.name)
  })

  test("a user outside an organization cannot reach its data exchange API", async ({
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const outsider = await registerAccount(request)
    const res = await request.get(
      `${API_URL}/api/dataExchange/organizations/${org.id}/data-exchange/exports/00000000-0000-4000-8000-000000000000`,
      { headers: { authorization: `Bearer ${outsider.accessToken}` } }
    )
    // Refused before the job lookup. A 404 for an unknown job would mean no isolation.
    expect([401, 403]).toContain(res.status())
  })
})

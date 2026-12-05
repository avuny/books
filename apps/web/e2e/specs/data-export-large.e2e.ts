import { readFile } from "node:fs/promises"
import type { APIRequestContext } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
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

// Refs #142: the browser gap for a large export. rowsPerAdvance is 2,000, so 2,001 rows
// run as a job that the wizard advances more than once before the download starts.
test.describe("data export, large job (real browser, real API, real database)", () => {
  test("a 2,001-unit export downloads through the screen with every row", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    test.setTimeout(180_000)
    const id = uniqueId().slice(-6)
    const orgA = await createOrganization(request, account)
    const total = 2001
    const units = Array.from({ length: total }, (_, i) => ({
      name: `E2E Bulk ${id} ${i + 1}`,
      symbol: `eb${id}b${i + 1}`,
    }))
    // Seed through the API in small parallel batches (100 at once trips the database connection
    // limit in CI); one call per row keeps the export the thing under test.
    for (let i = 0; i < units.length; i += 20) {
      await Promise.all(
        units.slice(i, i + 20).map((u) => createUnit(request, account.accessToken, orgA.id, u))
      )
    }

    await page.goto(`/organization/${orgA.id}/data/export`)
    await page.getByLabel(t("export.entity")).selectOption({ label: "Units" })

    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 120_000 }),
      page.getByRole("button", { name: t("export.download") }).click(),
    ])
    expect(download.suggestedFilename()).toMatch(/\.csv$/)
    const csv = await readFile(await download.path(), "utf8")

    const lines = csv.replace(/^﻿/, "").trim().split(/\r?\n/)
    expect(lines[0]).toBe("name,symbol,type,isActive")
    expect(lines.length - 1).toBe(total) // header plus every seeded unit, none dropped at the boundary
    expect(csv).toContain(`${units[0].symbol}`)
    expect(csv).toContain(`${units[total - 1].symbol}`)
  })
})

import { readFile } from "node:fs/promises"
import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { seedUnitsForE2E } from "../support/seed-units.ts"

const t = copy("data-exchange")

// A 2,001-unit export exceeds the sync answer, so the screen runs it as a job:
// two advance steps over the 2,000-row page boundary, then the download. The
// units are seeded in bulk through the test-only server script (one INSERT per
// 1,000 rows); one POST per row times out a CI shard.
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
    const prefix = `eb${id}b`
    await seedUnitsForE2E(orgA.id, total, prefix)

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
    expect(csv).toContain(`${prefix}1`)
    expect(csv).toContain(`${prefix}${total}`)
  })
})

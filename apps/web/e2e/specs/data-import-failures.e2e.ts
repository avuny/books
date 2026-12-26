import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import {
  chooseFile,
  fill,
  listUnits,
  startUnitsImport,
  uploadAndMap,
} from "../support/data-import.ts"

const t = copy("data-exchange")

// Failure paths of the import screens. All files are synthetic and built in the test.
test.describe("data import failures (real browser, real API, real database)", () => {
  test("a file type that is not allowed is refused before anything is uploaded", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await startUnitsImport(page, org.id)
    await chooseFile(page, "units.pdf", "application/pdf", "not a table")

    await expect(
      page.getByText(t("import.parseErrors.UNSUPPORTED_TYPE"))
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: t("import.upload") })
    ).toHaveCount(0)
  })

  test("a CSV with a header and no data rows is refused", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await startUnitsImport(page, org.id)
    await chooseFile(page, "empty.csv", "text/csv", "name,symbol,type\n")

    await expect(page.getByText(t("import.parseErrors.EMPTY"))).toBeVisible()
    // #1619: a refused file keeps the wizard on the upload step instead of moving on to the format
    // step with nothing parsed. Moving on was what left this file's format in state, so the next
    // file in the same tab was parsed as the wrong kind and failed too, until the page was
    // abandoned. There is no format step to upload from, so there is no upload button either.
    await expect(
      page.getByRole("button", { name: t("import.upload") })
    ).toHaveCount(0)

    // And the next file is read from its own bytes, in the same tab, without a reload.
    await chooseFile(
      page,
      "units.csv",
      "text/csv",
      "name,symbol,type\nWidget,wg,count\n"
    )
    await expect(
      page.getByText(fill(t("import.rowsFound"), { count: 1 }))
    ).toBeVisible()
  })

  // DIAGNOSTIC ONLY (#931): the rejected-row test is repeated so a rare first-attempt failure
  // of its final GET /units lands in this run with the status and body attached. Never Ready,
  // never merged: this branch is a capture, not a fix.
  for (let run = 1; run <= 12; run++) {
  test(`a rejected row is skipped and reported, and the valid row is still imported (run ${run})`, async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const id = uniqueId().slice(-6)
    const good = { name: `E2E Good ${id}`, symbol: `eg${id}` }
    const bad = { name: `E2E Bad ${id}`, symbol: `eb${id}` }
    const csv = [
      "name,symbol,type",
      `${good.name},${good.symbol},count`,
      `${bad.name},${bad.symbol},not-a-unit-type`,
    ].join("\n")

    await startUnitsImport(page, org.id)
    await chooseFile(page, "mixed-units.csv", "text/csv", csv)
    await uploadAndMap(page, 2)

    await expect(
      page.getByText(fill(t("import.run.valid"), { count: 1 }))
    ).toBeVisible()
    await expect(
      page.getByText(fill(t("import.run.invalid"), { count: 1 }))
    ).toBeVisible()

    // The rejected rows can be downloaded, and the file names the rejected row.
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page
        .getByRole("button", { name: t("import.run.downloadRejected") })
        .click(),
    ])
    const { readFile } = await import("node:fs/promises")
    const report = await readFile(await download.path(), "utf8")
    expect(report).toContain(bad.symbol)
    expect(report).not.toContain(good.symbol)

    await page.getByRole("checkbox", { name: t("import.run.confirm") }).check()
    await page.getByRole("button", { name: t("import.run.start") }).click()
    await expect(page.getByText(t("import.run.done"))).toBeVisible()
    await expect(
      page.getByText(fill(t("import.run.created"), { count: 1 }))
    ).toBeVisible()

    const symbols = (await listUnits(request, account.accessToken, org.id)).map(
      (u) => u.symbol
    )
    expect(symbols).toContain(good.symbol)
    expect(symbols).not.toContain(bad.symbol)
  })
  }
})

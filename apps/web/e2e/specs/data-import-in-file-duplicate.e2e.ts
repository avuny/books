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

// The same record twice in one file. The first row is imported, the second is refused as a
// repeat, and nothing is created twice. The file is synthetic.
test.describe("data import duplicates in one file (real browser, real API, real database)", () => {
  test("a unit listed twice in the same file is imported once", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const id = uniqueId().slice(-6)
    const twice = { name: `E2E Twice ${id}`, symbol: `tw${id}` }
    const other = { name: `E2E Other ${id}`, symbol: `ot${id}` }
    const csv = [
      "name,symbol,type",
      `${twice.name},${twice.symbol},count`,
      `${other.name},${other.symbol},count`,
      `${twice.name},${twice.symbol},count`,
    ].join("\n")

    await startUnitsImport(page, org.id)
    await chooseFile(page, "units.csv", "text/csv", csv)
    await uploadAndMap(page, 3)

    await expect(
      page.getByText(fill(t("import.run.valid"), { count: 2 }))
    ).toBeVisible()
    await expect(
      page.getByText(fill(t("import.run.invalid"), { count: 1 }))
    ).toBeVisible()
    await page.getByRole("checkbox", { name: t("import.run.confirm") }).check()
    await page.getByRole("button", { name: t("import.run.start") }).click()
    await expect(page.getByText(t("import.run.done"))).toBeVisible({
      timeout: 30_000,
    })
    await expect(
      page.getByText(fill(t("import.run.created"), { count: 2 }))
    ).toBeVisible()

    const symbols = (await listUnits(request, account.accessToken, org.id)).map(
      (u) => u.symbol
    )
    expect(symbols.filter((s) => s === twice.symbol)).toHaveLength(1)
    expect(symbols).toContain(other.symbol)
  })
})

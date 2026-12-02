import { readFile } from "node:fs/promises"
import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

// Export options through the real screen: chosen fields, delimiter and byte order mark.
// The downloaded file is read back and checked byte for byte at the start.
test.describe("data export options (real browser, real API, real database)", () => {
  test("only the chosen fields are exported, with a semicolon delimiter and no byte order mark", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const id = uniqueId().slice(-6)
    const unit = { name: `E2E Opt ${id}`, symbol: `eo${id}` }
    const res = await request.post(
      `${API_URL}/api/unit/organizations/${org.id}/units`,
      {
        data: { ...unit, type: "count" },
        headers: { authorization: `Bearer ${account.accessToken}` },
      }
    )
    expect(res.ok(), await res.text()).toBe(true)

    await page.goto(`/organization/${org.id}/data/export`)
    await page.getByLabel(t("export.entity")).selectOption({ label: "Units" })
    await page.getByRole("checkbox", { name: "Type", exact: true }).uncheck()
    await page.getByRole("checkbox", { name: "Active", exact: true }).uncheck()
    await page.getByLabel(t("export.delimiter")).selectOption("semicolon")
    await page.getByRole("checkbox", { name: t("export.bom") }).uncheck()

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: t("export.download") }).click(),
    ])
    const bytes = await readFile(await download.path())
    // No byte order mark: the file starts with the first header letter.
    expect(bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(
      false
    )
    const lines = bytes
      .toString("utf8")
      .split(/\r?\n/)
      .filter((l) => l !== "")
    expect(lines[0]).toBe("name;symbol")
    expect(lines).toContain(`${unit.name};${unit.symbol}`)
  })

  test("the default export starts with a byte order mark so Excel reads Arabic text", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const id = uniqueId().slice(-6)
    const res = await request.post(
      `${API_URL}/api/unit/organizations/${org.id}/units`,
      {
        data: { name: `E2E Bom ${id}`, symbol: `eb${id}`, type: "count" },
        headers: { authorization: `Bearer ${account.accessToken}` },
      }
    )
    expect(res.ok(), await res.text()).toBe(true)

    await page.goto(`/organization/${org.id}/data/export`)
    await page.getByLabel(t("export.entity")).selectOption({ label: "Units" })
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: t("export.download") }).click(),
    ])
    const bytes = await readFile(await download.path())
    expect(bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(
      true
    )
  })
})

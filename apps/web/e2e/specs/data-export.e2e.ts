import { readFile } from "node:fs/promises"
import { inflateRawSync } from "node:zlib"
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

/** Reads every entry of a zip (an .xlsx file is one) into text, using the central directory. No extra library. */
function unzipText(buf: Buffer): Record<string, string> {
  const out: Record<string, string> = {}
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  const count = buf.readUInt16LE(end + 10)
  let p = buf.readUInt32LE(end + 16)
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10)
    const size = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const local = buf.readUInt32LE(p + 42)
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen)
    const data =
      local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
    const raw = buf.subarray(data, data + size)
    out[name] = (method === 8 ? inflateRawSync(raw) : raw).toString("utf8")
    p += 46 + nameLen + extraLen + commentLen
  }
  return out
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

  for (const format of ["json", "xlsx"] as const) {
    test(`the downloaded ${format.toUpperCase()} holds this organization's units and none from another organization`, async ({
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
      await page.getByLabel(t("export.format")).selectOption(format)

      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: t("export.download") }).click(),
      ])
      expect(download.suggestedFilename()).toMatch(new RegExp(`\\.${format}$`))
      const bytes = await readFile(await download.path())
      let text: string
      if (format === "json") {
        text = bytes.toString("utf8")
        // A small export is one JSON array of objects (large exports become a job and use one object per line).
        const rows = JSON.parse(text) as Record<string, unknown>[]
        expect(Array.isArray(rows)).toBe(true)
        expect(
          rows.some((r) => r.symbol === mine.symbol && r.name === mine.name)
        ).toBe(true)
      } else {
        expect(bytes.subarray(0, 2).toString("latin1")).toBe("PK")
        const files = unzipText(bytes)
        expect(Object.keys(files)).toContain("xl/workbook.xml")
        text = Object.values(files).join("\n")
        expect(text).toContain(mine.symbol)
        expect(text).toContain(mine.name)
      }
      expect(text).not.toContain(theirs.symbol)
      expect(text).not.toContain(theirs.name)
    })
  }

  test("the migration package ZIP holds this organization's units and none from another organization", async ({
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
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: t("export.package.run") }).click(),
    ])
    expect(download.suggestedFilename()).toMatch(/\.zip$/)
    const files = unzipText(await readFile(await download.path()))
    const names = Object.keys(files)
    // The package carries a manifest and one CSV per data type; this organization's unit is in one of them.
    expect(names.some((n) => /manifest/i.test(n))).toBe(true)
    const all = Object.values(files).join("\n")
    expect(all).toContain(mine.symbol)
    expect(all).toContain(mine.name)
    expect(all).not.toContain(theirs.symbol)
    expect(all).not.toContain(theirs.name)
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

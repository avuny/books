import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { inArray } from "drizzle-orm"
import {
  countries,
  countryTimezones,
  currencies,
  states,
  timezones,
} from "@avuny/db"
import { db } from "../../../db.js"
import { createGeoRepository } from "../geo.repository.js"

/**
 * The geo query path against a real database (issue #767). `geo.routes.test.ts`
 * mocks the service and `geo.service.spec.ts` runs on a fake repository, so
 * without this file nothing exercised `geo.repository.ts` at all.
 *
 * Rows are synthetic and use the ISO "user-assigned" X* range so they cannot
 * collide with the reference data the test database seeds (USD/EGP, UTC,
 * Africa/Cairo) or with a future full geo seed.
 */
const repo = createGeoRepository({ db })

const COUNTRY_CODES = ["XQ", "XR", "XS"]
const CURRENCY_CODES = ["XQA", "XRB"]
const ZONE_NAMES = ["Etc/Test-A", "Etc/Test-B"]

let alphaStateId: string
let zetaStateId: string

beforeAll(async () => {
  await db
    .insert(currencies)
    .values([
      { code: "XQA", name: "Testland Pound", symbol: "T£" },
      { code: "XRB", name: "Ruritanian Mark", symbol: "R" },
    ])
    .onConflictDoNothing()

  await db
    .insert(timezones)
    .values(ZONE_NAMES.map((name) => ({ name })))
    .onConflictDoNothing()

  await db
    .insert(countries)
    .values([
      {
        code: "XQ",
        iso3: "XQT",
        name: "Testland",
        native: "Testland Native",
        translations: { ar: "تستلاند" },
        capital: "Testville",
        tld: ".xt",
        phoneCode: "999",
        currencyCode: "XQA",
        region: "Test Region",
        subregion: "Test Subregion",
        emoji: "🏳️",
      },
      {
        code: "XR",
        iso3: "XRU",
        name: "Ruritania",
        translations: {},
        currencyCode: "XRB",
      },
      {
        // A literal percent sign: it proves the search escapes LIKE wildcards.
        code: "XS",
        name: "Percent 100% Land",
        translations: {},
      },
    ])
    .onConflictDoNothing()

  await db
    .insert(countryTimezones)
    .values(
      ZONE_NAMES.map((timezoneName) => ({
        countryCode: "XQ",
        timezoneName,
      }))
    )
    .onConflictDoNothing()

  const inserted = await db
    .insert(states)
    .values([
      {
        countryCode: "XQ",
        name: "Zeta Province",
        native: "Zeta Native",
        translations: { ar: "محافظة زيتا" },
        code: "XQ-Z",
      },
      {
        countryCode: "XQ",
        name: "Alpha Province",
        translations: {},
        code: "XQ-A",
      },
    ])
    .returning({ id: states.id, name: states.name })

  zetaStateId = inserted.find((r) => r.name === "Zeta Province")!.id
  alphaStateId = inserted.find((r) => r.name === "Alpha Province")!.id
})

afterAll(async () => {
  // Deleting the countries cascades their states and country_timezones rows.
  await db.delete(countries).where(inArray(countries.code, COUNTRY_CODES))
  await db.delete(currencies).where(inArray(currencies.code, CURRENCY_CODES))
  await db.delete(timezones).where(inArray(timezones.name, ZONE_NAMES))
})

describe("geo repository — countries", () => {
  it("lists the synthetic countries in name order", async () => {
    const rows = await repo.listCountries()
    const names = rows.map((r) => r.name)
    expect(names).toContain("Testland")
    expect(names).toContain("Ruritania")
    expect(names.indexOf("Percent 100% Land")).toBeLessThan(
      names.indexOf("Ruritania")
    )
    expect(names.indexOf("Ruritania")).toBeLessThan(names.indexOf("Testland"))
  })

  it("searches by name, by code and by native name", async () => {
    expect((await repo.listCountries({ search: "testland" })).map((r) => r.code)).toEqual(["XQ"])
    expect((await repo.listCountries({ search: "xq" })).map((r) => r.code)).toEqual(["XQ"])
    expect((await repo.listCountries({ search: "Testland Native" })).map((r) => r.code)).toEqual(["XQ"])
    expect(await repo.listCountries({ search: "no such country" })).toEqual([])
  })

  it("escapes LIKE wildcards in the search term", async () => {
    // Unescaped, "%" would match every row; escaped it matches only the
    // country whose name contains a literal percent sign.
    expect((await repo.listCountries({ search: "%" })).map((r) => r.code)).toEqual(["XS"])
    expect((await repo.listCountries({ search: "_" })).map((r) => r.code)).toEqual([])
  })

  it("projects the requested locale and falls back to the plain name", async () => {
    const arabic = await repo.listCountries({ locale: "ar" })
    expect(arabic.find((r) => r.code === "XQ")?.name).toBe("تستلاند")
    expect(arabic.find((r) => r.code === "XR")?.name).toBe("Ruritania")

    const french = await repo.listCountries({ locale: "fr" })
    expect(french.find((r) => r.code === "XQ")?.name).toBe("Testland")
  })

  it("reads one country by code, case-insensitively, with its timezones", async () => {
    const country = await repo.getCountryByCode("xq")
    expect(country).toMatchObject({
      code: "XQ",
      name: "Testland",
      iso3: "XQT",
      capital: "Testville",
      phoneCode: "999",
      currencyCode: "XQA",
    })
    expect(country?.timezones).toEqual(ZONE_NAMES)

    expect((await repo.getCountryByCode("xq", "ar"))?.name).toBe("تستلاند")
    expect(await repo.getCountryByCode("ZZ")).toBeNull()
  })
})

describe("geo repository — states", () => {
  it("lists a country's states in name order", async () => {
    const rows = await repo.listStates({ countryCode: "xq" })
    expect(rows.map((r) => r.name)).toEqual(["Alpha Province", "Zeta Province"])
    expect(rows.every((r) => r.countryCode === "XQ")).toBe(true)
  })

  it("searches states and projects the locale", async () => {
    expect((await repo.listStates({ search: "alpha" })).map((r) => r.name)).toEqual([
      "Alpha Province",
    ])
    const arabic = await repo.listStates({ countryCode: "XQ", locale: "ar" })
    expect(arabic.map((r) => r.name)).toContain("محافظة زيتا")
    // No Arabic translation: the plain name stands.
    expect(arabic.map((r) => r.name)).toContain("Alpha Province")
  })

  it("reads one state by id", async () => {
    expect((await repo.getStateById(zetaStateId))?.name).toBe("Zeta Province")
    expect((await repo.getStateById(zetaStateId, "ar"))?.name).toBe("محافظة زيتا")
    expect((await repo.getStateById(alphaStateId))?.name).toBe("Alpha Province")
    expect(
      await repo.getStateById("00000000-0000-4000-9000-000000000000")
    ).toBeNull()
  })
})

describe("geo repository — currencies and timezones", () => {
  it("lists and searches currencies", async () => {
    expect((await repo.listCurrencies({ search: "XQ" })).map((r) => r.code)).toEqual(["XQA"])
    const all = await repo.listCurrencies()
    const codes = all.map((r) => r.code)
    expect(codes).toEqual([...codes].sort())
    expect(codes).toContain("USD")
  })

  it("lists a country's timezones, and every timezone when no country is given", async () => {
    expect((await repo.listTimezones({ countryCode: "xq" })).map((r) => r.name)).toEqual(ZONE_NAMES)
    expect(
      (await repo.listTimezones({ countryCode: "XQ", search: "Test-A" })).map((r) => r.name)
    ).toEqual(["Etc/Test-A"])
    const all = (await repo.listTimezones()).map((r) => r.name)
    expect(all).toContain("UTC")
    expect(all).toContain("Etc/Test-B")
  })
})

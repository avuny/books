import { describe, expect, it, vi } from "vitest"
import { Hono } from "hono"

/**
 * Route-shape tests for the geo endpoints.
 *
 * The service is mocked on purpose. These are HTTP shape tests, and the unit
 * project runs with fakes only, no database and no service env, so a route that
 * resolves its data through the repository cannot run here (#479: this file was
 * the reason the Unit tests job had to name its files by path). The real query
 * path is covered by the integration project.
 */
const ok = <T>(data: T) => ({ success: true as const, data })

const countries = [{ code: "EG", name: "Egypt" }]
const country = {
  code: "EG",
  name: "Egypt",
  timezones: ["Africa/Cairo"],
  defaultCurrency: { code: "EGP", name: "Egyptian pound" },
}
const states = [{ countryCode: "EG", name: "Cairo" }]
const currencies = [{ code: "EGP", name: "Egyptian pound" }]
const timezones = [{ name: "Africa/Cairo" }]

vi.mock("../geo.service.js", () => ({
  geoService: {
    listCountries: async () => ok(countries),
    getCountryByCode: async (code: string) =>
      code.toUpperCase() === "EG"
        ? ok(country)
        : {
            success: false as const,
            error: "COUNTRY_NOT_FOUND",
            msg: "Country not found.",
          },
    listStates: async () => ok(states),
    listCurrencies: async () => ok(currencies),
    listTimezones: async () => ok(timezones),
  },
}))

import { geoRoutes } from "../hono-routes/index.js"

describe("Geo Hono Routes", () => {
  const app = new Hono()
  app.route("/geo", geoRoutes)

  it("GET /geo/countries returns 200 with list of countries", async () => {
    const res = await app.request("/geo/countries")
    expect(res.status).toBe(200)
    const json = (await res.json()) as any
    expect(json.success).toBe(true)
    expect(Array.isArray(json.data)).toBe(true)
    if (json.data.length > 0) {
      expect(json.data[0]).toHaveProperty("code")
      expect(json.data[0]).toHaveProperty("name")
    }
  })

  it("GET /geo/countries/EG returns 200 with Egypt details and timezones", async () => {
    const res = await app.request("/geo/countries/EG")
    expect(res.status).toBe(200)
    const json = (await res.json()) as any
    expect(json.success).toBe(true)
    expect(json.data.code).toBe("EG")
    expect(Array.isArray(json.data.timezones)).toBe(true)
    expect(json.data.timezones).toContain("Africa/Cairo")
  })

  it("GET /geo/countries/ZZ returns 404 for unknown country", async () => {
    const res = await app.request("/geo/countries/ZZ")
    expect(res.status).toBe(404)
    const json = (await res.json()) as any
    expect(json.success).toBe(false)
  })

  it("GET /geo/countries/EG/states returns 200 with states", async () => {
    const res = await app.request("/geo/countries/EG/states")
    expect(res.status).toBe(200)
    const json = (await res.json()) as any
    expect(json.success).toBe(true)
    expect(Array.isArray(json.data)).toBe(true)
    if (json.data.length > 0) {
      expect(json.data[0]).toHaveProperty("countryCode", "EG")
    }
  })

  it("GET /geo/currencies returns 200 with list of currencies", async () => {
    const res = await app.request("/geo/currencies")
    expect(res.status).toBe(200)
    const json = (await res.json()) as any
    expect(json.success).toBe(true)
    expect(Array.isArray(json.data)).toBe(true)
    const egp = json.data.find((c: { code: string }) => c.code === "EGP")
    expect(egp).toBeDefined()
  })

  it("GET /geo/timezones returns 200 with list of timezones", async () => {
    const res = await app.request("/geo/timezones?countryCode=EG")
    expect(res.status).toBe(200)
    const json = (await res.json()) as any
    expect(json.success).toBe(true)
    expect(Array.isArray(json.data)).toBe(true)
    expect(json.data).toEqual(
      expect.arrayContaining([{ name: "Africa/Cairo" }])
    )
  })
})

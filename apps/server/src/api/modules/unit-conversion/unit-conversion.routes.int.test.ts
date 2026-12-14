import { beforeAll, describe, expect, it } from "vitest"
import { and, inArray, isNull } from "drizzle-orm"
import { units } from "@avuny/db"
import type {
  UnitConversionDto,
  UnitConversionLookupResponse,
  UnitConversionOffsetListResponse,
} from "@avuny/contracts/unit-conversion"
import { UnitConversionErrorCode } from "@avuny/contracts/unit-conversion"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/** Global unit conversions (#565): seeded defaults, CRUD, same-type rule, direct lookup only. */
describe("unit conversions (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  const id: Record<string, string> = {}

  beforeAll(async () => {
    t = await createTestApp()
    const db = (await import("../../db.js")).db
    const rows = await db
      .select({ id: units.id, symbol: units.symbol })
      .from(units)
      .where(and(isNull(units.orgId), inArray(units.symbol, ["kg", "g", "mg", "lb", "m", "L", "mL"])))
    for (const r of rows) id[r.symbol] = r.id
  })

  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/unitConversion/organizations/${org.id}/unit-conversions`
    const lookup = (from: string, to: string) =>
      owner.api.get<UnitConversionLookupResponse>(
        `${base}/lookup?fromUnitId=${id[from]}&toUnitId=${id[to]}`
      )
    return { owner, org, base, lookup }
  }

  it("a new organization starts with the standard rules (kg to g is 1000)", async () => {
    const { lookup } = await arrange()
    const hit = expectOk(await lookup("kg", "g"), 200)
    expect(hit).toMatchObject({ factor: "1000", inverse: false })
  })

  it("the reverse direction is 1 / factor", async () => {
    const { lookup } = await arrange()
    expect(expectOk(await lookup("g", "kg"), 200)).toMatchObject({ factor: "0.001", inverse: true })
  })

  it("there is no chaining: units with no direct rule answer null", async () => {
    const { lookup } = await arrange()
    expect(expectOk(await lookup("lb", "kg"), 200)).toMatchObject({ factor: null })
  })

  it("an organization can edit the factor, and the lookup follows", async () => {
    const { owner, base, lookup } = await arrange()
    const list = expectOk(
      await owner.api.get<UnitConversionOffsetListResponse>(`${base}?unitId=${id.L}`),
      200
    )
    const rule = list.items.find((r) => r.fromUnit.symbol === "L" && r.toUnit.symbol === "mL")!
    const edited = expectOk(
      await owner.api.patch<UnitConversionDto>(`${base}/${rule.id}`, { json: { factor: "1001.5" } }),
      200
    )
    expect(edited.factor).toBe("1001.5")
    expect(expectOk(await lookup("L", "mL"), 200)).toMatchObject({ factor: "1001.5" })
  })

  it("a disabled rule no longer answers either direction", async () => {
    const { owner, base, lookup } = await arrange()
    const list = expectOk(
      await owner.api.get<UnitConversionOffsetListResponse>(`${base}?unitId=${id.L}`),
      200
    )
    const rule = list.items.find((r) => r.fromUnit.symbol === "L")!
    expectOk(await owner.api.patch<UnitConversionDto>(`${base}/${rule.id}`, { json: { isActive: false } }), 200)
    expect(expectOk(await lookup("L", "mL"), 200).factor).toBeNull()
    expect(expectOk(await lookup("mL", "L"), 200).factor).toBeNull()
  })

  it("creates a new same-type rule", async () => {
    const { owner, base, lookup } = await arrange()
    const created = expectOk(
      await owner.api.post<UnitConversionDto>(base, {
        json: { fromUnitId: id.lb, toUnitId: id.kg, factor: "0.45359237" },
      }),
      201
    )
    expect(created.factor).toBe("0.45359237")
    expect(expectOk(await lookup("lb", "kg"), 200)).toMatchObject({ factor: "0.45359237" })
  })

  it("refuses different unit types (kg to m)", async () => {
    const { owner, base } = await arrange()
    expectFailure(
      await owner.api.post(base, { json: { fromUnitId: id.kg, toUnitId: id.m, factor: "2" } }),
      422,
      UnitConversionErrorCode.UNIT_CONVERSION_TYPE_MISMATCH
    )
  })

  it("refuses a pair that already has a rule, in either direction", async () => {
    const { owner, base } = await arrange()
    expectFailure(
      await owner.api.post(base, { json: { fromUnitId: id.kg, toUnitId: id.g, factor: "999" } }),
      409,
      UnitConversionErrorCode.UNIT_CONVERSION_DUPLICATE
    )
    expectFailure(
      await owner.api.post(base, { json: { fromUnitId: id.g, toUnitId: id.kg, factor: "0.001" } }),
      409,
      UnitConversionErrorCode.UNIT_CONVERSION_DUPLICATE
    )
  })

  it("refuses a factor of zero", async () => {
    const { owner, base } = await arrange()
    const res = await owner.api.post(base, { json: { fromUnitId: id.lb, toUnitId: id.kg, factor: "0" } })
    expect(res.status).toBe(422)
  })

  it("deletes a rule", async () => {
    const { owner, base, lookup } = await arrange()
    const list = expectOk(
      await owner.api.get<UnitConversionOffsetListResponse>(`${base}?unitId=${id.L}`),
      200
    )
    const rule = list.items[0]!
    expectOk(await owner.api.delete(`${base}/${rule.id}`), 200)
    expect(expectOk(await lookup("L", "mL"), 200).factor).toBeNull()
    expectFailure(await owner.api.get(`${base}/${rule.id}`), 404, UnitConversionErrorCode.UNIT_CONVERSION_NOT_FOUND)
  })

  it("another organization cannot read or change this organization's rule", async () => {
    const a = await arrange()
    const b = await arrange()
    const list = expectOk(
      await a.owner.api.get<UnitConversionOffsetListResponse>(`${a.base}?unitId=${id.L}`),
      200
    )
    const rule = list.items[0]!
    expectFailure(
      await b.owner.api.get(`${b.base}/${rule.id}`),
      404,
      UnitConversionErrorCode.UNIT_CONVERSION_NOT_FOUND
    )
    expectFailure(
      await b.owner.api.patch(`${b.base}/${rule.id}`, { json: { isActive: false } }),
      404,
      UnitConversionErrorCode.UNIT_CONVERSION_NOT_FOUND
    )
  })

  it("an organization the user does not belong to is refused", async () => {
    const a = await arrange()
    const b = await arrange()
    const res = await b.owner.api.get(a.base)
    expect([401, 403]).toContain(res.status)
  })
})

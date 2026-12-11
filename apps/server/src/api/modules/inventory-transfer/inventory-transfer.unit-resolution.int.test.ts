import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import { unitConversions, units } from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * #568: a transfer line on a single-unit item may name any unit an active global conversion
 * connects to the item's base unit, and the factor it was resolved from travels with the answer so
 * the line can record where it came from.
 *
 * This drives the port the transfer service resolves units through, not the whole draft-dispatch
 * journey: that journey needs a seeded catalog with stock and is covered elsewhere. What is proven
 * here is the resolution rule the service depends on, against a real database.
 */
describe("inventory transfer unit resolution (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let kilogram: string
  let gram: string

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    const globalUnits = await db.select().from(units).where(isNull(units.orgId))
    const bySymbol = (symbol: string) => globalUnits.find((u) => u.symbol === symbol)?.id
    kilogram = bySymbol("kg") ?? globalUnits[0]!.id
    gram = bySymbol("g") ?? globalUnits[1]!.id
  })

  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Cement" },
      }),
      201
    )
    const item = expectOk(
      await owner.api.post<{ id: string; baseUnitId: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: "Bulk cement",
          categoryId: category.id,
          baseUnitId: kilogram,
          isInventoryTracked: true,
          inventoryValuationMethod: "fifo",
          allowNegativeStock: false,
        },
      }),
      201
    )
    return { owner, org, item }
  }

  const { itemAdapter } = await import("./deps.js")

  it("resolves a globally convertible unit and says where the factor came from", async () => {
    const { org, item } = await arrange()
    await db.insert(unitConversions).values({
      orgId: org.id,
      fromUnitId: kilogram,
      toUnitId: gram,
      factor: "1000",
    })
    const resolved = await itemAdapter.resolveUnitConversion(org.id, item.id, gram)
    expect(resolved).toMatchObject({
      ok: true,
      baseUnitId: kilogram,
      factor: "1000",
      factorSource: "global",
      derivedFrom: { fromUnitId: kilogram, toUnitId: gram },
    })
  })

  it("answers the base unit with its own source and no derivation", async () => {
    const { org, item } = await arrange()
    const resolved = await itemAdapter.resolveUnitConversion(org.id, item.id, kilogram)
    expect(resolved).toMatchObject({ ok: true, factor: "1", factorSource: "base", derivedFrom: null })
  })

  it("still refuses a unit no conversion connects to the item", async () => {
    const { org, item } = await arrange()
    const resolved = await itemAdapter.resolveUnitConversion(org.id, item.id, gram)
    expect(resolved).toEqual({ ok: false, reason: "unit_not_in_collection" })
  })

  it("ignores a conversion that was switched off", async () => {
    const { org, item } = await arrange()
    await db.insert(unitConversions).values({
      orgId: org.id,
      fromUnitId: kilogram,
      toUnitId: gram,
      factor: "1000",
      isActive: false,
    })
    const resolved = await itemAdapter.resolveUnitConversion(org.id, item.id, gram)
    expect(resolved).toEqual({ ok: false, reason: "unit_not_in_collection" })
  })
})

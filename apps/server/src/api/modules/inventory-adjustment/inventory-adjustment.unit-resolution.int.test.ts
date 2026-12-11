import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull, or } from "drizzle-orm"
import { unitConversions, units } from "@avuny/db"
import { db } from "../../db.js"
import { createTestApp, createUserWithOrganization, expectOk, type TestApp } from "../../test-support/index.js"

/**
 * #568: an adjustment line on a single-unit item may name any unit an active global conversion
 * connects to the item's base unit, and the factor it resolved is recorded with its provenance.
 *
 * This drives the port the adjustment service resolves units through, not the whole adjustment
 * journey: that one needs stock on hand and cost fields for gains. What is proven here is the
 * resolution rule the service depends on, against a real database.
 *
 * Setup follows `inventory-adjustment.repository.int.test.ts`: the same static `db` import, the same
 * `createUserWithOrganization` + item-route arrange, and the test clears any conversion an
 * organization already carries before inserting the rule it asserts on.
 */
describe("inventory adjustment unit resolution (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let itemConversionAdapter: typeof import("./deps.js").itemConversionAdapter
  let unitA: string
  let unitB: string

  beforeAll(async () => {
    t = await createTestApp()
    itemConversionAdapter = (await import("./deps.js")).itemConversionAdapter
    const globalUnits = await db.select().from(units).where(isNull(units.orgId))
    unitA = globalUnits[0]!.id
    unitB = globalUnits[1]!.id
  })

  /** A new organization may already carry a default rule between two system units. */
  async function clearConversions(orgId: string) {
    await db
      .delete(unitConversions)
      .where(
        and(
          eq(unitConversions.orgId, orgId),
          or(
            and(eq(unitConversions.fromUnitId, unitA), eq(unitConversions.toUnitId, unitB)),
            and(eq(unitConversions.fromUnitId, unitB), eq(unitConversions.toUnitId, unitA))
          )
        )
      )
  }

  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Cement" },
      }),
      201
    )
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: "Bulk cement",
          categoryId: category.id,
          baseUnitId: unitA,
          isInventoryTracked: true,
          inventoryValuationMethod: "fifo",
          allowNegativeStock: false,
        },
      }),
      201
    )
    return { org, item }
  }

  it("resolves a globally convertible unit with its provenance", async () => {
    const { org, item } = await arrange()
    await clearConversions(org.id)
    await db.insert(unitConversions).values({ orgId: org.id, fromUnitId: unitA, toUnitId: unitB, factor: "1000" })
    const resolved = await itemConversionAdapter.resolveUnitConversion(org.id, item.id, unitB)
    expect(resolved).toMatchObject({
      ok: true,
      baseUnitId: unitA,
      factor: "0.001",
      factorSource: "global",
      derivedFrom: { fromUnitId: unitA, toUnitId: unitB },
    })
  })

  it("answers the base unit with its own source", async () => {
    const { org, item } = await arrange()
    const resolved = await itemConversionAdapter.resolveUnitConversion(org.id, item.id, unitA)
    expect(resolved).toMatchObject({ ok: true, factor: "1", factorSource: "base", derivedFrom: null })
  })

  it("still refuses a unit no conversion connects to the item", async () => {
    const { org, item } = await arrange()
    await clearConversions(org.id)
    const resolved = await itemConversionAdapter.resolveUnitConversion(org.id, item.id, unitB)
    expect(resolved).toEqual({ ok: false, reason: "unit_not_in_collection" })
  })
})

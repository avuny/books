import { describe, expect, it } from "vitest"
import type { DB } from "@avuny/db"
import { createCostingValuationRead } from "./valuation-port.js"

const ORG = "00000000-0000-0000-0000-000000000001"
const ITEM = "00000000-0000-0000-0000-000000000002"
const LOC = "00000000-0000-0000-0000-000000000003"
const WH = "00000000-0000-0000-0000-000000000004"

/** Stub db that returns queued row sets, one per execute() call, in order. */
function stubDb(...responses: Array<Array<Record<string, unknown>>>) {
  const queue = [...responses]
  const execute = async () => {
    const next = queue.shift()
    if (!next) throw new Error("stub db: unexpected execute call")
    return { rows: next }
  }
  return { db: { execute } as unknown as DB, execute }
}

const fifoItem = [{ id: ITEM, method: "fifo", currency: "EGP" }]
const wacItem = [{ id: ITEM, method: "weighted_average", currency: "EGP" }]

describe("createCostingValuationRead", () => {
  it("returns null for an unknown item", async () => {
    const { db } = stubDb([])
    const read = createCostingValuationRead({ db })
    expect(await read(ORG, { itemId: ITEM })).toBeNull()
  })

  it("FIFO at organization scope, current: exact from layers", async () => {
    const { db } = stubDb(fifoItem, [{ qty: "12.000000", value: "2400", currency: "EGP" }])
    const read = createCostingValuationRead({ db })
    const v = await read(ORG, { itemId: ITEM })
    expect(v).toEqual({
      itemId: ITEM, method: "fifo", scope: "organization",
      locationId: null, warehouseId: null, asOf: null,
      quantity: "12.000000", valueMinor: "2400", currency: "EGP",
      allocated: false, backdated: false, estimated: false,
    })
  })

  it("FIFO at location scope, as-of: exact replay, not allocated or estimated", async () => {
    const { db } = stubDb(fifoItem, [{ qty: "3.000000", value: "600", currency: "EGP" }])
    const read = createCostingValuationRead({ db })
    const v = await read(ORG, { itemId: ITEM, locationId: LOC, asOf: "2025-01-31" })
    expect(v).toMatchObject({
      scope: "location", locationId: LOC, asOf: "2025-01-31",
      quantity: "3.000000", valueMinor: "600",
      allocated: false, backdated: false, estimated: false,
    })
  })

  it("WAC at organization scope, current: exact from the pool", async () => {
    const { db } = stubDb(wacItem, [{ qty: "10.000000", value: "2000", currency: "EGP" }])
    const read = createCostingValuationRead({ db })
    const v = await read(ORG, { itemId: ITEM })
    expect(v).toMatchObject({
      scope: "organization", quantity: "10.000000", valueMinor: "2000",
      allocated: false, backdated: false, estimated: false,
    })
  })

  it("WAC at organization scope, as-of: last entry by seq, backdated flag from any backdated entry", async () => {
    const { db } = stubDb(
      wacItem,
      [{ qty: "10.000000", value: "2000", currency: "EGP" }],
      [{ qty: "7.000000", value: "1400", is_backdated: true, any_backdated: true }]
    )
    const read = createCostingValuationRead({ db })
    const v = await read(ORG, { itemId: ITEM, asOf: "2025-01-31" })
    expect(v).toMatchObject({
      scope: "organization", asOf: "2025-01-31",
      quantity: "7.000000", valueMinor: "1400",
      allocated: false, backdated: true, estimated: false,
    })
  })

  it("WAC at location scope, current: projected qty with proportional value, allocated", async () => {
    const { db } = stubDb(
      wacItem,
      [{ qty: "10.000000", value: "2000", currency: "EGP" }],
      [{ qty: "4.000000" }],
      [{ value: "800" }]
    )
    const read = createCostingValuationRead({ db })
    const v = await read(ORG, { itemId: ITEM, locationId: LOC })
    expect(v).toMatchObject({
      scope: "location", quantity: "4.000000", valueMinor: "800",
      allocated: true, backdated: false, estimated: false,
    })
  })

  it("WAC at warehouse scope, current, no pool: quantity only, estimated", async () => {
    const { db } = stubDb(wacItem, [], [{ qty: "4.000000" }])
    const read = createCostingValuationRead({ db })
    const v = await read(ORG, { itemId: ITEM, warehouseId: WH })
    expect(v).toMatchObject({
      scope: "warehouse", warehouseId: WH,
      quantity: "4.000000", valueMinor: null,
      allocated: true, estimated: true,
    })
  })

  it("WAC at location scope, as-of: unprovable, null quantity and value, estimated", async () => {
    const { db } = stubDb(wacItem, [{ qty: "10.000000", value: "2000", currency: "EGP" }])
    const read = createCostingValuationRead({ db })
    const v = await read(ORG, { itemId: ITEM, locationId: LOC, asOf: "2025-01-31" })
    expect(v).toMatchObject({
      scope: "location", asOf: "2025-01-31",
      quantity: null, valueMinor: null,
      allocated: true, backdated: false, estimated: true,
    })
  })
})

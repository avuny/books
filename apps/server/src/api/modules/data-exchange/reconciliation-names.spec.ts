import { describe, expect, it } from "vitest"
import type { ReconciliationRun } from "@avuny/contracts"
import { enrichRun, withNames } from "./reconciliation-names.js"

const run = {
  id: "r",
  lines: [
    { id: "1", itemId: "i1", warehouseId: "w1" },
    { id: "2", itemId: "i2", warehouseId: null },
  ],
} as unknown as ReconciliationRun

describe("reconciliation names", () => {
  it("adds names and null for unknown ids, keeps the ids", () => {
    const out = withNames(run, { items: new Map([["i1", "Rice"]]), warehouses: new Map([["w1", "Main"]]) })
    expect(out.lines[0]).toMatchObject({ itemId: "i1", itemName: "Rice", warehouseId: "w1", warehouseName: "Main" })
    expect(out.lines[1]).toMatchObject({ itemId: "i2", itemName: null, warehouseName: null })
  })
  it("passes null and a missing reader through", async () => {
    expect(await enrichRun(undefined, "o", run)).toBe(run)
    expect(await enrichRun(async () => ({ items: new Map(), warehouses: new Map() }), "o", null)).toBeNull()
  })
  it("returns the run unchanged when the lookup fails", async () => {
    const out = await enrichRun(async () => { throw new Error("db") }, "o", run)
    expect(out).toBe(run)
  })
  it("asks once with distinct ids", async () => {
    let seen: string[] = []
    await enrichRun(async (_o, ids) => { seen = [...ids]; return { items: new Map(), warehouses: new Map() } }, "o", run)
    expect(seen).toEqual(["i1", "i2"])
  })
})

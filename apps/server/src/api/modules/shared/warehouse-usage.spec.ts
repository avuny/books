import { describe, expect, it } from "vitest"
import { WarehouseUsageUnavailableError, createWarehouseUsageRegistry } from "./warehouse-usage.js"
import type { WarehouseUsageProvider } from "./warehouse-usage.js"

const ORG = "org-1"
const WH_ID = "wh-1"
const LOC_IDS = ["loc-1"]

// The provider-throws branch is what makes the unknown-usage distinction real:
// a failing provider must surface as WarehouseUsageUnavailableError naming the
// provider, never as "in use" (#944).
function throwingProvider(name: string): WarehouseUsageProvider {
  return {
    name,
    locationUsage: async () => {
      throw new Error("database is down")
    },
    warehouseUsage: async () => {
      throw new Error("database is down")
    },
  }
}

describe("createWarehouseUsageRegistry provider failure", () => {
  it("warehouseUsage throws WarehouseUsageUnavailableError naming the provider", async () => {
    const registry = createWarehouseUsageRegistry()
    registry.register(throwingProvider("stock-movement"))
    await expect(registry.warehouseUsage(ORG, WH_ID)).rejects.toThrowError(WarehouseUsageUnavailableError)
    await expect(registry.warehouseUsage(ORG, WH_ID)).rejects.toThrowError("stock-movement")
  })

  it("locationUsage throws WarehouseUsageUnavailableError naming the provider", async () => {
    const registry = createWarehouseUsageRegistry()
    registry.register(throwingProvider("stock-movement"))
    await expect(registry.locationUsage(ORG, LOC_IDS)).rejects.toThrowError(WarehouseUsageUnavailableError)
    await expect(registry.locationUsage(ORG, LOC_IDS)).rejects.toThrowError("stock-movement")
  })
})

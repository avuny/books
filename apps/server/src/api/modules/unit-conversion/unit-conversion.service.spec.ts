import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Tx, Unit, UnitConversion } from "@avuny/db"
import { createUnitConversionService } from "./unit-conversion.service.js"
import type { UnitConversionRepository } from "./unit-conversion.repository.js"

const NOW = new Date("2026-12-03T09:00:00Z")
const unit = (id: string, symbol: string, type: Unit["type"] = "weight"): Unit => ({
  id,
  orgId: null,
  name: symbol,
  nameAr: null,
  nameTranslations: {},
  symbol,
  type,
  isActive: true,
  createdAt: NOW,
  updatedAt: NOW,
})
const row = (o: Partial<UnitConversion> = {}): UnitConversion => ({
  id: "r-1",
  orgId: "org-1",
  fromUnitId: "kg",
  toUnitId: "g",
  factor: "1000.000000000000",
  isActive: true,
  createdAt: NOW,
  updatedAt: NOW,
  ...o,
})
const record = (o: Partial<UnitConversion> = {}) => ({
  conversion: row(o),
  fromUnit: unit("kg", "kg"),
  toUnit: unit("g", "g"),
})

function setup() {
  const repository = {
    transaction: vi.fn(async (fn: (tx: Tx) => unknown) => fn({} as Tx)),
    findUnitsByIds: vi.fn(async () => [unit("kg", "kg"), unit("g", "g"), unit("m", "m", "length")]),
    list: vi.fn(async () => ({ rows: [record()], total: 1 })),
    find: vi.fn(async () => record()),
    findPair: vi.fn(async () => [] as UnitConversion[]),
    insert: vi.fn(async () => ({ ok: true as const, row: row() })),
    update: vi.fn(async () => row()),
    delete: vi.fn(async () => true),
  }
  const activityLog = { log: vi.fn(async () => {}) }
  const permissions = { check: vi.fn(async () => true) }
  const service = createUnitConversionService({
    repository: repository as unknown as UnitConversionRepository,
    activityLog,
    permissions,
  })
  return { repository, activityLog, permissions, service }
}

describe("unitConversionService", () => {
  let t: ReturnType<typeof setup>
  beforeEach(() => {
    t = setup()
  })

  describe("create", () => {
    it("creates a same-type rule, normalizes the factor and logs it", async () => {
      const r = await t.service.create("user-1", "org-1", {
        fromUnitId: "kg",
        toUnitId: "g",
        factor: "1000.50",
        isActive: true,
      })
      expect(r.success).toBe(true)
      expect(t.repository.insert).toHaveBeenCalledWith(
        { orgId: "org-1", fromUnitId: "kg", toUnitId: "g", factor: "1000.5", isActive: true },
        expect.anything()
      )
      expect(t.activityLog.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: "unit_conversion.created", resourceId: "r-1" })
      )
    })
    it("refuses different unit types and writes nothing", async () => {
      const r = await t.service.create("user-1", "org-1", {
        fromUnitId: "kg",
        toUnitId: "m",
        factor: "2",
        isActive: true,
      })
      expect(r).toMatchObject({ success: false, error: "UNIT_CONVERSION_TYPE_MISMATCH" })
      expect(t.repository.insert).not.toHaveBeenCalled()
    })
    it("refuses a factor of zero", async () => {
      const r = await t.service.create("user-1", "org-1", {
        fromUnitId: "kg",
        toUnitId: "g",
        factor: "0",
        isActive: true,
      })
      expect(r).toMatchObject({ success: false, error: "UNIT_CONVERSION_INVALID_FACTOR" })
    })
    it("refuses a rule when the reverse pair already exists (one row covers both ways)", async () => {
      t.repository.findPair.mockResolvedValue([row({ fromUnitId: "g", toUnitId: "kg", factor: "0.001" })])
      const r = await t.service.create("user-1", "org-1", {
        fromUnitId: "kg",
        toUnitId: "g",
        factor: "1000",
        isActive: true,
      })
      expect(r).toMatchObject({ success: false, error: "UNIT_CONVERSION_DUPLICATE" })
      expect(t.repository.insert).not.toHaveBeenCalled()
    })
    it("maps a unique violation from the database to a duplicate", async () => {
      t.repository.insert.mockResolvedValue({ ok: false, reason: "duplicate" } as never)
      const r = await t.service.create("user-1", "org-1", {
        fromUnitId: "kg",
        toUnitId: "g",
        factor: "1000",
        isActive: true,
      })
      expect(r).toMatchObject({ success: false, error: "UNIT_CONVERSION_DUPLICATE" })
    })
    it("is forbidden without create:unit-conversion", async () => {
      t.permissions.check.mockResolvedValue(false)
      const r = await t.service.create("user-1", "org-1", {
        fromUnitId: "kg",
        toUnitId: "g",
        factor: "1000",
        isActive: true,
      })
      expect(r).toMatchObject({ success: false, error: "UNIT_CONVERSION_FORBIDDEN" })
      expect(t.permissions.check).toHaveBeenCalledWith(
        { userId: "user-1" },
        "create:unit-conversion",
        { orgId: "org-1" }
      )
    })
  })

  describe("update", () => {
    it("changes only the factor and the active flag, and logs the previous factor", async () => {
      const r = await t.service.update("user-1", "org-1", "r-1", { factor: "1001", isActive: false })
      expect(r.success).toBe(true)
      expect(t.repository.update).toHaveBeenCalledWith(
        "org-1",
        "r-1",
        { factor: "1001", isActive: false },
        expect.anything()
      )
      expect(t.activityLog.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "unit_conversion.updated",
          metadata: expect.objectContaining({ previousFactor: "1000" }),
        })
      )
    })
    it("is not found for another organization's rule", async () => {
      t.repository.find.mockResolvedValue(null as never)
      const r = await t.service.update("user-1", "org-2", "r-1", { isActive: false })
      expect(r).toMatchObject({ success: false, error: "UNIT_CONVERSION_NOT_FOUND" })
      expect(t.repository.update).not.toHaveBeenCalled()
    })
    it("refuses an invalid factor", async () => {
      const r = await t.service.update("user-1", "org-1", "r-1", { factor: "-5" })
      expect(r).toMatchObject({ success: false, error: "UNIT_CONVERSION_INVALID_FACTOR" })
    })
  })

  describe("delete", () => {
    it("deletes and logs", async () => {
      const r = await t.service.delete("user-1", "org-1", "r-1")
      expect(r.success).toBe(true)
      expect(t.activityLog.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: "unit_conversion.deleted", resourceId: "r-1" })
      )
    })
    it("is not found when the rule is missing", async () => {
      t.repository.find.mockResolvedValue(null as never)
      const r = await t.service.delete("user-1", "org-1", "r-1")
      expect(r).toMatchObject({ success: false, error: "UNIT_CONVERSION_NOT_FOUND" })
      expect(t.repository.delete).not.toHaveBeenCalled()
    })
  })

  describe("lookup (direct rules only)", () => {
    it("returns the stored factor for the stored direction", async () => {
      t.repository.findPair.mockResolvedValue([row()])
      const r = await t.service.lookup("org-1", { fromUnitId: "kg", toUnitId: "g" }, "user-1")
      expect(r).toMatchObject({ success: true, data: { factor: "1000", inverse: false } })
    })
    it("returns 1 / factor for the reverse direction", async () => {
      t.repository.findPair.mockResolvedValue([row()])
      const r = await t.service.lookup("org-1", { fromUnitId: "g", toUnitId: "kg" }, "user-1")
      expect(r).toMatchObject({ success: true, data: { factor: "0.001", inverse: true } })
    })
    it("returns a null factor when there is no direct rule", async () => {
      const r = await t.service.lookup("org-1", { fromUnitId: "kg", toUnitId: "mg" }, "user-1")
      expect(r).toMatchObject({ success: true, data: { factor: null, inverse: false } })
    })
    it("is forbidden without read:unit-conversion", async () => {
      t.permissions.check.mockResolvedValue(false)
      const r = await t.service.lookup("org-1", { fromUnitId: "kg", toUnitId: "g" }, "user-1")
      expect(r).toMatchObject({ success: false, error: "UNIT_CONVERSION_FORBIDDEN" })
    })
  })
})

import { beforeEach, describe, expect, it } from "vitest"
import type { BillOfMaterialsErrorCode, CreateBomInput } from "@avuny/contracts"
import type { BillOfMaterials, BomCostLine, BomLine } from "@avuny/db"
import { createBillOfMaterialsService } from "./bill-of-materials.service.js"
import type {
  BillOfMaterialsRepository,
  BillOfMaterialsServiceDeps,
  BomItemPort,
} from "./bill-of-materials.types.js"

const ORG = "org-1"
const ACTOR = "user-1"

interface FakeItem {
  isActive: boolean
  isInventoryTracked: boolean
  canAssembled: boolean
  baseUnitId: string
  unitCollectionId: string
  costPrice: string | null
  name: string
}

/** In-memory repository + ports; only what the service paths under test touch. */
function makeWorld() {
  let seq = 0
  const boms = new Map<string, BillOfMaterials>()
  const lines = new Map<string, BomLine[]>()
  const costLines = new Map<string, BomCostLine[]>()
  const items = new Map<string, FakeItem>()
  const factors = new Map<string, string>() // `${itemId}:${unitId}` -> factor
  const costTypes = new Map<string, { id: string; name: string }>()
  const availability = new Map<string, string>() // itemId -> available base qty
  const poolCosts = new Map<string, string>() // itemId -> lastUnitCost minor
  const audits: string[] = []

  const addItem = (id: string, over: Partial<FakeItem> = {}) => {
    items.set(id, {
      isActive: true,
      isInventoryTracked: true,
      canAssembled: false,
      baseUnitId: `base-${id}`,
      unitCollectionId: `uc-${id}`,
      costPrice: null,
      name: id,
      ...over,
    })
    factors.set(`${id}:base-${id}`, "1")
  }

  const row = (over: Partial<BillOfMaterials> & Pick<BillOfMaterials, "code" | "outputItemId">): BillOfMaterials => ({
    id: `bom-${++seq}`,
    orgId: ORG,
    name: over.code,
    outputUnitId: "base-out",
    outputQty: "1",
    outputConversionFactorSnapshot: "1",
    outputBaseQty: "1",
    isDefault: false,
    isActive: true,
    notes: null,
    createdBy: ACTOR,
    updatedBy: ACTOR,
    createdAt: new Date("2026-11-30T00:00:00Z"),
    updatedAt: new Date("2026-11-30T00:00:00Z"),
    ...over,
  })

  const repository: BillOfMaterialsRepository = {
    transaction: (fn) => fn(undefined as any),
    list: async () => ({ rows: [...boms.values()], total: boms.size }),
    findById: async (_o, id) => boms.get(id) ?? null,
    findByIdWithLines: async (_o, id) => {
      const bom = boms.get(id)
      return bom ? { bom, lines: lines.get(id) ?? [], costLines: costLines.get(id) ?? [] } : null
    },
    findByCode: async (_o, code, exceptId) =>
      [...boms.values()].find((b) => b.code.toLowerCase() === code.toLowerCase() && b.id !== exceptId) ?? null,
    itemNames: async (_o, ids) => new Map(ids.map((id) => [id, items.get(id)?.name ?? id])),
    unitSymbols: async (_o, ids) => new Map(ids.map((id) => [id, id])),
    costTypeNames: async (_o, ids) => new Map(ids.map((id) => [id, costTypes.get(id)?.name ?? id])),
    lineCounts: async (_o, ids) => new Map(ids.map((id) => [id, (lines.get(id) ?? []).length])),
    activeComponentsMap: async () => {
      const map = new Map<string, string[]>()
      for (const b of boms.values()) {
        if (!b.isActive) continue
        map.set(b.outputItemId, (lines.get(b.id) ?? []).map((l) => l.itemId))
      }
      return map
    },
    listForOutputItem: async (_o, itemId) => [...boms.values()].filter((b) => b.outputItemId === itemId),
    listUsingItem: async (_o, itemId) =>
      [...boms.values()].filter((b) => (lines.get(b.id) ?? []).some((l) => l.itemId === itemId)),
    hasActiveBomWithOutput: async (_o, itemId) =>
      [...boms.values()].some((b) => b.outputItemId === itemId && b.isActive),
    findActiveDefault: async (_o, outputItemId) =>
      [...boms.values()].find((b) => b.outputItemId === outputItemId && b.isDefault && b.isActive) ?? null,
    countActiveForOutputItem: async (_o, outputItemId, exceptId) =>
      [...boms.values()].filter((b) => b.outputItemId === outputItemId && b.isActive && b.id !== exceptId).length,
    insert: async (_o, header, ls, cs) => {
      if ([...boms.values()].some((b) => b.code.toLowerCase() === header.code!.toLowerCase()))
        return { ok: false as const, reason: "code_taken" as const }
      const bom = row(header as any)
      boms.set(bom.id, bom)
      lines.set(
        bom.id,
        ls.map((l, i) => ({ id: `line-${bom.id}-${i}`, orgId: ORG, bomId: bom.id, createdAt: new Date(), updatedAt: new Date(), ...l }) as BomLine)
      )
      costLines.set(
        bom.id,
        cs.map((l, i) => ({ id: `cost-${bom.id}-${i}`, orgId: ORG, bomId: bom.id, createdAt: new Date(), updatedAt: new Date(), ...l }) as BomCostLine)
      )
      return { ok: true as const, row: bom }
    },
    updateHeader: async (_o, id, patch) => {
      const bom = boms.get(id)
      if (!bom) return { ok: false as const, reason: "not_found" as const }
      if (patch.code && [...boms.values()].some((b) => b.id !== id && b.code.toLowerCase() === patch.code!.toLowerCase()))
        return { ok: false as const, reason: "code_taken" as const }
      const next = { ...bom, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) }
      boms.set(id, next)
      return { ok: true as const, row: next }
    },
    replaceLines: async (_o, bomId, ls, cs) => {
      if (ls !== undefined)
        lines.set(bomId, ls.map((l, i) => ({ id: `line-${bomId}-${i}`, orgId: ORG, bomId, createdAt: new Date(), updatedAt: new Date(), ...l }) as BomLine))
      if (cs !== undefined)
        costLines.set(bomId, cs.map((l, i) => ({ id: `cost-${bomId}-${i}`, orgId: ORG, bomId, createdAt: new Date(), updatedAt: new Date(), ...l }) as BomCostLine))
    },
    clearDefault: async (_o, outputItemId, exceptId) => {
      for (const b of boms.values())
        if (b.outputItemId === outputItemId && b.isDefault && b.id !== exceptId) boms.set(b.id, { ...b, isDefault: false })
    },
    deleteById: async (_o, id) => {
      boms.delete(id)
      lines.delete(id)
      costLines.delete(id)
    },
  }

  const itemPort: BomItemPort = {
    findItem: async (_o, id) => items.get(id) ?? null,
    resolveUnitFactor: async (_o, item, unitId) => {
      if (unitId === item.baseUnitId) return "1"
      const itemId = [...items.entries()].find(([, v]) => v.unitCollectionId === item.unitCollectionId)?.[0]
      return (itemId && factors.get(`${itemId}:${unitId}`)) ?? null
    },
  }

  const deps: BillOfMaterialsServiceDeps = {
    repository,
    items: itemPort,
    costTypes: { findActive: async (_o, id) => costTypes.get(id) ?? null },
    availability: { availableBaseQty: async (_o, itemId) => availability.get(itemId) ?? "0" },
    costs: { lastUnitCostMinor: async (_o, itemId) => poolCosts.get(itemId) ?? null },
    orderUsage: { isReferenced: async () => false },
    orgs: { findCurrency: async () => "EGP" },
    permissions: { check: async () => true },
    activityLog: { record: async (e) => void audits.push(e.action as string) },
  }

  return { boms, lines, costLines, items, factors, costTypes, availability, poolCosts, audits, deps, addItem }
}

const baseInput = (over: Partial<CreateBomInput> = {}): CreateBomInput => ({
  code: "BOM-1",
  name: "Gift set",
  outputItemId: "OUT",
  outputUnitId: "base-OUT",
  outputQty: "1",
  lines: [{ itemId: "A", unitId: "base-A", quantity: "3", scrapPercent: "0" }],
  ...over,
})

describe("bill-of-materials service", () => {
  let w: ReturnType<typeof makeWorld>
  let svc: ReturnType<typeof createBillOfMaterialsService>

  beforeEach(() => {
    w = makeWorld()
    w.addItem("OUT", { canAssembled: true })
    w.addItem("A")
    w.addItem("B")
    w.addItem("C")
    svc = createBillOfMaterialsService(w.deps)
  })

  const err = async (p: Promise<unknown>) => {
    const r = (await p) as any
    expect(r.success).toBe(false)
    return r.error as BillOfMaterialsErrorCode
  }

  it("creates a BOM and makes the first one the default (R9)", async () => {
    const r = (await svc.create(ACTOR, ORG, baseInput())) as any
    expect(r.success).toBe(true)
    expect(r.data.isDefault).toBe(true)
    expect(r.data.lines).toHaveLength(1)
    expect(w.audits).toContain("bill_of_materials.created")
    expect(w.audits).toContain("bill_of_materials.default_set")
  })

  it("rejects a duplicate code case-insensitively (R1)", async () => {
    await svc.create(ACTOR, ORG, baseInput())
    expect(await err(svc.create(ACTOR, ORG, baseInput({ code: "bom-1" })))).toBe("BOM_CODE_TAKEN")
  })

  it("rejects an output item that is inactive, not tracked or not assembled (R2)", async () => {
    w.items.get("OUT")!.canAssembled = false
    expect(await err(svc.create(ACTOR, ORG, baseInput()))).toBe("BOM_OUTPUT_ITEM_INVALID")
    w.items.get("OUT")!.canAssembled = true
    w.items.get("OUT")!.isInventoryTracked = false
    expect(await err(svc.create(ACTOR, ORG, baseInput()))).toBe("BOM_OUTPUT_ITEM_INVALID")
    w.items.get("OUT")!.isInventoryTracked = true
    w.items.get("OUT")!.isActive = false
    expect(await err(svc.create(ACTOR, ORG, baseInput()))).toBe("BOM_OUTPUT_ITEM_INVALID")
  })

  it("rejects service (not stock tracked) and inactive components (R5, Q7)", async () => {
    w.items.get("A")!.isInventoryTracked = false
    expect(await err(svc.create(ACTOR, ORG, baseInput()))).toBe("BOM_COMPONENT_INVALID")
    w.items.get("A")!.isInventoryTracked = true
    w.items.get("A")!.isActive = false
    expect(await err(svc.create(ACTOR, ORG, baseInput()))).toBe("BOM_COMPONENT_INVALID")
  })

  it("rejects duplicate and self components (R5, R6)", async () => {
    expect(
      await err(svc.create(ACTOR, ORG, baseInput({ lines: [
        { itemId: "A", unitId: "base-A", quantity: "1", scrapPercent: "0" },
        { itemId: "A", unitId: "base-A", quantity: "2", scrapPercent: "0" },
      ] })))
    ).toBe("BOM_COMPONENT_DUPLICATE")
    expect(await err(svc.create(ACTOR, ORG, baseInput({ lines: [{ itemId: "OUT", unitId: "base-OUT", quantity: "1", scrapPercent: "0" }] })))).toBe("BOM_SELF_COMPONENT")
  })

  it("rejects a unit that does not belong to the item (R3, R7)", async () => {
    expect(await err(svc.create(ACTOR, ORG, baseInput({ lines: [{ itemId: "A", unitId: "other-unit", quantity: "1", scrapPercent: "0" }] })))).toBe("BOM_COMPONENT_INVALID")
  })

  it("validates cost lines: active type and amount = qty x rate (R10)", async () => {
    w.costTypes.set("CT", { id: "CT", name: "Labor" })
    expect(
      await err(svc.create(ACTOR, ORG, baseInput({ costLines: [{ costTypeId: "NOPE", amountMinor: "100", scalesWithQty: true }] })))
    ).toBe("BOM_COST_TYPE_INVALID")
    expect(
      await err(svc.create(ACTOR, ORG, baseInput({ costLines: [{ costTypeId: "CT", quantity: "2", rateMinor: "100", amountMinor: "201", scalesWithQty: true }] })))
    ).toBe("BOM_COST_TYPE_INVALID")
    const good = (await svc.create(ACTOR, ORG, baseInput({ costLines: [{ costTypeId: "CT", quantity: "2", rateMinor: "100", amountMinor: "200", scalesWithQty: true }] }))) as any
    expect(good.success).toBe(true)
  })

  it("rejects cycles at any depth, including through a non-default active BOM (R8)", async () => {
    w.items.get("A")!.canAssembled = true
    w.items.get("C")!.canAssembled = true
    await svc.create(ACTOR, ORG, baseInput({ code: "BOM-A", outputItemId: "A", outputUnitId: "base-A", lines: [{ itemId: "C", unitId: "base-C", quantity: "1", scrapPercent: "0" }] }))
    await svc.create(ACTOR, ORG, baseInput({ code: "BOM-C", outputItemId: "C", outputUnitId: "base-C", lines: [{ itemId: "B", unitId: "base-B", quantity: "1", scrapPercent: "0" }] }))
    const okBom = (await svc.create(ACTOR, ORG, baseInput({ lines: [
      { itemId: "A", unitId: "base-A", quantity: "1", scrapPercent: "0" },
      { itemId: "B", unitId: "base-B", quantity: "1", scrapPercent: "0" },
    ] }))) as any
    expect(okBom.success).toBe(true)
    w.items.get("B")!.canAssembled = true
    const cycle = await err(svc.create(ACTOR, ORG, baseInput({ code: "BOM-B", outputItemId: "B", outputUnitId: "base-B", lines: [{ itemId: "OUT", unitId: "base-OUT", quantity: "1", scrapPercent: "0" }] })))
    expect(cycle).toBe("BOM_CYCLE")
  })

  it("switches the default atomically (AC3)", async () => {
    const first = (await svc.create(ACTOR, ORG, baseInput())) as any
    const second = (await svc.create(ACTOR, ORG, baseInput({ code: "BOM-2" }))) as any
    expect(second.data.isDefault).toBe(false)
    const switched = (await svc.setDefault(ACTOR, ORG, second.data.id)) as any
    expect(switched.success).toBe(true)
    expect(w.boms.get(second.data.id)!.isDefault).toBe(true)
    expect(w.boms.get(first.data.id)!.isDefault).toBe(false)
  })

  it("deactivate clears the default; activate restores it when none exists", async () => {
    const r = (await svc.create(ACTOR, ORG, baseInput())) as any
    const id = r.data.id
    const d = (await svc.deactivate(ACTOR, ORG, id)) as any
    expect(d.data.isActive).toBe(false)
    expect(d.data.isDefault).toBe(false)
    const a = (await svc.activate(ACTOR, ORG, id)) as any
    expect(a.data.isActive).toBe(true)
    expect(a.data.isDefault).toBe(true)
    expect(w.audits).toContain("bill_of_materials.deactivated")
    expect(w.audits).toContain("bill_of_materials.activated")
  })

  it("update replaces lines as a set and re-runs validation", async () => {
    const r = (await svc.create(ACTOR, ORG, baseInput())) as any
    const updated = (await svc.update(ACTOR, ORG, r.data.id, { lines: [
      { itemId: "B", unitId: "base-B", quantity: "5", scrapPercent: "10" },
    ] })) as any
    expect(updated.success).toBe(true)
    expect(updated.data.lines).toHaveLength(1)
    expect(updated.data.lines[0].itemId).toBe("B")
    expect(updated.data.lines[0].scrapPercent).toBe("10")
  })

  it("deletes an unreferenced BOM", async () => {
    const r = (await svc.create(ACTOR, ORG, baseInput())) as any
    const d = (await svc.delete(ACTOR, ORG, r.data.id)) as any
    expect(d.success).toBe(true)
    expect(w.boms.size).toBe(0)
    expect(w.audits).toContain("bill_of_materials.deleted")
  })

  it("requires permission", async () => {
    w.deps.permissions.check = async () => false
    const r = (await svc.create(ACTOR, ORG, baseInput())) as any
    expect(r.success).toBe(false)
    expect(r.error).toBe("ROLE_PERMISSION_DENIED")
  })

  it("estimates with scrap, scaling and the last actual cost preferred over the price (AC5)", async () => {
    w.poolCosts.set("A", "110")
    w.items.get("B")!.costPrice = "10" // 1000 minor per base unit
    w.costTypes.set("CT", { id: "CT", name: "Labor" })
    const r = (await svc.create(ACTOR, ORG, baseInput({
      outputQty: "1",
      lines: [
        { itemId: "A", unitId: "base-A", quantity: "3", scrapPercent: "0" },
        { itemId: "B", unitId: "base-B", quantity: "1", scrapPercent: "10" },
      ],
      costLines: [{ costTypeId: "CT", amountMinor: "1500", scalesWithQty: true }],
    }))) as any
    const est = (await svc.estimate(ACTOR, ORG, r.data.id, {})) as any
    expect(est.success).toBe(true)
    expect(est.data.lines[0]).toMatchObject({ itemId: "A", costSource: "last_layer", lineTotalMinor: "330" })
    expect(est.data.lines[1]).toMatchObject({ itemId: "B", costSource: "item_cost_price", consumedQty: "1.1", lineTotalMinor: "1100" })
    expect(est.data.componentsTotalMinor).toBe("1430")
    expect(est.data.costsTotalMinor).toBe("1500")
    expect(est.data.totalMinor).toBe("2930")
    expect(est.data.isEstimate).toBe(true)
    const scaled = (await svc.estimate(ACTOR, ORG, r.data.id, { qty: "10" })) as any
    expect(scaled.data.componentsTotalMinor).toBe("14300")
    expect(scaled.data.totalMinor).toBe("29300")
    expect(scaled.data.perOutputUnitMinor).toBe("2930")
  })

  it("computes availability and names the limiting item (AC6)", async () => {
    w.availability.set("A", "9") // 3 per unit -> 3 buildable
    w.availability.set("B", "4") // 2 per unit -> 2 buildable (limiting)
    const r = (await svc.create(ACTOR, ORG, baseInput({
      lines: [
        { itemId: "A", unitId: "base-A", quantity: "3", scrapPercent: "0" },
        { itemId: "B", unitId: "base-B", quantity: "2", scrapPercent: "0" },
      ],
    }))) as any
    const av = (await svc.availability(ACTOR, ORG, r.data.id, { warehouseId: "wh-1" })) as any
    expect(av.success).toBe(true)
    expect(av.data.maxBuildableQty).toBe("2")
    expect(av.data.limitingItemId).toBe("B")
    w.availability.set("B", "0")
    const zero = (await svc.availability(ACTOR, ORG, r.data.id, { warehouseId: "wh-1" })) as any
    expect(zero.data.maxBuildableQty).toBe("0")
    expect(zero.data.limitingItemId).toBe("B")
  })

  it("lists BOMs for an output item and where an item is used", async () => {
    await svc.create(ACTOR, ORG, baseInput())
    const forItem = (await svc.listForItem(ACTOR, ORG, "OUT")) as any
    expect(forItem.data.items).toHaveLength(1)
    const usedIn = (await svc.listUsedIn(ACTOR, ORG, "A")) as any
    expect(usedIn.data.items).toHaveLength(1)
    expect(usedIn.data.items[0].outputItemId).toBe("OUT")
    expect(((await svc.listUsedIn(ACTOR, ORG, "B")) as any).data.items).toHaveLength(0)
  })
})

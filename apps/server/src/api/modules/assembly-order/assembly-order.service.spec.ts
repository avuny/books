import { beforeEach, describe, expect, it } from "vitest"
import type { AssemblyOrderErrorCode, CreateAssemblyOrderInput } from "@avuny/contracts"
import type {
  AssemblyOrder,
  AssemblyOrderComponent,
  AssemblyOrderConsumption,
  AssemblyOrderCostLine,
  AssemblyOrderOutput,
} from "@avuny/db"
import { createAssemblyOrderService } from "./assembly-order.service.js"
import type {
  AssemblyBomSnapshot,
  AssemblyOrderAggregate,
  AssemblyOrderRepository,
  AssemblyOrderServiceDeps,
} from "./assembly-order.types.js"

const ORG = "org-1"
const ACTOR = "user-1"
const NOW = new Date("2026-12-01T04:00:00Z")

interface FakeItem {
  isActive: boolean
  isInventoryTracked: boolean
  canAssembled: boolean
  baseUnitId: string
  unitCollectionId: string
  costPrice: string | null
  name: string
}

interface FakeLocation {
  warehouseId: string
  isStockable: boolean
  isActive: boolean
  isBlocked: boolean
}

/** In-memory repository and ports; only the paths under test. */
function makeWorld() {
  let seq = 0
  const orders = new Map<string, AssemblyOrder>()
  const components = new Map<string, AssemblyOrderComponent[]>()
  const outputs = new Map<string, AssemblyOrderOutput[]>()
  const costLines = new Map<string, AssemblyOrderCostLine[]>()
  const consumptions = new Map<string, AssemblyOrderConsumption[]>()
  const items = new Map<string, FakeItem>()
  const locations = new Map<string, FakeLocation>()
  const factors = new Map<string, string>() // `${itemId}:${unitId}` -> factor to base
  const costTypes = new Map<string, { id: string; name: string; isActive: boolean }>()
  const boms = new Map<string, AssemblyBomSnapshot>()
  const availability = new Map<string, string>() // `${itemId}:${locationId}` -> available base qty
  const poolCosts = new Map<string, string>() // itemId -> last unit cost minor per base unit
  const audits: string[] = []
  let allow = true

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
  const addLocation = (id: string, over: Partial<FakeLocation> = {}) =>
    locations.set(id, { warehouseId: "wh-1", isStockable: true, isActive: true, isBlocked: false, ...over })

  const orderRow = (over: Partial<AssemblyOrder> = {}): AssemblyOrder => ({
    id: `ao-${++seq}`,
    orgId: ORG,
    number: `ASM-${String(seq).padStart(6, "0")}`,
    status: "DRAFT",
    mode: "SINGLE_STEP",
    warehouseId: "wh-1",
    assemblyDate: "2026-11-30",
    bomId: null,
    notes: null,
    currency: null,
    materialCostMinor: null,
    additionalCostMinor: null,
    totalCostMinor: null,
    consumeMovementId: null,
    produceMovementId: null,
    journalEntryId: null,
    postedAt: null,
    postedBy: null,
    reversedAt: null,
    reversedBy: null,
    reverseReason: null,
    cancelledAt: null,
    createdBy: ACTOR,
    updatedBy: ACTOR,
    createdAt: NOW,
    updatedAt: NOW,
    ...over,
  })

  const aggregate = (order: AssemblyOrder): AssemblyOrderAggregate => ({
    order,
    components: components.get(order.id) ?? [],
    outputs: outputs.get(order.id) ?? [],
    costLines: costLines.get(order.id) ?? [],
    consumptions: consumptions.get(order.id) ?? [],
  })

  const repository: AssemblyOrderRepository = {
    transaction: (fn) => fn(undefined as any),
    nextNumber: async () => `ASM-${String(seq + 1).padStart(6, "0")}`,
    list: async () => ({ rows: [...orders.values()], total: orders.size }),
    findById: async (_o, id) => orders.get(id) ?? null,
    lockById: async (_o, id) => orders.get(id) ?? null,
    findAggregate: async (_o, id) => {
      const order = orders.get(id)
      return order ? aggregate(order) : null
    },
    outputSummaries: async (_o, orderIds) =>
      orderIds.flatMap((id) =>
        (outputs.get(id) ?? []).map((o) => ({ assemblyOrderId: id, itemId: o.itemId, qty: o.qty, unitId: o.unitId }))
      ),
    insert: async (_o, header, number, componentValues, outputValues, costLineValues) => {
      const order = orderRow({ ...header, number } as Partial<AssemblyOrder>)
      orders.set(order.id, order)
      components.set(
        order.id,
        componentValues.map((c, i) => ({
          id: `c-${++seq}`,
          orgId: ORG,
          assemblyOrderId: order.id,
          createdAt: NOW,
          updatedAt: NOW,
          ...c,
          lineNo: i + 1,
        })) as AssemblyOrderComponent[]
      )
      outputs.set(
        order.id,
        outputValues.map((o, i) => ({
          id: `o-${++seq}`,
          orgId: ORG,
          assemblyOrderId: order.id,
          createdAt: NOW,
          updatedAt: NOW,
          ...o,
          lineNo: i + 1,
        })) as AssemblyOrderOutput[]
      )
      costLines.set(
        order.id,
        costLineValues.map((c, i) => ({
          id: `cl-${++seq}`,
          orgId: ORG,
          assemblyOrderId: order.id,
          createdAt: NOW,
          updatedAt: NOW,
          ...c,
          lineNo: i + 1,
        })) as AssemblyOrderCostLine[]
      )
      return { ok: true, row: order }
    },
    updateHeader: async (_o, id, patch) => {
      const order = orders.get(id)
      if (!order) return null
      const next = { ...order, ...patch } as AssemblyOrder
      orders.set(id, next)
      return next
    },
    replaceChildren: async (_o, id, parts) => {
      if (parts.components !== undefined)
        components.set(
          id,
          parts.components.map((c, i) => ({
            id: `c-${++seq}`,
            orgId: ORG,
            assemblyOrderId: id,
            createdAt: NOW,
            updatedAt: NOW,
            ...c,
            lineNo: i + 1,
          })) as AssemblyOrderComponent[]
        )
      if (parts.outputs !== undefined)
        outputs.set(
          id,
          parts.outputs.map((o, i) => ({
            id: `o-${++seq}`,
            orgId: ORG,
            assemblyOrderId: id,
            createdAt: NOW,
            updatedAt: NOW,
            ...o,
            lineNo: i + 1,
          })) as AssemblyOrderOutput[]
        )
      if (parts.costLines !== undefined)
        costLines.set(
          id,
          parts.costLines.map((c, i) => ({
            id: `cl-${++seq}`,
            orgId: ORG,
            assemblyOrderId: id,
            createdAt: NOW,
            updatedAt: NOW,
            ...c,
            lineNo: i + 1,
          })) as AssemblyOrderCostLine[]
        )
    },
    markCancelled: async (_o, id, now) => {
      const order = orders.get(id)
      if (order) orders.set(id, { ...order, status: "CANCELLED", cancelledAt: now })
    },
    deleteDraft: async (_o, id) => {
      orders.delete(id)
      components.delete(id)
      outputs.delete(id)
      costLines.delete(id)
    },
    itemNames: async (_o, ids) => new Map(ids.map((id) => [id, items.get(id)?.name ?? id])),
    unitSymbols: async (_o, ids) => new Map(ids.map((id) => [id, id])),
    locationNames: async (_o, ids) => new Map(ids.map((id) => [id, id])),
    warehouseNames: async (_o, ids) => new Map(ids.map((id) => [id, id])),
    costTypeNames: async (_o, ids) => new Map(ids.map((id) => [id, costTypes.get(id)?.name ?? id])),
    batchNumbers: async (_o, ids) => new Map(ids.map((id) => [id, id])),
    bomCodes: async (_o, ids) => new Map(ids.map((id) => [id, `BOM-${id}`])),
  }

  const deps: AssemblyOrderServiceDeps = {
    repository,
    now: () => NOW,
    items: {
      findItem: async (_o, itemId) => items.get(itemId) ?? null,
      resolveUnitFactor: async (_o, item, unitId) => factors.get(`${item.baseUnitId.replace("base-", "")}:${unitId}`) ?? null,
    },
    locations: {
      findWarehouse: async (_o, warehouseId) => (warehouseId === "wh-1" ? { isActive: true } : null),
      findLocation: async (_o, locationId) => locations.get(locationId) ?? null,
    },
    boms: {
      findBom: async (_o, bomId) => boms.get(bomId) ?? null,
      findDefaultBomId: async () => null,
    },
    costTypes: {
      findActive: async (_o, costTypeId) => {
        const type = costTypes.get(costTypeId)
        return type && type.isActive ? { id: type.id, name: type.name } : null
      },
    },
    inventory: {
      availableBaseQty: async (_o, itemId, locationId) => availability.get(`${itemId}:${locationId}`) ?? "0",
      lastUnitCostMinor: async (_o, itemId) => poolCosts.get(itemId) ?? null,
    },
    orgs: {
      findSettings: async () => ({ currency: "USD", timezone: "UTC" }),
    },
    permissions: {
      check: async () => allow,
    },
    activityLog: {
      record: async (entry) => {
        audits.push(entry.action)
        return null
      },
    },
  }

  const service = createAssemblyOrderService(deps)

  const baseInput = (over: Partial<CreateAssemblyOrderInput> = {}): CreateAssemblyOrderInput => ({
    warehouseId: "wh-1",
    assemblyDate: "2026-11-30",
    output: { itemId: "kit", toLocationId: "loc-1", unitId: "base-kit", quantity: "10" },
    components: [{ itemId: "part", fromLocationId: "loc-1", unitId: "base-part", quantity: "20" }],
    ...over,
  })

  return {
    service,
    orders,
    components,
    outputs,
    costLines,
    consumptions,
    items,
    locations,
    factors,
    costTypes,
    boms,
    availability,
    poolCosts,
    audits,
    addItem,
    addLocation,
    baseInput,
    setAllow: (value: boolean) => {
      allow = value
    },
    orderRow,
  }
}

const codeOf = (result: any): AssemblyOrderErrorCode | undefined => (result.success ? undefined : result.error)

describe("assembly order service", () => {
  let world: ReturnType<typeof makeWorld>

  beforeEach(() => {
    world = makeWorld()
    world.addItem("kit", { canAssembled: true })
    world.addItem("part")
    world.addLocation("loc-1")
  })

  it("creates a draft with the allocated number, lines and audit event", async () => {
    const result = await world.service.create(ACTOR, ORG, world.baseInput())
    expect(result.success).toBe(true)
    const data = (result as any).data
    expect(data.status).toBe("DRAFT")
    expect(data.mode).toBe("SINGLE_STEP")
    expect(data.number).toMatch(/^ASM-\d{6,}$/)
    expect(data.components).toHaveLength(1)
    expect(data.components[0].baseQty).toBe("20")
    expect(data.components[0].plannedBaseQty).toBeNull()
    expect(data.outputs[0].baseQty).toBe("10")
    expect(world.audits).toContain("assembly_order.created")
  })

  it("rejects an output item that cannot be assembled (R1)", async () => {
    world.addItem("plain")
    const result = await world.service.create(
      ACTOR,
      ORG,
      world.baseInput({ output: { itemId: "plain", toLocationId: "loc-1", unitId: "base-plain", quantity: "1" } })
    )
    expect(codeOf(result)).toBe("ASSEMBLY_OUTPUT_ITEM_NOT_ASSEMBLABLE")
  })

  it("rejects a location outside the order warehouse (R7)", async () => {
    world.addLocation("other", { warehouseId: "wh-2" })
    const result = await world.service.create(
      ACTOR,
      ORG,
      world.baseInput({
        components: [{ itemId: "part", fromLocationId: "other", unitId: "base-part", quantity: "1" }],
      })
    )
    expect(codeOf(result)).toBe("ASSEMBLY_WAREHOUSE_MISMATCH")
  })

  it("rejects the output item as a component (R3)", async () => {
    const result = await world.service.create(
      ACTOR,
      ORG,
      world.baseInput({
        components: [{ itemId: "kit", fromLocationId: "loc-1", unitId: "base-kit", quantity: "1" }],
      })
    )
    expect(codeOf(result)).toBe("ASSEMBLY_OUTPUT_IS_COMPONENT")
  })

  it("rejects the same item twice in the same location (R3)", async () => {
    const result = await world.service.create(
      ACTOR,
      ORG,
      world.baseInput({
        components: [
          { itemId: "part", fromLocationId: "loc-1", unitId: "base-part", quantity: "1" },
          { itemId: "part", fromLocationId: "loc-1", unitId: "base-part", quantity: "2" },
        ],
      })
    )
    expect(codeOf(result)).toBe("ASSEMBLY_COMPONENT_DUPLICATE")
  })

  it("rejects an assembly date in the future in the organization time zone (R24, Q10)", async () => {
    const result = await world.service.create(ACTOR, ORG, world.baseInput({ assemblyDate: "2026-12-02" }))
    expect(codeOf(result)).toBe("ASSEMBLY_DATE_IN_FUTURE")
  })

  it("scales the BOM to the order and keeps the plan when the user edits the quantity (R8, R9)", async () => {
    world.boms.set("bom-1", {
      id: "bom-1",
      outputItemId: "kit",
      outputBaseQty: "1",
      isActive: true,
      lines: [
        {
          id: "bl-1",
          itemId: "part",
          unitId: "base-part",
          qty: "2",
          conversionFactorSnapshot: "1",
          baseQty: "2",
          scrapPercent: "0",
          notes: null,
        },
      ],
      costLines: [],
    })
    const fromBom = await world.service.create(
      ACTOR,
      ORG,
      world.baseInput({
        bomId: "bom-1",
        components: [{ itemId: "part", fromLocationId: "loc-1", unitId: "base-part" }],
      })
    )
    expect(fromBom.success).toBe(true)
    const line = (fromBom as any).data.components[0]
    expect(line.plannedBaseQty).toBe("20")
    expect(line.baseQty).toBe("20")
    expect(line.quantity).toBe("20")
    expect(line.bomLineId).toBe("bl-1")

    const edited = await world.service.create(
      ACTOR,
      ORG,
      world.baseInput({
        bomId: "bom-1",
        components: [{ itemId: "part", fromLocationId: "loc-1", unitId: "base-part", quantity: "5" }],
      })
    )
    const editedLine = (edited as any).data.components[0]
    expect(editedLine.plannedBaseQty).toBe("20")
    expect(editedLine.baseQty).toBe("5")
    expect(editedLine.quantity).toBe("5")
  })

  it("rejects a BOM that produces another item", async () => {
    world.addItem("other", { canAssembled: true })
    world.boms.set("bom-2", {
      id: "bom-2",
      outputItemId: "other",
      outputBaseQty: "1",
      isActive: true,
      lines: [],
      costLines: [],
    })
    const result = await world.service.create(ACTOR, ORG, world.baseInput({ bomId: "bom-2" }))
    expect(codeOf(result)).toBe("ASSEMBLY_BOM_OUTPUT_MISMATCH")
  })

  it("copies the BOM cost lines scaled to the order (R10)", async () => {
    world.costTypes.set("ct-labor", { id: "ct-labor", name: "Labor", isActive: true })
    world.boms.set("bom-3", {
      id: "bom-3",
      outputItemId: "kit",
      outputBaseQty: "1",
      isActive: true,
      lines: [],
      costLines: [
        { costTypeId: "ct-labor", description: "Setup", quantity: null, rateMinor: null, amountMinor: 100, scalesWithQty: true },
      ],
    })
    const result = await world.service.create(
      ACTOR,
      ORG,
      world.baseInput({ bomId: "bom-3", components: [], costLines: undefined })
    )
    expect(result.success).toBe(true)
    expect((result as any).data.costLines[0].amountMinor).toBe("1000")
  })

  it("rejects a cost line whose amount does not match quantity times rate (R21)", async () => {
    world.costTypes.set("ct-labor", { id: "ct-labor", name: "Labor", isActive: true })
    const result = await world.service.create(
      ACTOR,
      ORG,
      world.baseInput({
        costLines: [
          { costTypeId: "ct-labor", description: null, quantity: "3", rateMinor: "500", amountMinor: "1000", scalesWithQty: false },
        ],
      })
    )
    expect(codeOf(result)).toBe("ASSEMBLY_COST_LINE_AMOUNT_MISMATCH")
  })

  it("only edits, cancels and deletes drafts (R30)", async () => {
    const created = await world.service.create(ACTOR, ORG, world.baseInput())
    const id = (created as any).data.id
    const posted = { ...world.orders.get(id)!, status: "POSTED" as const }
    world.orders.set(id, posted)

    expect(codeOf(await world.service.update(ACTOR, ORG, id, { notes: "x" }))).toBe("ASSEMBLY_ORDER_NOT_DRAFT")
    expect(codeOf(await world.service.cancel(ACTOR, ORG, id))).toBe("ASSEMBLY_ORDER_NOT_DRAFT")
    expect(codeOf(await world.service.delete(ACTOR, ORG, id))).toBe("ASSEMBLY_ORDER_NOT_DRAFT")
  })

  it("replaces the component set on update and revalidates it", async () => {
    world.addItem("part-2")
    const created = await world.service.create(ACTOR, ORG, world.baseInput())
    const id = (created as any).data.id
    const updated = await world.service.update(ACTOR, ORG, id, {
      components: [{ itemId: "part-2", fromLocationId: "loc-1", unitId: "base-part-2", quantity: "4" }],
    })
    expect(updated.success).toBe(true)
    const lines = (updated as any).data.components
    expect(lines).toHaveLength(1)
    expect(lines[0].itemId).toBe("part-2")

    const invalid = await world.service.update(ACTOR, ORG, id, {
      components: [{ itemId: "kit", fromLocationId: "loc-1", unitId: "base-kit", quantity: "1" }],
    })
    expect(codeOf(invalid)).toBe("ASSEMBLY_OUTPUT_IS_COMPONENT")
  })

  it("cancels a draft and keeps the row", async () => {
    const created = await world.service.create(ACTOR, ORG, world.baseInput())
    const id = (created as any).data.id
    const cancelled = await world.service.cancel(ACTOR, ORG, id)
    expect(cancelled.success).toBe(true)
    expect((cancelled as any).data.status).toBe("CANCELLED")
    expect(world.audits).toContain("assembly_order.cancelled")
  })

  it("deletes a draft", async () => {
    const created = await world.service.create(ACTOR, ORG, world.baseInput())
    const id = (created as any).data.id
    expect((await world.service.delete(ACTOR, ORG, id)).success).toBe(true)
    expect(world.orders.has(id)).toBe(false)
    expect(world.audits).toContain("assembly_order.deleted")
  })

  it("previews scaled lines with availability and estimated cost, and saves nothing", async () => {
    world.availability.set("part:loc-1", "5")
    world.poolCosts.set("part", "1.5000000000") // minor units per base unit, numeric scale 10
    const result = await world.service.preview(ACTOR, ORG, world.baseInput())
    expect(result.success).toBe(true)
    const data = (result as any).data
    expect(world.orders.size).toBe(0)
    expect(data.isEstimate).toBe(true)
    expect(data.components[0].isAvailable).toBe(false)
    expect(data.components[0].availableBaseQty).toBe("5")
    expect(data.components[0].estimatedUnitCostMinor).toBe("1.5000000000")
    expect(data.components[0].estimatedValueMinor).toBe("30")
    expect(data.estimatedMaterialCostMinor).toBe("30")
    expect(data.estimatedTotalCostMinor).toBe("30")
    expect(data.warnings.length).toBeGreaterThan(0)
  })

  it("lists uncosted components in the preview", async () => {
    world.availability.set("part:loc-1", "100")
    const result = await world.service.preview(ACTOR, ORG, world.baseInput())
    const data = (result as any).data
    expect(data.uncostedItemIds).toEqual(["part"])
    expect(data.estimatedMaterialCostMinor).toBe("0")
  })

  it("traces a draft with no consumptions yet", async () => {
    const created = await world.service.create(ACTOR, ORG, world.baseInput())
    const id = (created as any).data.id
    const trace = await world.service.trace(ACTOR, ORG, id)
    expect(trace.success).toBe(true)
    const data = (trace as any).data
    expect(data.orderId).toBe(id)
    expect(data.output.itemId).toBe("kit")
    expect(data.output.valueMinor).toBeNull()
    expect(data.components).toEqual([])
  })

  it("traces the consumed batches of a posted order", async () => {
    const created = await world.service.create(ACTOR, ORG, world.baseInput())
    const id = (created as any).data.id
    const order = world.orders.get(id)!
    world.orders.set(id, {
      ...order,
      status: "POSTED",
      currency: "USD",
      materialCostMinor: 300,
      additionalCostMinor: 0,
      totalCostMinor: 300,
      consumeMovementId: "mv-1",
      produceMovementId: "mv-2",
      postedAt: NOW,
    })
    const line = world.components.get(id)![0]!
    world.consumptions.set(id, [
      {
        id: "cons-1",
        orgId: ORG,
        assemblyOrderId: id,
        componentId: line.id,
        itemId: "part",
        fromLocationId: "loc-1",
        batchId: null,
        baseQty: "20.000000",
        postingSeq: 1,
        movementLineId: "mvl-1",
        valueMinor: "300",
        createdAt: NOW,
        updatedAt: NOW,
      },
    ])
    const trace = await world.service.trace(ACTOR, ORG, id)
    const data = (trace as any).data
    expect(data.status).toBe("POSTED")
    expect(data.components).toHaveLength(1)
    expect(data.components[0].itemName).toBe("part")
    expect(data.components[0].baseQty).toBe("20.000000")
    expect(data.components[0].valueMinor).toBe("300")
  })

  it("denies every action without permission", async () => {
    world.setAllow(false)
    expect(codeOf(await world.service.list(ACTOR, ORG, {}))).toBe("ROLE_PERMISSION_DENIED")
    expect(codeOf(await world.service.create(ACTOR, ORG, world.baseInput()))).toBe("ROLE_PERMISSION_DENIED")
    expect(codeOf(await world.service.preview(ACTOR, ORG, world.baseInput()))).toBe("ROLE_PERMISSION_DENIED")
  })
})

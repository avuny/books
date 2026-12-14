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
  isBatchTracked: boolean
  isExpiryTracked: boolean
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
  const batchPools = new Map<string, { batchId: string; available: string; expiresOn: string | null; receivedAt: string; issuable: boolean }[]>() // `${itemId}:${locationId}`
  const batchesById = new Map<string, { itemId: string; status: string; expiresOn: string | null }>()
  const expirySettings = new Map<string, { defaultShelfLifeValue: number | null; defaultShelfLifeUnit: string | null }>()
  const stockCalls: { input: any; opts?: { engineCosted?: boolean } }[] = []
  const journals: any[] = []
  const quotaCalls: { orgId: string; documentId: string }[] = []
  let stockFailures = new Map<string, string>() // movement type -> error code
  let consumeValues: Record<string, string> = {}
  let journalFails = false
  let mappingPresent = true
  let periodClosed = false
  let quotaOk = true
  const reverseCalls: string[] = []
  const restoreCalls: string[] = []
  const consumeLayerCalls: { sourceMovementLineId: string; qty: string; outgoingMovementLineId: string }[] = []
  const reversedJournals: string[] = []
  let reverseFailures = new Map<string, string>() // movementId -> error code
  let layerRows = new Map<string, { id: string; receivedQty: string; remainingQty: string }[]>() // produce line id -> layers
  let uncoveredQty = "0"
  let outputUsages: { sourceType: string | null; sourceRef: string | null }[] = []
  let reverseJournalFails = false
  const waItems = new Set<string>()
  const poolCosts = new Map<string, string>() // itemId -> last unit cost minor per base unit
  const audits: string[] = []
  let allow = true

  const addItem = (id: string, over: Partial<FakeItem> = {}) => {
    items.set(id, {
      isActive: true,
      isInventoryTracked: true,
      canAssembled: false,
      isBatchTracked: false,
      isExpiryTracked: false,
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
    insertConsumptions: async (_o, rows) => {
      for (const r of rows) {
        const orderId = r.assemblyOrderId
        consumptions.set(orderId, [
          ...(consumptions.get(orderId) ?? []),
          { id: `cons-${++seq}`, orgId: ORG, createdAt: NOW, updatedAt: NOW, ...r } as AssemblyOrderConsumption,
        ])
      }
    },
    updateOutputResult: async (_o, outputId, patch) => {
      for (const [orderId, rows] of outputs) {
        const i = rows.findIndex((o) => o.id === outputId)
        if (i >= 0) rows[i] = { ...rows[i]!, ...patch } as AssemblyOrderOutput
        outputs.set(orderId, rows)
      }
    },
    markPosted: async (_o, id, patch) => {
      const order = orders.get(id)
      if (order) orders.set(id, { ...order, ...patch } as AssemblyOrder)
    },
    markReversed: async (_o, id, patch) => {
      const order = orders.get(id)
      if (order) orders.set(id, { ...order, ...patch } as AssemblyOrder)
    },
    findOutputUsages: async () => outputUsages,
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
    batches: {
      listAllocatable: async (_o, itemId, locationId) => batchPools.get(`${itemId}:${locationId}`) ?? [],
      findForPosting: async (_o, ids) => new Map(ids.flatMap((id) => (batchesById.has(id) ? [[id, batchesById.get(id)!] as const] : []))),
      ensureBatches: async (_o, itemId, specs) => ({
        success: true as const,
        data: specs.map((spec, i) => {
          const id = `batch-${itemId}-${i}`
          batchesById.set(id, { itemId, status: "available", expiresOn: spec.expiresOn ?? null })
          return { id, batchNumber: spec.number }
        }),
      }),
    },
    itemExpiry: {
      findExpirySettings: async (_o, itemId) => expirySettings.get(itemId) ?? null,
    },
    stock: {
      post: async (_a, _o, input, _tx, opts) => {
        stockCalls.push({ input, opts })
        const failure = stockFailures.get(input.type)
        if (failure) return { success: false as const, error: failure }
        const id = `mov-${input.type}`
        const lines = input.lines.map((l: any, i: number) => ({ id: `${id}-line-${i}`, lineNo: i + 1, ...l }))
        return { success: true as const, data: { id, lines, costedOutByLineId: consumeValues } }
      },
      reverse: async (_a, _o, movementId, _input, _tx) => {
        reverseCalls.push(movementId)
        const failure = reverseFailures.get(movementId)
        if (failure) return { success: false as const, error: failure }
        return {
          success: true as const,
          data: { id: `${movementId}-rev`, lines: [{ id: `${movementId}-rev-line-0`, lineNo: 1 }] },
        }
      },
    },
    costing: {
      getLayersBySourceLine: async (_o, lineId) =>
        layerRows.get(lineId) ?? [{ id: `layer-${lineId}`, receivedQty: "10", remainingQty: "10" }],
      consumeLayersOfSourceLine: async (input) => {
        consumeLayerCalls.push(input)
        return { uncoveredQty }
      },
      restoreAllocationsOfLine: async (_o, lineId) => {
        restoreCalls.push(lineId)
        return 1
      },
      isWeightedAverage: async (_o, itemId) => waItems.has(itemId),
    },
    accounting: {
      isPeriodClosed: async () => periodClosed,
      hasMapping: async () => mappingPresent,
      postBusinessEvent: async (_a, _o, event) => {
        if (journalFails) return { success: false as const, error: "ACCOUNTING_INVALID_AMOUNT" }
        journals.push(event)
        return { success: true as const, data: { id: `je-${journals.length}` } }
      },
      reverseJournalEntry: async (_a, _o, id) => {
        if (reverseJournalFails) return { success: false as const, error: "ACCOUNTING_PERIOD_CLOSED" }
        reversedJournals.push(id)
        return { success: true as const, data: { id: `${id}-rev` } }
      },
    },
    quota: {
      consume: async (_tx, input) => {
        quotaCalls.push(input)
        return { ok: quotaOk }
      },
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
    batchPools,
    batchesById,
    expirySettings,
    stockCalls,
    journals,
    quotaCalls,
    reverseCalls,
    restoreCalls,
    consumeLayerCalls,
    reversedJournals,
    setReverseFailure: (movementId: string, error: string) => reverseFailures.set(movementId, error),
    setLayers: (lineId: string, layers: { id: string; receivedQty: string; remainingQty: string }[]) =>
      layerRows.set(lineId, layers),
    setUncoveredQty: (qty: string) => {
      uncoveredQty = qty
    },
    setOutputUsages: (usages: { sourceType: string | null; sourceRef: string | null }[]) => {
      outputUsages = usages
    },
    setReverseJournalFails: (value: boolean) => {
      reverseJournalFails = value
    },
    waItems,
    setStockFailure: (type: string, error: string) => stockFailures.set(type, error),
    setConsumeValues: (values: Record<string, string>) => {
      consumeValues = values
    },
    setJournalFails: (value: boolean) => {
      journalFails = value
    },
    setMappingPresent: (value: boolean) => {
      mappingPresent = value
    },
    setPeriodClosed: (value: boolean) => {
      periodClosed = value
    },
    setQuotaOk: (value: boolean) => {
      quotaOk = value
    },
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
        valueMinor: 300,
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
    expect(codeOf(await world.service.post(ACTOR, ORG, "ao-1"))).toBe("ROLE_PERMISSION_DENIED")
  })

  describe("post (SPEC 9.2)", () => {
    const makePosted = async () => {
      const created = await world.service.create(ACTOR, ORG, world.baseInput())
      return (created as any).data.id as string
    }

    it("posts a simple order: consume engine costed, produce inherits, totals land on the order", async () => {
      world.availability.set("part:loc-1", "50")
      const id = await makePosted()
      world.setConsumeValues({ "mov-assembly_consume-line-0": "300" })

      const posted = await world.service.post(ACTOR, ORG, id)
      expect(posted.success).toBe(true)

      expect(world.stockCalls).toHaveLength(2)
      const consume = world.stockCalls[0]!
      const produce = world.stockCalls[1]!
      expect(consume.input.type).toBe("assembly_consume")
      expect(consume.input.sourceType).toBe("assembly_order_consume")
      expect(consume.opts?.engineCosted).toBe(true)
      expect(produce.input.type).toBe("assembly_produce")
      expect(produce.input.lines[0].cost).toMatchObject({ source: "INHERITED", fromMovementId: "mov-assembly_consume" })
      expect(produce.input.lines[0].cost.additionalValueMinor).toBeUndefined()

      expect(world.journals).toHaveLength(0)
      const order = world.orders.get(id)!
      expect(order.status).toBe("POSTED")
      expect(order.materialCostMinor).toBe(300)
      expect(order.additionalCostMinor).toBe(0)
      expect(order.totalCostMinor).toBe(300)
      expect(order.consumeMovementId).toBe("mov-assembly_consume")
      expect(order.produceMovementId).toBe("mov-assembly_produce")
      expect(order.currency).toBe("USD")
      const cons = world.consumptions.get(id)!
      expect(cons).toHaveLength(1)
      expect(cons[0]!.valueMinor).toBe(300)
      expect(cons[0]!.movementLineId).toBe("mov-assembly_consume-line-0")
      expect(world.audits).toContain("assembly_order.posted")
    })

    it("posts the journal only when the additional cost is above zero (R25)", async () => {
      world.availability.set("part:loc-1", "50")
      world.costTypes.set("ct-1", { id: "ct-1", name: "Labor", isActive: true })
      const created = await world.service.create(
        ACTOR,
        ORG,
        world.baseInput({ costLines: [{ costTypeId: "ct-1", amountMinor: "500", scalesWithQty: false }] })
      )
      const id = (created as any).data.id as string
      world.setConsumeValues({ "mov-assembly_consume-line-0": "300" })

      const posted = await world.service.post(ACTOR, ORG, id)
      expect(posted.success).toBe(true)
      expect(world.journals).toHaveLength(1)
      expect(world.journals[0]).toMatchObject({ event: "assembly_cost", amountMinor: "500", sourceId: id })
      const order = world.orders.get(id)!
      expect(order.totalCostMinor).toBe(800)
      expect(order.journalEntryId).toBe("je-1")
      expect(world.stockCalls[1]!.input.lines[0].cost.additionalValueMinor).toBe("500")
    })

    it("rolls the post back when the journal fails (R25)", async () => {
      world.availability.set("part:loc-1", "50")
      world.costTypes.set("ct-1", { id: "ct-1", name: "Labor", isActive: true })
      const created = await world.service.create(
        ACTOR,
        ORG,
        world.baseInput({ costLines: [{ costTypeId: "ct-1", amountMinor: "500", scalesWithQty: false }] })
      )
      const id = (created as any).data.id as string
      world.setConsumeValues({ "mov-assembly_consume-line-0": "300" })
      world.setJournalFails(true)

      const posted = await world.service.post(ACTOR, ORG, id)
      expect(codeOf(posted)).toBe("ASSEMBLY_JOURNAL_FAILED")
    })

    it("fails with ASSEMBLY_MAPPING_MISSING when the absorbed account is unmapped and additional cost is above zero", async () => {
      world.availability.set("part:loc-1", "50")
      world.costTypes.set("ct-1", { id: "ct-1", name: "Labor", isActive: true })
      const created = await world.service.create(
        ACTOR,
        ORG,
        world.baseInput({ costLines: [{ costTypeId: "ct-1", amountMinor: "500", scalesWithQty: false }] })
      )
      const id = (created as any).data.id as string
      world.setMappingPresent(false)

      const posted = await world.service.post(ACTOR, ORG, id)
      expect(codeOf(posted)).toBe("ASSEMBLY_MAPPING_MISSING")
      expect(world.stockCalls).toHaveLength(0)
    })

    it("rejects a post on a non draft order (R23)", async () => {
      world.availability.set("part:loc-1", "50")
      const id = await makePosted()
      world.setConsumeValues({ "mov-assembly_consume-line-0": "300" })
      expect((await world.service.post(ACTOR, ORG, id)).success).toBe(true)
      const second = await world.service.post(ACTOR, ORG, id)
      expect(codeOf(second)).toBe("ASSEMBLY_ORDER_NOT_DRAFT")
      expect(world.stockCalls).toHaveLength(2)
    })

    it("blocks the post when stock is short even if the item allows negative stock (R11)", async () => {
      world.availability.set("part:loc-1", "5")
      const id = await makePosted()
      const posted = await world.service.post(ACTOR, ORG, id)
      expect(codeOf(posted)).toBe("ASSEMBLY_INSUFFICIENT_STOCK")
      expect(world.stockCalls).toHaveLength(0)
    })

    it("picks component batches FEFO for expiry tracked items (R12)", async () => {
      world.addItem("exp-part", { isBatchTracked: true, isExpiryTracked: true })
      const created = await world.service.create(
        ACTOR,
        ORG,
        world.baseInput({ components: [{ itemId: "exp-part", fromLocationId: "loc-1", unitId: "base-exp-part", quantity: "5" }] })
      )
      const id = (created as any).data.id as string
      world.batchPools.set("exp-part:loc-1", [
        { batchId: "b-late", available: "10", expiresOn: "2027-06-01", receivedAt: "2026-01-01T00:00:00Z", issuable: true },
        { batchId: "b-early", available: "3", expiresOn: "2027-01-01", receivedAt: "2026-06-01T00:00:00Z", issuable: true },
      ])
      world.setConsumeValues({ "mov-assembly_consume-line-0": "30", "mov-assembly_consume-line-1": "20" })

      const posted = await world.service.post(ACTOR, ORG, id)
      expect(posted.success).toBe(true)
      const lines = world.stockCalls[0]!.input.lines
      expect(lines).toHaveLength(2)
      expect(lines[0].batchId).toBe("b-early")
      expect(lines[0].quantity).toBe("3")
      expect(lines[1].batchId).toBe("b-late")
      expect(lines[1].quantity).toBe("2")
      const cons = world.consumptions.get(id)!
      expect(cons).toHaveLength(2)
    })

    it("honors an explicitly chosen batch and checks its availability (R11, R12)", async () => {
      world.addItem("batched", { isBatchTracked: true })
      const created = await world.service.create(
        ACTOR,
        ORG,
        world.baseInput({
          components: [{ itemId: "batched", fromLocationId: "loc-1", unitId: "base-batched", quantity: "4", batchId: "b-1" }],
        })
      )
      const id = (created as any).data.id as string
      world.batchesById.set("b-1", { itemId: "batched", status: "available", expiresOn: null })
      world.batchPools.set("batched:loc-1", [
        { batchId: "b-1", available: "2", expiresOn: null, receivedAt: "2026-06-01T00:00:00Z", issuable: true },
      ])

      const posted = await world.service.post(ACTOR, ORG, id)
      expect(codeOf(posted)).toBe("ASSEMBLY_INSUFFICIENT_STOCK")
    })

    it("maps an engine cost failure to ASSEMBLY_COMPONENT_UNCOSTED (R17)", async () => {
      world.availability.set("part:loc-1", "50")
      const id = await makePosted()
      world.setStockFailure("assembly_consume", "COST_UNDETERMINED")
      const posted = await world.service.post(ACTOR, ORG, id)
      expect(codeOf(posted)).toBe("ASSEMBLY_COMPONENT_UNCOSTED")
    })

    it("fails a closed accounting period with ASSEMBLY_PERIOD_CLOSED (R24)", async () => {
      world.availability.set("part:loc-1", "50")
      const id = await makePosted()
      world.setPeriodClosed(true)
      const posted = await world.service.post(ACTOR, ORG, id)
      expect(codeOf(posted)).toBe("ASSEMBLY_PERIOD_CLOSED")
      expect(world.stockCalls).toHaveLength(0)
    })

    it("creates the output batch with the default number for a batch tracked output (R13)", async () => {
      world.availability.set("part:loc-1", "50")
      world.items.set("kit", { ...world.items.get("kit")!, isBatchTracked: true })
      const id = await makePosted()
      world.setConsumeValues({ "mov-assembly_consume-line-0": "300" })

      const posted = await world.service.post(ACTOR, ORG, id)
      expect(posted.success).toBe(true)
      expect(world.stockCalls[1]!.input.lines[0].batchId).toBe("batch-kit-0")
      const out = world.outputs.get(id)![0]!
      expect(out.resultBatchId).toBe("batch-kit-0")
      expect(out.resultValueMinor).toBe(300)
    })

    it("caps the output expiry at the earliest consumed component expiry (R14)", async () => {
      world.availability.set("part:loc-1", "50")
      world.items.set("part", { ...world.items.get("part")!, isBatchTracked: true, isExpiryTracked: true })
      world.items.set("kit", { ...world.items.get("kit")!, isBatchTracked: true, isExpiryTracked: true })
      world.expirySettings.set("kit", { defaultShelfLifeValue: 1, defaultShelfLifeUnit: "YEAR" })
      const id = await makePosted()
      world.batchPools.set("part:loc-1", [
        { batchId: "pb", available: "30", expiresOn: "2027-02-01", receivedAt: "2026-06-01T00:00:00Z", issuable: true },
      ])
      world.setConsumeValues({ "mov-assembly_consume-line-0": "300" })

      const posted = await world.service.post(ACTOR, ORG, id)
      expect(posted.success).toBe(true)
      // assembly date 2026-11-30 + 1 year = 2027-11-30, capped at 2027-02-01
      expect(world.batchesById.get("batch-kit-0")?.expiresOn).toBe("2027-02-01")
    })

    it("rejects a user expiry later than the component cap (R14)", async () => {
      world.availability.set("part:loc-1", "50")
      world.items.set("part", { ...world.items.get("part")!, isBatchTracked: true, isExpiryTracked: true })
      world.items.set("kit", { ...world.items.get("kit")!, isBatchTracked: true, isExpiryTracked: true })
      const created = await world.service.create(
        ACTOR,
        ORG,
        world.baseInput({
          output: { itemId: "kit", toLocationId: "loc-1", unitId: "base-kit", quantity: "10", expiresOn: "2027-03-01" },
        })
      )
      const id = (created as any).data.id as string
      world.batchPools.set("part:loc-1", [
        { batchId: "pb", available: "30", expiresOn: "2027-02-01", receivedAt: "2026-06-01T00:00:00Z", issuable: true },
      ])

      const posted = await world.service.post(ACTOR, ORG, id)
      expect(codeOf(posted)).toBe("ASSEMBLY_OUTPUT_EXPIRY_AFTER_COMPONENT")
    })

    it("consumes the monthly quota on create and refuses when the plan limit is reached", async () => {
      world.availability.set("part:loc-1", "50")
      const created = await world.service.create(ACTOR, ORG, world.baseInput())
      expect(created.success).toBe(true)
      expect(world.quotaCalls).toHaveLength(1)
      expect(world.quotaCalls[0]!.orgId).toBe(ORG)

      world.setQuotaOk(false)
      const refused = await world.service.create(ACTOR, ORG, world.baseInput())
      expect(codeOf(refused)).toBe("ASSEMBLY_ORDER_LIMIT_REACHED")
    })
  })

  describe("reverse (SPEC 9.4, R27 to R29)", () => {
    const makePosted = async (over: Parameters<typeof world.baseInput>[0] = {}) => {
      world.availability.set("part:loc-1", "50")
      const created = await world.service.create(ACTOR, ORG, world.baseInput(over))
      const id = (created as any).data.id as string
      world.setConsumeValues({ "mov-assembly_consume-line-0": "300" })
      const posted = await world.service.post(ACTOR, ORG, id)
      expect(posted.success).toBe(true)
      // The produced stock is back on hand for the reverse checks.
      world.availability.set("kit:loc-1", "10")
      return id
    }

    it("reverses a posted order: movements reversed, layers restored, journal reversed (AC11)", async () => {
      world.costTypes.set("ct-1", { id: "ct-1", name: "Labor", isActive: true })
      const id = await makePosted({ costLines: [{ costTypeId: "ct-1", amountMinor: "500", scalesWithQty: false }] })

      const reversed = await world.service.reverse(ACTOR, ORG, id, { reason: "wrong item" })
      expect(reversed.success).toBe(true)

      const order = world.orders.get(id)!
      expect(world.reverseCalls).toEqual([order.produceMovementId, order.consumeMovementId])
      expect(world.consumeLayerCalls).toEqual([
        {
          orgId: ORG,
          sourceMovementLineId: "mov-assembly_produce-line-0",
          qty: "10",
          outgoingMovementLineId: "mov-assembly_produce-rev-line-0",
        },
      ])
      expect(world.restoreCalls).toEqual(["mov-assembly_consume-line-0"])
      expect(world.reversedJournals).toEqual([order.journalEntryId])
      expect(order.status).toBe("REVERSED")
      expect(order.reverseReason).toBe("wrong item")
      expect(order.reversedBy).toBe(ACTOR)
      expect(world.audits).toContain("assembly_order.reversed")
    })

    it("skips the journal reversal when the post had no additional cost", async () => {
      const id = await makePosted()
      const reversed = await world.service.reverse(ACTOR, ORG, id, { reason: "redo" })
      expect(reversed.success).toBe(true)
      expect(world.reversedJournals).toHaveLength(0)
      expect(world.orders.get(id)!.status).toBe("REVERSED")
    })

    it("skips the layer calls for a weighted average output (the movement reversal costs it)", async () => {
      world.waItems.add("kit")
      world.waItems.add("part")
      const id = await makePosted()
      const reversed = await world.service.reverse(ACTOR, ORG, id, { reason: "redo" })
      expect(reversed.success).toBe(true)
      expect(world.consumeLayerCalls).toHaveLength(0)
      expect(world.restoreCalls).toHaveLength(0)
    })

    it("refuses a draft and an already reversed order (R27)", async () => {
      const created = await world.service.create(ACTOR, ORG, world.baseInput())
      const id = (created as any).data.id as string
      expect(codeOf(await world.service.reverse(ACTOR, ORG, id, { reason: "x" }))).toBe("ASSEMBLY_ORDER_NOT_POSTED")

      const postedId = await makePosted()
      expect((await world.service.reverse(ACTOR, ORG, postedId, { reason: "x" })).success).toBe(true)
      expect(codeOf(await world.service.reverse(ACTOR, ORG, postedId, { reason: "again" }))).toBe(
        "ASSEMBLY_ORDER_ALREADY_REVERSED"
      )
    })

    it("blocks the reverse when the output is no longer fully on hand (AC12)", async () => {
      const id = await makePosted()
      world.availability.set("kit:loc-1", "4")
      expect(codeOf(await world.service.reverse(ACTOR, ORG, id, { reason: "x" }))).toBe("ASSEMBLY_OUTPUT_ALREADY_USED")
      expect(world.reverseCalls).toHaveLength(0)
    })

    it("blocks the reverse naming the documents that used the output (R28.2)", async () => {
      const id = await makePosted()
      world.setOutputUsages([{ sourceType: "sales_invoice", sourceRef: "SI-000042" }])
      const result = await world.service.reverse(ACTOR, ORG, id, { reason: "x" })
      expect(codeOf(result)).toBe("ASSEMBLY_OUTPUT_ALREADY_USED")
      expect((result as any).msg).toContain("SI-000042")
      expect(world.reverseCalls).toHaveLength(0)
    })

    it("blocks the reverse when the output layer was partly consumed (R28.3, FIFO)", async () => {
      const id = await makePosted()
      world.setLayers("mov-assembly_produce-line-0", [{ id: "layer-1", receivedQty: "10", remainingQty: "6" }])
      expect(codeOf(await world.service.reverse(ACTOR, ORG, id, { reason: "x" }))).toBe("ASSEMBLY_OUTPUT_ALREADY_USED")
      expect(world.reverseCalls).toHaveLength(0)
    })

    it("blocks the reverse when the journal period is closed (R28.5)", async () => {
      world.costTypes.set("ct-1", { id: "ct-1", name: "Labor", isActive: true })
      const id = await makePosted({ costLines: [{ costTypeId: "ct-1", amountMinor: "500", scalesWithQty: false }] })
      world.setPeriodClosed(true)
      expect(codeOf(await world.service.reverse(ACTOR, ORG, id, { reason: "x" }))).toBe("ASSEMBLY_PERIOD_CLOSED")
      expect(world.reverseCalls).toHaveLength(0)
    })

    it("rolls the whole reverse back when the consume movement was already reversed elsewhere", async () => {
      const id = await makePosted()
      world.setReverseFailure("mov-assembly_consume", "STOCK_MOVEMENT_ALREADY_REVERSED")
      expect(codeOf(await world.service.reverse(ACTOR, ORG, id, { reason: "x" }))).toBe("ASSEMBLY_ORDER_ALREADY_REVERSED")
      expect(world.orders.get(id)!.status).toBe("POSTED")
    })

    it("denies without the reverse permission and touches nothing", async () => {
      const id = await makePosted()
      world.setAllow(false)
      const result = await world.service.reverse(ACTOR, ORG, id, { reason: "x" })
      expect(codeOf(result)).toBe("ROLE_PERMISSION_DENIED")
      expect(world.reverseCalls).toHaveLength(0)
    })
  })
})

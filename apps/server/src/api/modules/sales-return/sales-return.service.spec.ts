import { describe, expect, it } from "vitest"
import { attributeIssuedBatches, createSalesReturnService, formatSalesReturnNumber } from "./sales-return.service.js"

const ORG = "org"
const ACTOR = "user"

const deliveryLine = (over: Partial<any> = {}) => ({
  id: "dl1",
  lineNo: 1,
  salesDeliveryId: "d1",
  itemId: "i1",
  unitId: "u1",
  baseUnitFactorSnapshot: "1",
  quantity: "10",
  baseQuantity: "10",
  warehouseId: "wh1",
  locationId: "loc1",
  ...over,
})

function build(opts: {
  status?: string
  quantities?: { delivered: string; returned: string }
  moves?: { lineNo: number; itemId: string; batchId: string | null; quantity: string }[]
  /** Base quantity already returned against an allocation id. */
  returnedByAllocation?: Record<string, string>
  /** Overrides the allocations read, for a delivery that has none. */
  allocations?: Map<string, { id: string; batchId: string | null; quantity: string }[]>
  deliveryDate?: string
  lines?: any[]
  canDo?: boolean
  /** Whether the caller may read inventory costing (SPEC R38, AC17). Defaults to true. */
  costVisible?: boolean
  returnDetail?: any
  listResult?: { rows: any[]; total: number }
}) {
  const calls: string[] = []
  const lines = opts.lines ?? [deliveryLine()]
  const header = {
    id: "r1",
    number: "SR-000001",
    status: "DRAFT",
    salesDeliveryId: "d1",
    partyId: "p1",
    returnDate: "2026-12-05",
    currency: "EGP",
  } as any
  const repo: any = {
    transaction: async (fn: any) => fn({}),
    maxNumberSuffix: async () => 0,
    insertAggregate: async (_o: string, values: any, rows: any[]) => {
      calls.push(`insert:${values.number}:${rows.length}`)
      return { ok: true, row: { ...header, ...values } }
    },
    findAggregate: async () => ({ row: header, lines: [] }),
    findDetail: async () => ({
      row: { ...header, createdAt: new Date(), updatedAt: new Date() },
      lines: (opts.returnDetail?.lines ?? []).map((l: any) => ({ ...l })),
    }),
    list: async () => opts.listResult ?? { rows: [], total: 0 },
    updateHeader: async (_o: string, _i: string, patch: any) => void calls.push(`header:${patch.status ?? ""}`),
    replaceLines: async () => void calls.push("replaceLines"),
    deleteById: async () => void calls.push("delete"),
    loadDelivery: async () => ({
      row: {
        id: "d1",
        status: opts.status ?? "POSTED",
        deliveryDate: opts.deliveryDate ?? "2026-12-01",
        partyId: "p1",
        currency: "EGP",
        stockMovementId: "m1",
      },
      lines,
    }),
    quantities: async () => new Map([["dl1", opts.quantities ?? { delivered: "10", returned: "0" }]]),
    findLocation: async (_o: string, id: string) =>
      id === "loc-bad" ? { id, warehouseId: "wh9", isStockable: false } : { id, warehouseId: "wh2", isStockable: true },
    movementLines: async () => opts.moves ?? [],
    batchNumbers: async () => new Map([["b1", "B-1"]]),
    // One allocation per movement line of the line's item, or a single batchless allocation when it has none.
    allocationsByDeliveryLine: async () => {
      if (opts.allocations) return opts.allocations
      const out = new Map<string, { id: string; batchId: string | null; quantity: string }[]>()
      for (const l of lines) {
        const moved = (opts.moves ?? []).filter((m) => m.itemId === l.itemId)
        out.set(
          l.id,
          moved.length > 0
            ? moved.map((m, i) => ({ id: `alloc-${l.id}-${i + 1}`, batchId: m.batchId, quantity: m.quantity }))
            : [{ id: `alloc-${l.id}`, batchId: null, quantity: l.baseQuantity }]
        )
      }
      return out
    },
    returnedByAllocation: async () => new Map(Object.entries(opts.returnedByAllocation ?? {})),
  }
  const svc = createSalesReturnService({
    repository: repo,
    permissions: {
      check: async (_subject: unknown, key: string) =>
        key === "read:inventory-costing" ? (opts.costVisible ?? true) : (opts.canDo ?? true),
    },
    activityLog: { record: async (e: any) => void calls.push(`audit:${e.action}`) },
  })
  return { svc, calls, lines }
}

const lineInput = (over: Partial<any> = {}) => ({
  salesDeliveryLineId: "dl1",
  stockMovementLineId: "alloc-dl1",
  quantity: "2",
  condition: "RESTOCK" as const,
  reasonCode: "DEFECTIVE" as const,
  ...over,
})

describe("formatSalesReturnNumber (R39)", () => {
  it("pads to six digits with the SR- prefix", () => {
    expect(formatSalesReturnNumber(1)).toBe("SR-000001")
    expect(formatSalesReturnNumber(1234567)).toBe("SR-1234567")
  })
})

describe("attributeIssuedBatches", () => {
  it("gives a line split across batches both batches with what each issued", () => {
    const got = attributeIssuedBatches(
      [{ id: "dl1", lineNo: 1, baseQuantity: "10" }],
      [
        { lineNo: 1, itemId: "i1", batchId: "b1", quantity: "4" },
        { lineNo: 2, itemId: "i1", batchId: "b2", quantity: "3" },
        { lineNo: 3, itemId: "i1", batchId: null, quantity: "3" },
      ]
    )
    expect(got.get("dl1")).toEqual([
      { batchId: "b1", issuedBaseQty: "4" },
      { batchId: "b2", issuedBaseQty: "3" },
    ])
  })

  it("walks several delivery lines in order", () => {
    const got = attributeIssuedBatches(
      [
        { id: "dl1", lineNo: 1, baseQuantity: "4" },
        { id: "dl2", lineNo: 2, baseQuantity: "6" },
      ],
      [
        { lineNo: 1, itemId: "i1", batchId: "b1", quantity: "4" },
        { lineNo: 2, itemId: "i2", batchId: "b2", quantity: "6" },
      ]
    )
    expect(got.get("dl1")).toEqual([{ batchId: "b1", issuedBaseQty: "4" }])
    expect(got.get("dl2")).toEqual([{ batchId: "b2", issuedBaseQty: "6" }])
  })

  it("gives an untracked line no batches", () => {
    const got = attributeIssuedBatches(
      [{ id: "dl1", lineNo: 1, baseQuantity: "5" }],
      [{ lineNo: 1, itemId: "i1", batchId: null, quantity: "5" }]
    )
    expect(got.get("dl1")).toEqual([])
  })
})

describe("create (R1 to R11)", () => {
  it("creates a draft with the delivery's location as the restock destination", async () => {
    const { svc, calls } = build({})
    const res = await svc.create(ACTOR, ORG, { salesDeliveryId: "d1", returnDate: "2026-12-05", lines: [lineInput()] } as any)
    expect(res.success).toBe(true)
    expect(calls).toContain("insert:SR-000001:1")
    expect(calls).toContain("audit:sales_return.created")
  })

  it("rejects a delivery that is not posted", async () => {
    const { svc } = build({ status: "DRAFT" })
    const res = await svc.create(ACTOR, ORG, { salesDeliveryId: "d1", returnDate: "2026-12-05", lines: [lineInput()] } as any)
    expect(res).toMatchObject({ success: false, error: "SALES_RETURN_DELIVERY_NOT_POSTED" })
  })

  it("rejects a return date before the delivery date", async () => {
    const { svc } = build({})
    const res = await svc.create(ACTOR, ORG, { salesDeliveryId: "d1", returnDate: "2026-11-01", lines: [lineInput()] } as any)
    expect(res).toMatchObject({ success: false, error: "SALES_RETURN_DATE_BEFORE_DELIVERY" })
  })

  it("rejects a line that is not on the delivery", async () => {
    const { svc } = build({})
    const res = await svc.create(ACTOR, ORG, {
      salesDeliveryId: "d1",
      returnDate: "2026-12-05",
      lines: [lineInput({ salesDeliveryLineId: "other" })],
    } as any)
    expect(res).toMatchObject({ success: false, error: "SALES_RETURN_LINE_NOT_ON_DELIVERY" })
  })

  it("rejects more than what is returnable, counting posted returns (R4)", async () => {
    const { svc } = build({ quantities: { delivered: "10", returned: "8" } })
    const res = await svc.create(ACTOR, ORG, { salesDeliveryId: "d1", returnDate: "2026-12-05", lines: [lineInput({ quantity: "3" })] } as any)
    expect(res).toMatchObject({ success: false, error: "SALES_RETURN_EXCEEDS_RETURNABLE" })
  })

  it("accepts exactly what is left", async () => {
    const { svc } = build({ quantities: { delivered: "10", returned: "8" } })
    const res = await svc.create(ACTOR, ORG, { salesDeliveryId: "d1", returnDate: "2026-12-05", lines: [lineInput({ quantity: "2" })] } as any)
    expect(res.success).toBe(true)
  })

  it("rejects the same line, batch and condition twice", async () => {
    const { svc } = build({})
    const res = await svc.create(ACTOR, ORG, {
      salesDeliveryId: "d1",
      returnDate: "2026-12-05",
      lines: [lineInput(), lineInput()],
    } as any)
    expect(res).toMatchObject({ success: false, error: "SALES_RETURN_DUPLICATE_LINES" })
  })

  it("refuses an allocation that is not on the delivery line (Q8)", async () => {
    const { svc } = build({ moves: [{ lineNo: 1, itemId: "i1", batchId: "b1", quantity: "10" }] })
    const res = await svc.create(ACTOR, ORG, {
      salesDeliveryId: "d1",
      returnDate: "2026-12-05",
      lines: [lineInput({ stockMovementLineId: "alloc-dl1-9" })],
    } as any)
    expect(res).toMatchObject({ success: false, error: "SALES_RETURN_ALLOCATION_NOT_ON_DELIVERY" })
  })

  it("refuses a delivery that has no allocation to give back, instead of guessing (Q8)", async () => {
    const { svc } = build({ allocations: new Map() })
    const res = await svc.create(ACTOR, ORG, { salesDeliveryId: "d1", returnDate: "2026-12-05", lines: [lineInput()] } as any)
    expect(res).toMatchObject({ success: false, error: "SALES_RETURN_ALLOCATION_UNAVAILABLE" })
  })

  it("takes the batch from the allocation and refuses a caller's batch that disagrees", async () => {
    const { svc } = build({ moves: [{ lineNo: 1, itemId: "i1", batchId: "b1", quantity: "10" }] })
    const wrong = await svc.create(ACTOR, ORG, {
      salesDeliveryId: "d1",
      returnDate: "2026-12-05",
      lines: [lineInput({ stockMovementLineId: "alloc-dl1-1", batchId: "b9" })],
    } as any)
    expect(wrong).toMatchObject({ success: false, error: "SALES_RETURN_BATCH_NOT_ON_DELIVERY" })
    const ok = await svc.create(ACTOR, ORG, {
      salesDeliveryId: "d1",
      returnDate: "2026-12-05",
      lines: [lineInput({ stockMovementLineId: "alloc-dl1-1", batchId: "b1" })],
    } as any)
    expect(ok.success).toBe(true)
  })

  it("caps a line by what is left on its own allocation (Q8)", async () => {
    const { svc } = build({
      moves: [
        { lineNo: 1, itemId: "i1", batchId: "b1", quantity: "3" },
        { lineNo: 2, itemId: "i1", batchId: "b2", quantity: "7" },
      ],
      returnedByAllocation: { "alloc-dl1-1": "2" },
    })
    // One unit is left on the first slice, and the delivery line still has plenty overall.
    const over = await svc.create(ACTOR, ORG, {
      salesDeliveryId: "d1",
      returnDate: "2026-12-05",
      lines: [lineInput({ stockMovementLineId: "alloc-dl1-1", quantity: "2" })],
    } as any)
    expect(over).toMatchObject({ success: false, error: "SALES_RETURN_EXCEEDS_ALLOCATION" })
    const ok = await svc.create(ACTOR, ORG, {
      salesDeliveryId: "d1",
      returnDate: "2026-12-05",
      lines: [lineInput({ stockMovementLineId: "alloc-dl1-1", quantity: "1" })],
    } as any)
    expect(ok.success).toBe(true)
  })

  it("rejects a restock destination that is not stockable (R9)", async () => {
    const { svc } = build({})
    const res = await svc.create(ACTOR, ORG, {
      salesDeliveryId: "d1",
      returnDate: "2026-12-05",
      lines: [lineInput({ locationId: "loc-bad" })],
    } as any)
    expect(res).toMatchObject({ success: false, error: "SALES_RETURN_LOCATION_INVALID" })
  })

  it("denies without the create permission", async () => {
    const { svc } = build({ canDo: false })
    const res = await svc.create(ACTOR, ORG, { salesDeliveryId: "d1", returnDate: "2026-12-05", lines: [lineInput()] } as any)
    expect(res).toMatchObject({ success: false, error: "ROLE_PERMISSION_DENIED" })
  })
})

describe("update and delete", () => {
  it("edits a draft and replaces its lines", async () => {
    const { svc, calls } = build({})
    const res = await svc.update(ACTOR, ORG, "r1", { notes: "box was opened", lines: [lineInput({ quantity: "1" })] } as any)
    expect(res.success).toBe(true)
    expect(calls).toContain("replaceLines")
    expect(calls).toContain("audit:sales_return.updated")
  })

  it("refuses to edit a posted return", async () => {
    const { svc } = build({})
    const repoPosted: any = { findAggregate: async () => ({ row: { status: "POSTED", salesDeliveryId: "d1" }, lines: [] }) }
    const svcPosted = createSalesReturnService({
      repository: { ...(repoPosted as any) } as any,
      permissions: { check: async () => true },
      activityLog: { record: async () => undefined },
    })
    const res = await svcPosted.update(ACTOR, ORG, "r1", { notes: "x" } as any)
    expect(res).toMatchObject({ success: false, error: "SALES_RETURN_NOT_EDITABLE" })
  })

  it("deletes a draft", async () => {
    const { svc, calls } = build({})
    const res = await svc.delete(ACTOR, ORG, "r1")
    expect(res.success).toBe(true)
    expect(calls).toContain("delete")
  })
})

describe("returnable", () => {
  it("reports delivered, returned and what is left, with the batches issued", async () => {
    const { svc } = build({
      quantities: { delivered: "10", returned: "4" },
      moves: [
        { lineNo: 1, itemId: "i1", batchId: "b1", quantity: "6" },
        { lineNo: 2, itemId: "i1", batchId: null, quantity: "4" },
      ],
    })
    const res: any = await svc.returnable(ACTOR, ORG, "d1")
    expect(res.success).toBe(true)
    expect(res.data.lines[0]).toMatchObject({
      deliveredBaseQty: "10",
      returnedBaseQty: "4",
      returnableBaseQty: "6",
      defaultWarehouseId: "wh1",
      defaultLocationId: "loc1",
      batches: [{ batchId: "b1", batchNumber: "B-1", issuedBaseQty: "6" }],
    })
  })

  it("answers the page it was asked for with the total that matched, not the page size", async () => {
    const { svc } = build({
      listResult: {
        rows: [
          {
            row: {
              id: "r2",
              number: "SR-000002",
              status: "POSTED",
              salesDeliveryId: "d1",
              salesDeliveryNumber: "SD-000004",
              partyId: "p1",
              returnDate: "2026-12-04",
              currency: "EGP",
              createdAt: new Date(),
              updatedAt: new Date(),
            },
            lines: [],
          },
        ],
        total: 137,
      },
    })
    const res: any = await svc.list(ACTOR, ORG, { page: 3, pageSize: 50 })
    expect(res.success).toBe(true)
    expect(res.data).toMatchObject({ page: 3, pageSize: 50, total: 137 })
    expect(res.data.items).toHaveLength(1)
  })

  it("refuses a delivery that is not posted", async () => {
    const { svc } = build({ status: "DRAFT" })
    const res = await svc.returnable(ACTOR, ORG, "d1")
    expect(res).toMatchObject({ success: false, error: "SALES_RETURN_DELIVERY_NOT_POSTED" })
  })
})

describe("cost visibility (SPEC R38, AC17)", () => {
  const detail = () => ({
    returnDetail: {
      lines: [
        {
          id: "l1",
          salesReturnId: "r1",
          lineNo: 1,
          salesDeliveryLineId: "dl1",
          itemId: "i1",
          unitId: "u1",
          baseUnitFactorSnapshot: "1",
          quantity: "4",
          baseQuantity: "4",
          condition: "RESTOCK",
          reasonCode: "DEFECTIVE",
          costAmount: 400,
        },
      ],
    },
  })

  it("shows the inherited cost to a caller who may read inventory costing", async () => {
    const { svc } = build({ ...detail(), costVisible: true })
    const res: any = await svc.get(ACTOR, ORG, "r1")
    expect(res.success).toBe(true)
    expect(res.data.lines[0].costAmount).toBe("400")
  })

  it("omits the cost fields, rather than zeroing them, without that key", async () => {
    const { svc } = build({ ...detail(), costVisible: false })
    const res: any = await svc.get(ACTOR, ORG, "r1")
    expect(res.success).toBe(true)
    // Absent, not "0": a hidden cost must not read as a real zero.
    expect(res.data).not.toHaveProperty("totalCost")
    expect(res.data.lines[0]).not.toHaveProperty("costAmount")
    // Everything else still comes back.
    expect(res.data.number).toBe("SR-000001")
    expect(res.data.lines[0]).toMatchObject({ quantity: "4", condition: "RESTOCK" })
  })
})

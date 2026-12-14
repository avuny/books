import { randomUUID } from "node:crypto"
import {
  SALES_RETURN_AUDIT_EVENTS,
  SALES_RETURN_NUMBER_PAD,
  SALES_RETURN_SOURCE_TYPE,
  SALES_RETURN_NUMBER_PREFIX,
  SalesReturnErrorCode as Err,
  RoleErrorCode,
  addQty,
  allocationPortions,
  cmpQty,
  fitsReturnable,
  isPositiveQty,
  mulQty,
  returnableBaseQty,
  storedQty,
  salesReturnTranslationsEn,
  type ActivityLogAction,
  type CreateSalesReturnInput,
  type ReturnableDeliveryLinesResponse,
  type ReverseSalesReturnInput,
  type SalesReturnDto,
  type SalesReturnLineInput,
  type SalesReturnListResponse,
  type UpdateSalesReturnInput,
} from "@avuny/contracts"
import type { SalesDeliveryLine, Tx } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import { toSalesReturnDto } from "./sales-return.mapper.js"
import { SALES_RETURN_PERMISSIONS as P } from "./sales-return.permissions.js"
import type {
  Code,
  IssuedMovementLine,
  NewReturnLine,
  SalesReturnListFilter,
  SalesReturnServiceDeps,
} from "./sales-return.types.js"

const message = (code: Err) => salesReturnTranslationsEn.errors[code]
const failWith = (code: Err) => fail({ error: code, msg: message(code) })

/** Thrown inside the posting transaction to roll it back with the return's own error code. */
class PostingAbort extends Error {
  constructor(readonly code: Err) {
    super(code)
  }
}

export const formatSalesReturnNumber = (seq: number) =>
  `${SALES_RETURN_NUMBER_PREFIX}${String(seq).padStart(SALES_RETURN_NUMBER_PAD, "0")}`

/** A batch the delivery issued from, with the base quantity it carried out. */
export interface IssuedBatch {
  batchId: string
  issuedBaseQty: string
}

/**
 * Which batches a delivery line was issued from.
 *
 * The delivery posting writes one stock movement line per consumed slice (one per batch) plus one for any
 * unreserved remainder, in delivery line order, and the movement line numbers follow that order. The link
 * itself is not stored (SPEC 9.4 check 1, open decision Q8), so this walks both lists in line order and
 * attributes each movement line to the delivery line whose quantity it covers. A line split by FEFO
 * therefore comes back with several batches, and a line issued without a batch comes back with none.
 */
export function attributeIssuedBatches(
  deliveryLines: readonly { id: string; lineNo: number; itemId: string; baseQuantity: string }[],
  movementLines: readonly IssuedMovementLine[]
): Map<string, IssuedBatch[]> {
  const out = new Map<string, IssuedBatch[]>()
  const lines = [...deliveryLines].sort((a, b) => a.lineNo - b.lineNo)
  const moves = [...movementLines].sort((a, b) => a.lineNo - b.lineNo)
  // One walk per item, not one walk for the whole delivery (#825). A movement line belongs to exactly
  // one item, so walking a single cursor across several items let item B's movement line be consumed
  // as part of item A's slice and attributed B's batch to A.
  const movesByItem = new Map<string, IssuedMovementLine[]>()
  for (const move of moves) {
    const list = movesByItem.get(move.itemId) ?? []
    list.push(move)
    movesByItem.set(move.itemId, list)
  }
  const cursors = new Map<string, number>()
  for (const line of lines) {
    const pool = movesByItem.get(line.itemId) ?? []
    let cursor = cursors.get(line.itemId) ?? 0
    const batches: IssuedBatch[] = []
    let covered = "0"
    while (cmpQty(covered, line.baseQuantity) < 0 && cursor < pool.length) {
      const move = pool[cursor++]!
      if (move.batchId) {
        const existing = batches.find((b) => b.batchId === move.batchId)
        if (existing) existing.issuedBaseQty = addQty(existing.issuedBaseQty, move.quantity)
        else batches.push({ batchId: move.batchId, issuedBaseQty: move.quantity })
      }
      covered = addQty(covered, move.quantity)
    }
    cursors.set(line.itemId, cursor)
    out.set(line.id, batches)
  }
  return out
}

export function createSalesReturnService(deps: SalesReturnServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: (typeof P)[keyof typeof P], orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, { resourceId: orgId, orgId })

  const forbidden = () =>
    fail({ error: RoleErrorCode.ROLE_PERMISSION_DENIED, msg: "You do not have permission to perform this action" })

  const audit = (orgId: string, actorId: string, action: string, resourceId: string, metadata?: Record<string, unknown>) =>
    deps.activityLog.record({ orgId, actorId, action: action as ActivityLogAction, resourceId, metadata })

  /**
   * Cost visibility (SPEC R38, AC17): the inherited cost is only for a caller who may read inventory
   * costing. Asked once per request, not once per line.
   */
  const showsCost = (actorId: string, orgId: string) => can(actorId, P.COST_READ, orgId)

  const loadDto = async (
    orgId: string,
    id: string,
    includeCost: boolean,
    tx?: Tx
  ): Promise<Result<SalesReturnDto, Code>> => {
    const detail = await repo.findDetail(orgId, id, tx)
    if (!detail) return failWith(Err.SALES_RETURN_NOT_FOUND)
    return ok({ data: toSalesReturnDto(detail.row, detail.lines, includeCost) })
  }

  /**
   * Turns the typed lines into rows. The item, unit and base factor come from the delivery line, never from the
   * caller (R2, R3). A restock line without a destination takes the delivery line's own location (R9); a write off
   * line has none (R10). The quantity cap (R4) is checked here as information and again at post under a lock.
   */
  const buildLines = async (
    orgId: string,
    deliveryLines: readonly SalesDeliveryLine[],
    inputs: readonly SalesReturnLineInput[],
    returnedByLine: Map<string, { delivered: string; returned: string }>,
    allocationsByLine: Map<string, { id: string; batchId: string | null; quantity: string }[]>,
    returnedByAllocation: Map<string, string>
  ): Promise<Result<NewReturnLine[], Code>> => {
    if (inputs.length === 0) return failWith(Err.SALES_RETURN_NO_LINES)
    const seen = new Set<string>()
    const built: NewReturnLine[] = []
    for (const [i, input] of inputs.entries()) {
      const dl = deliveryLines.find((l) => l.id === input.salesDeliveryLineId)
      if (!dl) return failWith(Err.SALES_RETURN_LINE_NOT_ON_DELIVERY)
      if (!isPositiveQty(input.quantity)) return failWith(Err.SALES_RETURN_QUANTITY_NOT_POSITIVE)
      // A line gives back a specific outbound allocation: one movement line of the delivery, which is one
      // batch slice (Q8, R6). A delivery posted before allocation tracking has none, and the line is refused
      // rather than attributed by position. The batch is the allocation's, never the caller's claim.
      const allocations = allocationsByLine.get(dl.id) ?? []
      if (allocations.length === 0) return failWith(Err.SALES_RETURN_ALLOCATION_UNAVAILABLE)
      const allocation = allocations.find((a) => a.id === input.stockMovementLineId)
      if (!allocation) return failWith(Err.SALES_RETURN_ALLOCATION_NOT_ON_DELIVERY)
      if (input.batchId && allocation.batchId && input.batchId !== allocation.batchId) {
        return failWith(Err.SALES_RETURN_BATCH_NOT_ON_DELIVERY)
      }

      const key = `${dl.id}:${allocation.id}:${input.condition}`
      if (seen.has(key)) return failWith(Err.SALES_RETURN_DUPLICATE_LINES)
      seen.add(key)

      const baseQuantity = mulQty(input.quantity, dl.baseUnitFactorSnapshot)
      const alreadyOnAllocation = returnedByAllocation.get(allocation.id) ?? "0"
      if (!fitsReturnable(addQty(baseQuantity, alreadyOnAllocation), allocation.quantity)) {
        return failWith(Err.SALES_RETURN_EXCEEDS_ALLOCATION)
      }
      const q = returnedByLine.get(dl.id) ?? { delivered: dl.baseQuantity, returned: "0" }
      if (!fitsReturnable(addQty(baseQuantity, q.returned), q.delivered)) return failWith(Err.SALES_RETURN_EXCEEDS_RETURNABLE)

      let warehouseId: string | null = null
      let locationId: string | null = null
      if (input.condition === "RESTOCK") {
        if (input.locationId) {
          const location = await repo.findLocation(orgId, input.locationId)
          if (!location || !location.isStockable) return failWith(Err.SALES_RETURN_LOCATION_INVALID)
          if (input.warehouseId && input.warehouseId !== location.warehouseId) return failWith(Err.SALES_RETURN_LOCATION_INVALID)
          warehouseId = location.warehouseId
          locationId = location.id
        } else {
          warehouseId = dl.warehouseId
          locationId = dl.locationId
        }
      }

      built.push({
        lineNo: i + 1,
        salesDeliveryLineId: dl.id,
        itemId: dl.itemId,
        unitId: dl.unitId,
        baseUnitFactorSnapshot: dl.baseUnitFactorSnapshot,
        quantity: input.quantity,
        baseQuantity,
        stockMovementLineId: allocation.id,
        batchId: allocation.batchId,
        condition: input.condition,
        reasonCode: input.reasonCode,
        reasonText: input.reasonText ?? null,
        warehouseId,
        locationId,
        costAmount: 0,
        costEntryId: null,
      })
    }
    return ok({ data: built })
  }

  /**
   * The outbound allocations of the delivery's lines, and what is already returned against each one by POSTED
   * returns. This is what a return line names, so it is read on every create and update.
   */
  const allocationMaps = async (
    orgId: string,
    delivery: { lines: readonly SalesDeliveryLine[] },
    excludeReturnId: string | null
  ) => {
    const byLine = await repo.allocationsByDeliveryLine(orgId, delivery.lines.map((l) => l.id))
    const ids = [...byLine.values()].flat().map((a) => a.id)
    const returned = await repo.returnedByAllocation(orgId, ids, excludeReturnId)
    return { byLine, returned }
  }

  /**
   * The batches each delivery line was issued from, by the positional walk the delivery posting used. Kept for
   * the returnable view's display field only: a return line now names an allocation, so nothing that writes
   * depends on this walk.
   */
  const issuedBatchesByLine = async (orgId: string, delivery: { row: { stockMovementId: string | null }; lines: readonly SalesDeliveryLine[] }) => {
    const moves = delivery.row.stockMovementId ? await repo.movementLines(orgId, delivery.row.stockMovementId) : []
    const attributed = attributeIssuedBatches(
      delivery.lines.map((l) => ({ id: l.id, lineNo: l.lineNo, itemId: l.itemId, baseQuantity: l.baseQuantity })),
      moves
    )
    return new Map([...attributed.entries()].map(([lineId, batches]) => [lineId, new Set(batches.map((b) => b.batchId))]))
  }

  return {
    async create(actorId: string, orgId: string, input: CreateSalesReturnInput): Promise<Result<SalesReturnDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden()
      const delivery = await repo.loadDelivery(orgId, input.salesDeliveryId, { lock: false })
      if (!delivery) return failWith(Err.SALES_RETURN_DELIVERY_NOT_FOUND)
      if (delivery.row.status !== "POSTED") return failWith(Err.SALES_RETURN_DELIVERY_NOT_POSTED)
      if (input.returnDate < delivery.row.deliveryDate) return failWith(Err.SALES_RETURN_DATE_BEFORE_DELIVERY)
      if (input.lines.length === 0) return failWith(Err.SALES_RETURN_NO_LINES)

      const quantities = await repo.quantities(orgId, delivery.lines.map((l) => l.id), null)
      const allocations = await allocationMaps(orgId, delivery, null)
      const built = await buildLines(orgId, delivery.lines, input.lines, quantities, allocations.byLine, allocations.returned)
      if (!built.success) return built

      let createdId: string | null = null
      for (let attempt = 0; attempt < 5 && !createdId; attempt++) {
        const inserted = await repo.insertAggregate(
          orgId,
          {
            number: formatSalesReturnNumber((await repo.maxNumberSuffix(orgId)) + 1),
            salesDeliveryId: delivery.row.id,
            partyId: delivery.row.partyId,
            customerNameSnapshot: null,
            returnDate: input.returnDate,
            notes: input.notes ?? null,
            currency: delivery.row.currency,
            totalCostAmount: 0,
            status: "DRAFT",
            writeOffSourceId: randomUUID(),
            createdBy: actorId,
          },
          built.data
        )
        if (inserted.ok) createdId = inserted.row.id
      }
      if (!createdId) return failWith(Err.SALES_RETURN_NUMBER_TAKEN)
      await audit(orgId, actorId, SALES_RETURN_AUDIT_EVENTS.CREATED, createdId)
      return loadDto(orgId, createdId, await showsCost(actorId, orgId))
    },

    /**
     * DRAFT -> POSTED, atomically (SPEC 8, R8 to R25): the restocked goods come back through a `sale_return`
     * movement, each line at the value it left with - one new cost layer per allocation it gives back, pointing
     * at the layer that value came from - and the cost is journaled back out of cost of goods sold. A write-off
     * line posts its own entry and moves no stock. Nothing here posts revenue, tax or a receivable: that is the
     * credit note's job (R22).
     *
     * The allocation caps and the cost are re-read under the delivery lock, so two returns of the same delivery
     * cannot both pass the cap.
     */
    async post(actorId: string, orgId: string, id: string): Promise<Result<SalesReturnDto, Code>> {
      if (!(await can(actorId, P.POST, orgId))) return forbidden()

      try {
        await repo.transaction(async (tx) => {
          const current = await repo.findAggregate(orgId, id, tx, { lock: true })
          if (!current) throw new PostingAbort(Err.SALES_RETURN_NOT_FOUND)
          if (current.row.status === "POSTED") throw new PostingAbort(Err.SALES_RETURN_ALREADY_POSTED)
          if (current.row.status !== "DRAFT") throw new PostingAbort(Err.SALES_RETURN_NOT_POSTED)
          if (current.lines.length === 0) throw new PostingAbort(Err.SALES_RETURN_NO_LINES)

          const delivery = await repo.loadDelivery(orgId, current.row.salesDeliveryId, { lock: true }, tx)
          if (!delivery) throw new PostingAbort(Err.SALES_RETURN_DELIVERY_NOT_FOUND)
          if (delivery.row.status !== "POSTED") throw new PostingAbort(Err.SALES_RETURN_DELIVERY_NOT_POSTED)

          const allocationIds = current.lines
            .map((l) => l.stockMovementLineId)
            .filter((v): v is string => Boolean(v))
          const allocations = await repo.allocationCosts(orgId, allocationIds, tx)
          const returnedByAllocation = await repo.returnedByAllocation(orgId, allocationIds, id, tx)
          const returnedByLine = await repo.quantities(orgId, delivery.lines.map((l) => l.id), id, tx)

          // The caps (R4, and the allocation cap of Q8) and the inherited cost (R13, R31), under the lock.
          const portionsByLine = new Map<string, { costLayerId: string; qty: string; valueMinor: bigint }[]>()
          const costByLine = new Map<string, number>()
          for (const line of current.lines) {
            const allocation = line.stockMovementLineId ? allocations.get(line.stockMovementLineId) : undefined
            if (!allocation) throw new PostingAbort(Err.SALES_RETURN_ALLOCATION_UNAVAILABLE)
            if (allocation.batchId !== line.batchId) throw new PostingAbort(Err.SALES_RETURN_BATCH_NOT_ON_DELIVERY)

            const alreadyOnAllocation = returnedByAllocation.get(allocation.id) ?? "0"
            if (!fitsReturnable(addQty(line.baseQuantity, alreadyOnAllocation), allocation.quantity)) {
              throw new PostingAbort(Err.SALES_RETURN_EXCEEDS_ALLOCATION)
            }
            const deliveredLine = delivery.lines.find((l) => l.id === line.salesDeliveryLineId)
            const q = returnedByLine.get(line.salesDeliveryLineId) ?? { delivered: deliveredLine?.baseQuantity ?? "0", returned: "0" }
            if (!fitsReturnable(addQty(line.baseQuantity, q.returned), q.delivered)) {
              throw new PostingAbort(Err.SALES_RETURN_EXCEEDS_RETURNABLE)
            }

            const portions = allocationPortions({
              movementQty: allocation.quantity,
              allocations: allocation.allocations,
              alreadyReturnedQty: alreadyOnAllocation,
              returnedQty: line.baseQuantity,
            })
            if (!portions) throw new PostingAbort(Err.SALES_RETURN_COST_UNAVAILABLE)
            portionsByLine.set(line.id, portions)
            costByLine.set(line.id, Number(portions.reduce((sum, p) => sum + p.valueMinor, 0n)))
          }

          // Restocked goods come back through one movement, one line per return line, each naming it.
          const restock = current.lines.filter((l) => l.condition === "RESTOCK")
          let stockMovementId: string | null = null
          if (restock.length > 0) {
            const moved = await deps.stockMovement.post(
              actorId,
              orgId,
              {
                type: "sale_return",
                sourceType: SALES_RETURN_SOURCE_TYPE,
                sourceId: current.row.id,
                sourceRef: current.row.number,
                currency: current.row.currency,
                lines: restock.map((l) => ({
                  itemId: l.itemId,
                  batchId: l.batchId ?? undefined,
                  toLocationId: l.locationId as string,
                  quantity: l.baseQuantity,
                  sourceLineId: l.id,
                })),
              },
              tx
            )
            if (!moved.success) throw new PostingAbort(Err.SALES_RETURN_POSTING_FAILED)
            stockMovementId = moved.data.id
            const posted = [...moved.data.lines].sort((a, b) => a.lineNo - b.lineNo)
            if (posted.length !== restock.length) throw new PostingAbort(Err.SALES_RETURN_POSTING_FAILED)
            for (const [i, line] of restock.entries()) {
              const movementLine = posted[i]!
              for (const portion of portionsByLine.get(line.id) ?? []) {
                await deps.costing.createLayer(
                  {
                    orgId,
                    itemId: line.itemId,
                    batchId: line.batchId,
                    movementLineId: movementLine.id,
                    qty: portion.qty,
                    valueMinor: Number(portion.valueMinor),
                    originCostLayerId: portion.costLayerId,
                    currency: current.row.currency,
                    receivedAt: new Date(`${current.row.returnDate}T00:00:00.000Z`),
                  },
                  tx
                )
              }
            }
          }

          const costOf = (condition: "RESTOCK" | "WRITE_OFF") =>
            current.lines.filter((l) => l.condition === condition).reduce((sum, l) => sum + (costByLine.get(l.id) ?? 0), 0)
          const restockCost = costOf("RESTOCK")
          const writeOffCost = costOf("WRITE_OFF")

          // R21, R23, R24: one entry per condition, and the write-off one uses its own source id because a
          // journal source is unique per (source type, source id).
          let journalEntryId: string | null = null
          if (restockCost > 0) {
            const journal = await deps.accounting.postBusinessEvent(
              actorId,
              orgId,
              {
                event: "sale_return_inventory",
                costMinor: String(restockCost),
                condition: "restock",
                sourceId: current.row.id,
                sourceRef: current.row.number,
                date: current.row.returnDate,
              },
              tx
            )
            if (!journal.success) throw new PostingAbort(Err.SALES_RETURN_POSTING_FAILED)
            journalEntryId = journal.data.id
          }
          let writeOffJournalEntryId: string | null = null
          if (writeOffCost > 0) {
            const journal = await deps.accounting.postBusinessEvent(
              actorId,
              orgId,
              {
                event: "sale_return_inventory",
                costMinor: String(writeOffCost),
                condition: "write_off",
                sourceId: current.row.writeOffSourceId,
                sourceRef: current.row.number,
                date: current.row.returnDate,
              },
              tx
            )
            if (!journal.success) throw new PostingAbort(Err.SALES_RETURN_POSTING_FAILED)
            writeOffJournalEntryId = journal.data.id
          }

          for (const line of current.lines) {
            await repo.setLineCost(orgId, line.id, costByLine.get(line.id) ?? 0, tx)
          }
          await repo.updateHeader(
            orgId,
            id,
            {
              status: "POSTED",
              postedAt: new Date(),
              postedBy: actorId,
              stockMovementId,
              journalEntryId,
              writeOffJournalEntryId,
              totalCostAmount: restockCost + writeOffCost,
            },
            tx
          )
        })
      } catch (err) {
        if (err instanceof PostingAbort) return failWith(err.code)
        return failWith(Err.SALES_RETURN_POSTING_FAILED)
      }
      await audit(orgId, actorId, SALES_RETURN_AUDIT_EVENTS.POSTED, id)
      return loadDto(orgId, id, await showsCost(actorId, orgId))
    },

    /**
     * POSTED -> REVERSED, atomically (R25 to R29): the restocked goods go back out through a reversing movement,
     * the layers the return created are taken out again, both cost entries are reversed and the returnable
     * quantity of the delivery lines goes back up. A return whose stock was used later cannot be reversed (R28):
     * the user corrects with an adjustment or a new sale. A return with a live credit note cannot be reversed
     * until the note is (R27).
     */
    async reverse(
      actorId: string,
      orgId: string,
      id: string,
      input: ReverseSalesReturnInput
    ): Promise<Result<SalesReturnDto, Code>> {
      if (!(await can(actorId, P.REVERSE, orgId))) return forbidden()

      try {
        await repo.transaction(async (tx) => {
          const current = await repo.findAggregate(orgId, id, tx, { lock: true })
          if (!current) throw new PostingAbort(Err.SALES_RETURN_NOT_FOUND)
          if (current.row.status !== "POSTED") throw new PostingAbort(Err.SALES_RETURN_NOT_POSTED)
          if (await repo.hasLiveCreditNote(orgId, id, tx)) throw new PostingAbort(Err.SALES_RETURN_HAS_CREDIT_NOTES)

          if (current.row.stockMovementId) {
            const original = await repo.movementLines(orgId, current.row.stockMovementId, tx)
            const reversed = await deps.stockMovement.reverse(
              actorId,
              orgId,
              current.row.stockMovementId,
              { note: `Reversal of ${current.row.number}` },
              tx
            )
            if (!reversed.success) throw new PostingAbort(Err.SALES_RETURN_POSTING_FAILED)

            const back = [...reversed.data.lines].sort((a, b) => a.lineNo - b.lineNo)
            const layers = await repo.layersOfMovementLines(
              orgId,
              original.map((l) => l.id),
              tx
            )
            for (const [i, line] of original.entries()) {
              const reversalLine = back[i]
              if (!reversalLine) throw new PostingAbort(Err.SALES_RETURN_POSTING_FAILED)
              for (const layer of layers.get(line.id) ?? []) {
                if (cmpQty(layer.remainingQty, layer.receivedQty) !== 0) {
                  throw new PostingAbort(Err.SALES_RETURN_REVERSE_BLOCKED_STOCK_USED)
                }
                await deps.costing.consumeLayer(
                  {
                    orgId,
                    costLayerId: layer.id,
                    reversalLineId: reversalLine.id,
                    qty: layer.remainingQty,
                    value: layer.remainingValue,
                  },
                  tx
                )
              }
            }
          }

          for (const entryId of [current.row.journalEntryId, current.row.writeOffJournalEntryId]) {
            if (!entryId) continue
            const journal = await deps.accounting.reverseJournalEntry(
              actorId,
              orgId,
              entryId,
              { description: `Reversal of ${current.row.number}` },
              tx
            )
            if (!journal.success) throw new PostingAbort(Err.SALES_RETURN_POSTING_FAILED)
          }

          await repo.updateHeader(
            orgId,
            id,
            { status: "REVERSED", reversedAt: new Date(), reversedBy: actorId, reverseReason: input.reason },
            tx
          )
        })
      } catch (err) {
        if (err instanceof PostingAbort) return failWith(err.code)
        return failWith(Err.SALES_RETURN_POSTING_FAILED)
      }
      await audit(orgId, actorId, SALES_RETURN_AUDIT_EVENTS.REVERSED, id)
      return loadDto(orgId, id, await showsCost(actorId, orgId))
    },

    async list(actorId: string, orgId: string, filter: SalesReturnListFilter): Promise<Result<SalesReturnListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const includeCost = await showsCost(actorId, orgId)
      const { rows, total } = await repo.list(orgId, filter)
      return ok({
        data: {
          items: rows.map((r) => toSalesReturnDto(r.row, r.lines, includeCost)),
          page: filter.page,
          pageSize: filter.pageSize,
          total,
        },
      })
    },

    async get(actorId: string, orgId: string, id: string): Promise<Result<SalesReturnDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      return loadDto(orgId, id, await showsCost(actorId, orgId))
    },

    async update(actorId: string, orgId: string, id: string, input: UpdateSalesReturnInput): Promise<Result<SalesReturnDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden()
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.SALES_RETURN_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(Err.SALES_RETURN_NOT_EDITABLE)
      const delivery = await repo.loadDelivery(orgId, current.row.salesDeliveryId, { lock: false })
      if (!delivery) return failWith(Err.SALES_RETURN_DELIVERY_NOT_FOUND)
      if (input.returnDate && input.returnDate < delivery.row.deliveryDate) return failWith(Err.SALES_RETURN_DATE_BEFORE_DELIVERY)

      let newLines: NewReturnLine[] | null = null
      if (input.lines) {
        const quantities = await repo.quantities(orgId, delivery.lines.map((l) => l.id), id)
        const allocations = await allocationMaps(orgId, delivery, id)
        const built = await buildLines(orgId, delivery.lines, input.lines, quantities, allocations.byLine, allocations.returned)
        if (!built.success) return built
        newLines = built.data
      }
      const patch: Parameters<typeof repo.updateHeader>[2] = {}
      if (input.returnDate) patch.returnDate = input.returnDate
      if (input.notes !== undefined) patch.notes = input.notes
      await repo.transaction(async (tx) => {
        if (Object.keys(patch).length > 0) await repo.updateHeader(orgId, id, patch, tx)
        if (newLines) await repo.replaceLines(orgId, id, newLines, tx)
      })
      await audit(orgId, actorId, SALES_RETURN_AUDIT_EVENTS.UPDATED, id)
      return loadDto(orgId, id, await showsCost(actorId, orgId))
    },

    async delete(actorId: string, orgId: string, id: string): Promise<Result<{ id: string }, Code>> {
      if (!(await can(actorId, P.DELETE, orgId))) return forbidden()
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.SALES_RETURN_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(Err.SALES_RETURN_NOT_DELETABLE)
      await repo.deleteById(orgId, id)
      await audit(orgId, actorId, SALES_RETURN_AUDIT_EVENTS.DELETED, id)
      return ok({ data: { id } })
    },

    /**
     * What each delivery line can still be returned against (R4), with the batches the delivery issued from
     * and the delivery line's own location as the default destination (R9). Informational: post checks the
     * caps again under a row lock.
     */
    async returnable(actorId: string, orgId: string, deliveryId: string): Promise<Result<ReturnableDeliveryLinesResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const delivery = await repo.loadDelivery(orgId, deliveryId, { lock: false })
      if (!delivery) return failWith(Err.SALES_RETURN_DELIVERY_NOT_FOUND)
      if (delivery.row.status !== "POSTED") return failWith(Err.SALES_RETURN_DELIVERY_NOT_POSTED)

      const quantities = await repo.quantities(orgId, delivery.lines.map((l) => l.id), null)
      const moves = delivery.row.stockMovementId ? await repo.movementLines(orgId, delivery.row.stockMovementId) : []
      const batchesByLine = attributeIssuedBatches(
        delivery.lines.map((l) => ({ id: l.id, lineNo: l.lineNo, itemId: l.itemId, baseQuantity: l.baseQuantity })),
        moves
      )
      const batchIds = [...batchesByLine.values()].flat().map((b) => b.batchId)
      const numbers = await repo.batchNumbers(orgId, batchIds)
      const allocationsByLine = await repo.allocationsByDeliveryLine(orgId, delivery.lines.map((l) => l.id))
      const returnedByAllocation = await repo.returnedByAllocation(
        orgId,
        [...allocationsByLine.values()].flat().map((a) => a.id)
      )

      const lines = delivery.lines.map((l) => {
        const q = quantities.get(l.id) ?? { delivered: l.baseQuantity, returned: "0" }
        return {
          salesDeliveryLineId: l.id,
          lineNo: l.lineNo,
          itemId: l.itemId,
          unitId: l.unitId,
          baseUnitFactor: l.baseUnitFactorSnapshot,
          deliveredBaseQty: storedQty(q.delivered),
          returnedBaseQty: storedQty(q.returned),
          returnableBaseQty: storedQty(returnableBaseQty(q.delivered, q.returned)),
          defaultWarehouseId: l.warehouseId,
          defaultLocationId: l.locationId,
          batches: (batchesByLine.get(l.id) ?? []).map((b) => ({
            batchId: b.batchId,
            batchNumber: numbers.get(b.batchId) ?? null,
            issuedBaseQty: storedQty(b.issuedBaseQty),
          })),
          // What a return line names (Q8): one row per movement line, with what is left on that slice.
          allocations: (allocationsByLine.get(l.id) ?? []).map((a) => {
            const returnedHere = returnedByAllocation.get(a.id) ?? "0"
            return {
              stockMovementLineId: a.id,
              batchId: a.batchId,
              batchNumber: a.batchId ? (numbers.get(a.batchId) ?? null) : null,
              issuedBaseQty: storedQty(a.quantity),
              returnedBaseQty: storedQty(returnedHere),
              returnableBaseQty: storedQty(returnableBaseQty(a.quantity, returnedHere)),
            }
          }),
        }
      })
      return ok({ data: { lines } })
    },
  }
}

export type SalesReturnService = ReturnType<typeof createSalesReturnService>

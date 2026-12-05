import { randomUUID } from "node:crypto"
import {
  SALES_RETURN_AUDIT_EVENTS,
  SALES_RETURN_NUMBER_PAD,
  SALES_RETURN_NUMBER_PREFIX,
  SalesReturnErrorCode as Err,
  RoleErrorCode,
  addQty,
  cmpQty,
  fitsReturnable,
  isPositiveQty,
  mulQty,
  returnableBaseQty,
  salesReturnTranslationsEn,
  type ActivityLogAction,
  type CreateSalesReturnInput,
  type ReturnableDeliveryLinesResponse,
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

/** "4.000000" and "4" are the same quantity; the DTO reports the trimmed form everywhere. */
const trimQty = (qty: string) => addQty(qty, "0")
const failWith = (code: Err) => fail({ error: code, msg: message(code) })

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
  deliveryLines: readonly { id: string; lineNo: number; baseQuantity: string; itemId?: string }[],
  movementLines: readonly IssuedMovementLine[]
): Map<string, IssuedBatch[]> {
  const out = new Map<string, IssuedBatch[]>()
  const lines = [...deliveryLines].sort((a, b) => a.lineNo - b.lineNo)
  const moves = [...movementLines].sort((a, b) => a.lineNo - b.lineNo)
  let cursor = 0
  for (const line of lines) {
    const batches: IssuedBatch[] = []
    let covered = "0"
    while (cmpQty(covered, line.baseQuantity) < 0 && cursor < moves.length) {
      // A movement line for another item can never belong to this delivery line. Skipping it stops the walk
      // drifting onto a neighbour's slice and inventing a batch for an item that has none.
      if (line.itemId && moves[cursor]!.itemId !== line.itemId) {
        cursor++
        continue
      }
      const move = moves[cursor++]!
      if (move.batchId) {
        const existing = batches.find((b) => b.batchId === move.batchId)
        if (existing) existing.issuedBaseQty = addQty(existing.issuedBaseQty, move.quantity)
        else batches.push({ batchId: move.batchId, issuedBaseQty: move.quantity })
      }
      covered = addQty(covered, move.quantity)
    }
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
    issuedByLine: Map<string, Set<string>>,
    trackedByItem: Map<string, boolean>
  ): Promise<Result<NewReturnLine[], Code>> => {
    if (inputs.length === 0) return failWith(Err.SALES_RETURN_NO_LINES)
    const seen = new Set<string>()
    const built: NewReturnLine[] = []
    for (const [i, input] of inputs.entries()) {
      const dl = deliveryLines.find((l) => l.id === input.salesDeliveryLineId)
      if (!dl) return failWith(Err.SALES_RETURN_LINE_NOT_ON_DELIVERY)
      if (!isPositiveQty(input.quantity)) return failWith(Err.SALES_RETURN_QUANTITY_NOT_POSITIVE)
      const key = `${dl.id}:${input.batchId ?? ""}:${input.condition}`
      if (seen.has(key)) return failWith(Err.SALES_RETURN_DUPLICATE_LINES)
      seen.add(key)

      // Whether a batch is required is the item's own property (R6), not something the movement walk decides.
      // A batch tracked line names a batch the delivery issued from and cannot invent one; an untracked line
      // names none. The per batch cap is a post time check; here the batch only has to be one this line was
      // issued from.
      const issued = issuedByLine.get(dl.id) ?? new Set<string>()
      const tracked = trackedByItem.get(dl.itemId) ?? false
      if (tracked) {
        if (!input.batchId) return failWith(Err.SALES_RETURN_BATCH_NOT_ON_DELIVERY)
        if (!issued.has(input.batchId)) return failWith(Err.SALES_RETURN_BATCH_NOT_ON_DELIVERY)
      } else if (input.batchId) {
        return failWith(Err.SALES_RETURN_BATCH_NOT_ON_DELIVERY)
      }

      const baseQuantity = mulQty(input.quantity, dl.baseUnitFactorSnapshot)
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
        batchId: input.batchId ?? null,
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

  /** The batches each delivery line was issued from, by the positional walk the delivery posting used. */
  const issuedBatchesByLine = async (orgId: string, delivery: { row: { stockMovementId: string | null }; lines: readonly SalesDeliveryLine[] }) => {
    const moves = delivery.row.stockMovementId ? await repo.movementLines(orgId, delivery.row.stockMovementId) : []
    const attributed = attributeIssuedBatches(
      delivery.lines.map((l) => ({ id: l.id, lineNo: l.lineNo, baseQuantity: l.baseQuantity, itemId: l.itemId })),
      moves
    )
    // TEMPORARY DIAGNOSTIC (Bot-001's request on #819): remove before merge.
    console.log(
      "[sales-return dump] " +
        JSON.stringify({
          deliveryId: delivery.row.id,
          lines: delivery.lines.map((l) => ({ id: l.id, lineNo: l.lineNo, itemId: l.itemId, baseQuantity: l.baseQuantity })),
          moves,
          attributed: [...attributed.entries()].map(([lineId, batches]) => ({ lineId, batches })),
        })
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
      const built = await buildLines(
        orgId,
        delivery.lines,
        input.lines,
        quantities,
        await issuedBatchesByLine(orgId, delivery),
        await repo.itemBatchTracking(orgId, delivery.lines.map((l) => l.itemId))
      )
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
        const built = await buildLines(
          orgId,
          delivery.lines,
          input.lines,
          quantities,
          await issuedBatchesByLine(orgId, delivery),
          await repo.itemBatchTracking(orgId, delivery.lines.map((l) => l.itemId))
        )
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
        delivery.lines.map((l) => ({ id: l.id, lineNo: l.lineNo, baseQuantity: l.baseQuantity })),
        moves
      )
      const batchIds = [...batchesByLine.values()].flat().map((b) => b.batchId)
      const numbers = await repo.batchNumbers(orgId, batchIds)

      const lines = delivery.lines.map((l) => {
        const q = quantities.get(l.id) ?? { delivered: l.baseQuantity, returned: "0" }
        // The database keeps six decimals and the contract's arithmetic trims them, so the three quantities in
        // one object would otherwise disagree ("4.000000" delivered against "4" returnable). One shape, trimmed.
        return {
          salesDeliveryLineId: l.id,
          lineNo: l.lineNo,
          itemId: l.itemId,
          unitId: l.unitId,
          baseUnitFactor: l.baseUnitFactorSnapshot,
          deliveredBaseQty: trimQty(q.delivered),
          returnedBaseQty: trimQty(q.returned),
          returnableBaseQty: returnableBaseQty(q.delivered, q.returned),
          defaultWarehouseId: l.warehouseId,
          defaultLocationId: l.locationId,
          batches: (batchesByLine.get(l.id) ?? []).map((b) => ({
            batchId: b.batchId,
            batchNumber: numbers.get(b.batchId) ?? null,
            issuedBaseQty: trimQty(b.issuedBaseQty),
          })),
        }
      })
      return ok({ data: { lines } })
    },
  }
}

export type SalesReturnService = ReturnType<typeof createSalesReturnService>

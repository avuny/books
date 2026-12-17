import {
  ActivityLogAction,
  CreateInventoryAdjustmentInput,
  InventoryAdjustmentDto,
  InventoryAdjustmentErrorCode as Err,
  InventoryAdjustmentListItemDto,
  InventoryAdjustmentOffsetListQuery,
  InventoryAdjustmentOffsetListResponse,
  InventoryAdjustmentReasonDto,
  OptionListQuery,
  OptionListResponse,
  StockSnapshotDto,
  StockSnapshotQuery,
  UpdateInventoryAdjustmentInput,
  inventoryAdjustmentTranslationsEn,
  RoleErrorCode,
} from "@avuny/contracts"
import type { Tx } from "@avuny/db"
import { fail, ok, toCursorPage, type Result } from "@avuny/utils"
import { config } from "../../index.js"
import { isModuleEnabled } from "../../module-gate.js"
import { batchRequirement } from "./inventory-adjustment.batch.rules.js"
import {
  toInventoryAdjustmentDto,
  toInventoryAdjustmentListItemDto,
  toInventoryAdjustmentReasonDto,
} from "./inventory-adjustment.mapper.js"
import { INVENTORY_ADJUSTMENT_PERMISSIONS as P } from "./inventory-adjustment.permissions.js"
import type {
  Code,
  InventoryAdjustmentServiceDeps,
} from "./inventory-adjustment.types.js"

/* ---------- Decimal String Math Helpers ---------- */

type Parsed = { n: bigint; scale: number }

const parse = (s: string): Parsed => {
  const negative = s.startsWith("-")
  const [int = "0", frac = ""] = (negative ? s.slice(1) : s).split(".")
  const n = BigInt(int + frac)
  return { n: negative ? -n : n, scale: frac.length }
}

const align = (a: Parsed, b: Parsed) => {
  const scale = Math.max(a.scale, b.scale)
  const lift = (p: Parsed) => p.n * 10n ** BigInt(scale - p.scale)
  return { x: lift(a), y: lift(b), scale }
}

const format = (n: bigint, scale: number): string => {
  const negative = n < 0n
  const absN = negative ? -n : n
  const digits = absN.toString().padStart(scale + 1, "0")
  let body = scale === 0 ? digits : `${digits.slice(0, -scale)}.${digits.slice(-scale)}`
  if (body.includes(".")) {
    body = body.replace(/0+$/, "").replace(/\.$/, "")
  }
  return negative && body !== "0" ? `-${body}` : body
}

export const compareDecimal = (a: string, b: string): -1 | 0 | 1 => {
  const { x, y } = align(parse(a), parse(b))
  return x < y ? -1 : x > y ? 1 : 0
}

export const subtractDecimal = (a: string, b: string): string => {
  const { x, y, scale } = align(parse(a), parse(b))
  return format(x - y, scale)
}

export const negateDecimal = (a: string): string => {
  const p = parse(a)
  return format(-p.n, p.scale)
}

export const absDecimal = (a: string): string => {
  const p = parse(a)
  const absN = p.n < 0n ? -p.n : p.n
  return format(absN, p.scale)
}

export const multiplyDecimal = (a: string, b: string): string => {
  const pa = parse(a)
  const pb = parse(b)
  return format(pa.n * pb.n, pa.scale + pb.scale)
}

export const divideDecimal = (a: string, b: string, precision = 6): string => {
  const pa = parse(a)
  const pb = parse(b)
  if (pb.n === 0n) throw new Error("Division by zero")
  const extraScale = precision + pb.scale - pa.scale
  const scaledNum =
    extraScale >= 0
      ? pa.n * 10n ** BigInt(extraScale)
      : pa.n / 10n ** BigInt(-extraScale)
  return format(scaledNum / pb.n, precision)
}

const message = (code: Err) => inventoryAdjustmentTranslationsEn.errors[code]

export function createInventoryAdjustmentService(deps: InventoryAdjustmentServiceDeps) {
  const repo = deps.repository
  // `API_MODULE_GATE=off` means the deployment does not gate modules at all (test and e2e servers run that
  // way), so every module counts as on. `item.service.ts` reads the same switch for the item flag (#1618).
  const batchModuleEnabled =
    deps.batchModuleEnabled ??
    ((orgId: string) =>
      config.API_MODULE_GATE === "off" ? true : isModuleEnabled(orgId, "inventory_advanced"))

  const can = (actorId: string, action: string, orgId: string, resourceId = orgId) =>
    deps.permissions.check({ userId: actorId }, action as any, { resourceId, orgId })

  const forbidden = () =>
    fail({
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
      msg: "You do not have permission to perform this action",
    })

  const audit = (
    orgId: string,
    actorId: string,
    action: ActivityLogAction,
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => deps.activityLog.record({ orgId, actorId, action, resourceId, metadata })

  const makeSnapshotToken = (systemQuantityBase: string) =>
    `${systemQuantityBase}:${Date.now()}`

  /**
   * Cost columns of one line. The line is a CONFIRMED_PROPOSAL only when the user kept the proposal
   * the server would give right now; any other typed cost is USER (SPEC R4, R5). Never a silent fill.
   */
  const costFields = async (
    orgId: string,
    line: {
      itemId: string
      locationId: string
      unitCost?: string | null
      zeroCostReason?: string | null
      proposedUnitCost?: string | null
    },
    tx: Tx
  ) => {
    const unitCost = line.unitCost ?? null
    const isZero = unitCost !== null && Number(unitCost) === 0
    let proposed: string | null = null
    if (unitCost !== null && !isZero && line.proposedUnitCost) {
      const current = await deps.inventoryCosting.proposeUnitCost(orgId, line.itemId, line.locationId, tx)
      if (current !== null && current === line.proposedUnitCost && current === unitCost) proposed = current
    }
    return {
      unitCost,
      costSource: unitCost === null ? null : proposed ? ("CONFIRMED_PROPOSAL" as const) : ("USER" as const),
      isZeroCost: isZero,
      zeroCostReason: isZero ? (line.zeroCostReason ?? null) : null,
      proposedUnitCost: proposed,
    }
  }

  return {
    async create(
      actorId: string,
      orgId: string,
      input: CreateInventoryAdjustmentInput
    ): Promise<Result<InventoryAdjustmentDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden()

      if (input.lines.length === 0) {
        return fail({ error: Err.INVENTORY_ADJUSTMENT_NO_LINES, msg: message(Err.INVENTORY_ADJUSTMENT_NO_LINES) })
      }

      // Check duplicate dimensions
      const dimensionKeys = new Set<string>()
      for (const line of input.lines) {
        const key = `${line.itemId}:${line.locationId}:${line.batchId ?? ""}`
        if (dimensionKeys.has(key)) {
          return fail({
            error: Err.INVENTORY_ADJUSTMENT_DUPLICATE_LINES,
            msg: message(Err.INVENTORY_ADJUSTMENT_DUPLICATE_LINES),
          })
        }
        dimensionKeys.add(key)
      }

      // Read once per request, outside the transaction: the batch requirement follows the module that makes
      // batches exist, so it does not belong inside the per-line loop (#1618).
      const batchModuleOn = await batchModuleEnabled(orgId)

      const outcome = await repo.transaction(async (tx) => {
        // 1. Validate reason
        const reason = await repo.findReason(orgId, input.reasonId, tx)
        if (!reason) {
          return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_REASON_NOT_FOUND }
        }
        if (!reason.isActive) {
          return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_REASON_INACTIVE }
        }

        // 2. Validate lines
        const validatedLines = []
        for (const line of input.lines) {
          const locCheck = await deps.warehouseLocation.validateLocation(
            orgId,
            input.warehouseId,
            line.locationId,
            tx
          )
          if (!locCheck.ok) {
            const errMap = {
              warehouse_not_found: Err.INVENTORY_ADJUSTMENT_WAREHOUSE_NOT_FOUND,
              warehouse_not_physical: Err.INVENTORY_ADJUSTMENT_WAREHOUSE_NOT_PHYSICAL,
              location_not_found: Err.INVENTORY_ADJUSTMENT_LOCATION_NOT_FOUND,
              location_not_in_warehouse: Err.INVENTORY_ADJUSTMENT_LOCATION_NOT_IN_WAREHOUSE,
              location_not_stockable: Err.INVENTORY_ADJUSTMENT_LOCATION_NOT_STOCKABLE,
              location_blocked: Err.INVENTORY_ADJUSTMENT_LOCATION_BLOCKED,
            } as const
            return { ok: false as const, error: errMap[locCheck.reason] }
          }

          const itemCheck = await deps.itemConversion.resolveUnitConversion(
            orgId,
            line.itemId,
            line.unitId,
            tx
          )
          if (!itemCheck.ok) {
            const errMap = {
              item_not_found: Err.INVENTORY_ADJUSTMENT_ITEM_NOT_FOUND,
              item_inactive: Err.INVENTORY_ADJUSTMENT_ITEM_INACTIVE,
              item_not_stocked: Err.INVENTORY_ADJUSTMENT_ITEM_NOT_STOCKED,
              unit_not_in_collection: Err.INVENTORY_ADJUSTMENT_UNIT_NOT_IN_COLLECTION,
            } as const
            return { ok: false as const, error: errMap[itemCheck.reason] }
          }

          const batchCheckResult = batchRequirement(
            itemCheck.isBatchTracked,
            line.batchId,
            batchModuleOn
          )
          if (!batchCheckResult.ok) {
            return { ok: false as const, error: batchCheckResult.error }
          }
          if (batchCheckResult.required) {
            return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_BATCH_REQUIRED }
          }

          if (line.batchId) {
            const batchCheck = await deps.batch.validateBatch(orgId, line.itemId, line.batchId, tx)
            if (!batchCheck.ok) {
              return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_BATCH_NOT_FOUND }
            }
          }

          // Compute base quantities
          const currentStock = await repo.findCurrentStock(
            orgId,
            line.itemId,
            line.locationId,
            line.batchId,
            tx
          )
          const systemQuantityBase = currentStock.onHandQty
          const countedQuantityBase = multiplyDecimal(line.countedQuantity, itemCheck.factor)
          const quantityDeltaBase = subtractDecimal(countedQuantityBase, systemQuantityBase)

          validatedLines.push({
            lineNo: validatedLines.length + 1,
            itemId: line.itemId,
            locationId: line.locationId,
            unitId: line.unitId,
            batchId: line.batchId ?? null,
            countedQuantity: line.countedQuantity,
            baseUnitId: itemCheck.baseUnitId,
            systemQuantityBase,
            countedQuantityBase,
            quantityDeltaBase,
            snapshotToken: line.snapshotToken || makeSnapshotToken(systemQuantityBase),
            notes: line.notes ?? null,
            baseUnitFactorSnapshot: itemCheck.factor,
            factorSource: itemCheck.factorSource,
            factorFromUnitId: itemCheck.derivedFrom?.fromUnitId ?? null,
            factorToUnitId: itemCheck.derivedFrom?.toUnitId ?? null,
            ...(await costFields(orgId, line, tx)),
          })
        }

        const docNumber = await repo.nextDocumentNumber(orgId, tx)
        const inserted = await repo.insertAggregate(
          orgId,
          {
            number: docNumber,
            referenceNumber: input.referenceNumber ?? null,
            date: input.date,
            warehouseId: input.warehouseId,
            reasonId: input.reasonId,
            description: input.description ?? null,
            status: "DRAFT",
            createdBy: actorId,
          },
          validatedLines,
          tx
        )

        if (!inserted.ok) {
          return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_NUMBER_TAKEN }
        }

        const detail = await repo.findDetail(orgId, inserted.row.id, tx)
        return {
          ok: true as const,
          value: detail
            ? toInventoryAdjustmentDto(detail.row, detail.lines)
            : toInventoryAdjustmentDto(inserted.row, inserted.lines),
        }
      })

      if (!outcome.ok) return fail({ error: outcome.error, msg: message(outcome.error) })
      await audit(orgId, actorId, "inventory_adjustment.created" as any, outcome.value.id)
      return ok({ data: outcome.value, msg: "Inventory adjustment created successfully" })
    },

    async update(
      actorId: string,
      orgId: string,
      id: string,
      input: UpdateInventoryAdjustmentInput
    ): Promise<Result<InventoryAdjustmentDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId, id))) return forbidden()

      const batchModuleOn = await batchModuleEnabled(orgId)

      const outcome = await repo.transaction(async (tx) => {
        const current = await repo.findAggregate(orgId, id, tx, { forUpdate: true })
        if (!current) return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_NOT_FOUND }
        if (current.row.status !== "DRAFT") {
          return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_NOT_EDITABLE }
        }

        const warehouseId = input.warehouseId ?? current.row.warehouseId
        const reasonId = input.reasonId ?? current.row.reasonId

        if (input.reasonId) {
          const reason = await repo.findReason(orgId, reasonId, tx)
          if (!reason) return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_REASON_NOT_FOUND }
          if (!reason.isActive) return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_REASON_INACTIVE }
        }

        let newLines = current.lines
        if (input.lines) {
          const dimensionKeys = new Set<string>()
          for (const line of input.lines) {
            const key = `${line.itemId}:${line.locationId}:${line.batchId ?? ""}`
            if (dimensionKeys.has(key)) {
              return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_DUPLICATE_LINES }
            }
            dimensionKeys.add(key)
          }

          const validatedLines = []
          for (const line of input.lines) {
            const locCheck = await deps.warehouseLocation.validateLocation(
              orgId,
              warehouseId,
              line.locationId,
              tx
            )
            if (!locCheck.ok) {
              const errMap = {
                warehouse_not_found: Err.INVENTORY_ADJUSTMENT_WAREHOUSE_NOT_FOUND,
                warehouse_not_physical: Err.INVENTORY_ADJUSTMENT_WAREHOUSE_NOT_PHYSICAL,
                location_not_found: Err.INVENTORY_ADJUSTMENT_LOCATION_NOT_FOUND,
                location_not_in_warehouse: Err.INVENTORY_ADJUSTMENT_LOCATION_NOT_IN_WAREHOUSE,
                location_not_stockable: Err.INVENTORY_ADJUSTMENT_LOCATION_NOT_STOCKABLE,
                location_blocked: Err.INVENTORY_ADJUSTMENT_LOCATION_BLOCKED,
              } as const
              return { ok: false as const, error: errMap[locCheck.reason] }
            }

            const itemCheck = await deps.itemConversion.resolveUnitConversion(
              orgId,
              line.itemId,
              line.unitId,
              tx
            )
            if (!itemCheck.ok) {
              const errMap = {
                item_not_found: Err.INVENTORY_ADJUSTMENT_ITEM_NOT_FOUND,
                item_inactive: Err.INVENTORY_ADJUSTMENT_ITEM_INACTIVE,
                item_not_stocked: Err.INVENTORY_ADJUSTMENT_ITEM_NOT_STOCKED,
                unit_not_in_collection: Err.INVENTORY_ADJUSTMENT_UNIT_NOT_IN_COLLECTION,
              } as const
              return { ok: false as const, error: errMap[itemCheck.reason] }
            }

            const batchCheckResult = batchRequirement(
              itemCheck.isBatchTracked,
              line.batchId,
              batchModuleOn
            )
            if (!batchCheckResult.ok) {
              return { ok: false as const, error: batchCheckResult.error }
            }
            if (batchCheckResult.required) {
              return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_BATCH_REQUIRED }
            }

            if (line.batchId) {
              const batchCheck = await deps.batch.validateBatch(orgId, line.itemId, line.batchId, tx)
              if (!batchCheck.ok) {
                return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_BATCH_NOT_FOUND }
              }
            }

            const currentStock = await repo.findCurrentStock(
              orgId,
              line.itemId,
              line.locationId,
              line.batchId,
              tx
            )
            const systemQuantityBase = currentStock.onHandQty
            const countedQuantityBase = multiplyDecimal(line.countedQuantity, itemCheck.factor)
            const quantityDeltaBase = subtractDecimal(countedQuantityBase, systemQuantityBase)

            validatedLines.push({
              lineNo: validatedLines.length + 1,
              itemId: line.itemId,
              locationId: line.locationId,
              unitId: line.unitId,
              batchId: line.batchId ?? null,
              countedQuantity: line.countedQuantity,
              baseUnitId: itemCheck.baseUnitId,
              systemQuantityBase,
              countedQuantityBase,
              quantityDeltaBase,
              snapshotToken: line.snapshotToken || makeSnapshotToken(systemQuantityBase),
              notes: line.notes ?? null,
              baseUnitFactorSnapshot: itemCheck.factor,
              factorSource: itemCheck.factorSource,
              factorFromUnitId: itemCheck.derivedFrom?.fromUnitId ?? null,
              factorToUnitId: itemCheck.derivedFrom?.toUnitId ?? null,
              ...(await costFields(orgId, line, tx)),
            })
          }

          newLines = await repo.replaceLines(orgId, id, validatedLines, tx)
        }

        const patch: Record<string, unknown> = {}
        if (input.referenceNumber !== undefined) patch.referenceNumber = input.referenceNumber
        if (input.date !== undefined) patch.date = input.date
        if (input.warehouseId !== undefined) patch.warehouseId = input.warehouseId
        if (input.reasonId !== undefined) patch.reasonId = input.reasonId
        if (input.description !== undefined) patch.description = input.description

        const updated = await repo.updateAggregate(orgId, id, patch, tx)
        if (!updated) return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_NOT_FOUND }

        const detail = await repo.findDetail(orgId, id, tx)
        return {
          ok: true as const,
          value: detail
            ? toInventoryAdjustmentDto(detail.row, detail.lines)
            : toInventoryAdjustmentDto(updated, newLines),
        }
      })

      if (!outcome.ok) return fail({ error: outcome.error, msg: message(outcome.error) })
      await audit(orgId, actorId, "inventory_adjustment.updated" as any, id)
      return ok({ data: outcome.value, msg: "Inventory adjustment updated successfully" })
    },

    async delete(actorId: string, orgId: string, id: string): Promise<Result<{ id: string }, Code>> {
      if (!(await can(actorId, P.DELETE, orgId, id))) return forbidden()

      const outcome = await repo.transaction(async (tx) => {
        const current = await repo.findAggregate(orgId, id, tx, { forUpdate: true })
        if (!current) return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_NOT_FOUND }
        if (current.row.status !== "DRAFT") {
          return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_NOT_DELETABLE }
        }

        const deleted = await repo.delete(orgId, id, tx)
        if (!deleted.ok) {
          return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_NOT_FOUND }
        }
        return { ok: true as const, value: { id } }
      })

      if (!outcome.ok) return fail({ error: outcome.error, msg: message(outcome.error) })
      await audit(orgId, actorId, "inventory_adjustment.deleted" as any, id)
      return ok({ data: { id }, msg: "Inventory adjustment deleted successfully" })
    },

    async listOptions(
      actorId: string,
      orgId: string,
      query: OptionListQuery
    ): Promise<Result<OptionListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const rows = await repo.listOptions(orgId, {
        search: query.search,
        limit: query.limit + 1,
      })
      const page = toCursorPage(rows, query.limit, (row) => ({ name: row.name, id: row.id }))
      return ok({
        data: {
          items: page.items.map(({ id, name }) => ({ id, name })),
          nextCursor: page.nextCursor,
        },
        msg: "Inventory adjustment options retrieved successfully",
      })
    },

    async list(
      actorId: string,
      orgId: string,
      query: InventoryAdjustmentOffsetListQuery
    ): Promise<Result<InventoryAdjustmentOffsetListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const { rows, total } = await repo.list(orgId, {
        page: query.page,
        pageSize: query.pageSize,
        search: query.search || undefined,
        warehouseId: query.warehouseId,
        reasonId: query.reasonId,
        status: query.status,
        fromDate: query.fromDate,
        toDate: query.toDate,
      })

      return ok({
        data: {
          items: rows.map(({ adjustment, lineCount, warehouseName, warehouseCode, reasonName, reasonCode }) =>
            toInventoryAdjustmentListItemDto(
              { ...adjustment, warehouseName, warehouseCode, reasonName, reasonCode },
              lineCount
            )
          ),
          page: query.page,
          pageSize: query.pageSize,
          total,
        },
        msg: "Inventory adjustments retrieved successfully",
      })
    },

    async get(actorId: string, orgId: string, id: string): Promise<Result<InventoryAdjustmentDto, Code>> {
      if (!(await can(actorId, P.READ, orgId, id))) return forbidden()
      const detail = await repo.findDetail(orgId, id)
      if (!detail) {
        return fail({ error: Err.INVENTORY_ADJUSTMENT_NOT_FOUND, msg: message(Err.INVENTORY_ADJUSTMENT_NOT_FOUND) })
      }
      return ok({
        data: toInventoryAdjustmentDto(detail.row, detail.lines),
        msg: "Inventory adjustment retrieved successfully",
      })
    },

    /* ---------- Domain operations: confirm, cancel, snapshot, reasons ---------- */

    async confirm(actorId: string, orgId: string, id: string): Promise<Result<InventoryAdjustmentDto, Code>> {
      if (!(await can(actorId, P.CONFIRM, orgId, id))) return forbidden()

      // Anything that fails after the stock movement is written throws, so the whole confirm rolls back
      // (a returned failure value would commit the movement without its journal).
      class AbortConfirm extends Error {
        constructor(readonly code: Err, readonly msg?: string) {
          super(String(code))
        }
      }
      const run = () => repo.transaction(async (tx) => {
        const current = await repo.findAggregate(orgId, id, tx, { forUpdate: true })
        if (!current) return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_NOT_FOUND }
        if (current.row.status === "CONFIRMED") {
          return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_ALREADY_CONFIRMED }
        }
        if (current.row.status === "CANCELLED") {
          return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_ALREADY_CANCELLED }
        }
        if (current.lines.length === 0) {
          return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_NO_LINES }
        }

        const reason = await repo.findReason(orgId, current.row.reasonId, tx)
        if (!reason || !reason.isActive) {
          return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_REASON_INACTIVE }
        }

        // Validate lines & stale count protection
        const movementLines = []
        let hasNonZeroDiff = false

        for (const line of current.lines) {
          const currentStock = await repo.findCurrentStock(
            orgId,
            line.itemId,
            line.locationId,
            line.batchId,
            tx
          )

          // Stale count validation: system stock must match snapshot
          if (compareDecimal(currentStock.onHandQty, line.systemQuantityBase) !== 0) {
            return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_STALE_COUNT }
          }

          const delta = line.quantityDeltaBase
          const comp = compareDecimal(delta, "0")

          if (comp !== 0) {
            hasNonZeroDiff = true
            // Check direction compatibility
            if (reason.direction === "INCREASE" && comp < 0) {
              return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_DIRECTION_MISMATCH }
            }
            if (reason.direction === "DECREASE" && comp > 0) {
              return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_DIRECTION_MISMATCH }
            }

            const quantity = absDecimal(delta)

            if (comp > 0) {
              // Gain: toLocation is the warehouse location, from is null (resolved to adjustment system location)
              // A gain needs a cost (SPEC R9). Zero needs a reason (R3). The engine decides the value.
              if (!line.unitCost || (Number(line.unitCost) === 0 && !line.zeroCostReason)) {
                return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_COST_REQUIRED }
              }
              movementLines.push({
                itemId: line.itemId,
                batchId: line.batchId,
                toLocationId: line.locationId,
                quantity,
                cost:
                  line.costSource === "CONFIRMED_PROPOSAL" && line.proposedUnitCost
                    ? {
                        source: "CONFIRMED_PROPOSAL" as const,
                        unitCost: line.unitCost,
                        proposedUnitCost: line.proposedUnitCost,
                      }
                    : {
                        source: "USER" as const,
                        unitCost: line.unitCost,
                        ...(Number(line.unitCost) === 0 ? { zeroCost: { reason: line.zeroCostReason as any } } : {}),
                      },
              })
            } else {
              // Loss: fromLocation is the warehouse location, to is null (resolved to adjustment system location)
              movementLines.push({
                itemId: line.itemId,
                batchId: line.batchId,
                fromLocationId: line.locationId,
                quantity,
              })
            }
          }
        }

        if (!hasNonZeroDiff || movementLines.length === 0) {
          return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_NO_DIFFERENCE }
        }

        // Post stock movement
        const moveResult = await deps.stockMovement.post(
          actorId,
          orgId,
          {
            type: "adjustment",
            sourceType: "inventory_adjustment",
            sourceId: current.row.id,
            sourceRef: current.row.number,
            lines: movementLines,
          },
          tx,
          // Every loss line is costed by the engine (FIFO layers or the WAC pool) and the result carries
          // the costed value of the lines: that is the journal amount (SPEC R38).
          { engineCosted: true }
        )
        if (!moveResult.success) {
          throw new AbortConfirm(moveResult.error as Err, moveResult.msg)
        }

        const movement = moveResult.data

        // Post the accounting journal entry with the engine's value. A mixed adjustment (gains and
        // losses) books the net effect on stock value. No value change (all zero cost): no journal.
        const valueIn = BigInt(movement.costedValueInMinor ?? "0")
        const valueOut = BigInt(movement.costedValueOutMinor ?? "0")
        const net = valueIn - valueOut
        let journalEntryId: string | null = null
        if (net !== 0n) {
          const eventKind = net > 0n ? "value_increase" : reason.code === "DAMAGE" ? "damage" : "shortage"
          const acctResult = await deps.accounting.postBusinessEvent(
            actorId,
            orgId,
            {
              event: "inventory_adjustment",
              kind: eventKind as any,
              sourceId: current.row.id,
              date: current.row.date,
              amountMinor: (net > 0n ? net : -net).toString(),
            },
            tx
          )
          // A failed journal aborts the confirm: no movement without its journal (AC12).
          if (!acctResult.success) {
            throw new AbortConfirm(
              Err.INVENTORY_ADJUSTMENT_JOURNAL_FAILED,
              `The accounting entry could not be posted (${String(acctResult.error)}), so the adjustment was not confirmed`
            )
          }
          journalEntryId = acctResult.data.id
        }

        // Mark CONFIRMED
        const now = new Date()
        const confirmed = await repo.updateAggregate(
          orgId,
          id,
          {
            status: "CONFIRMED",
            confirmedBy: actorId,
            confirmedAt: now,
            stockMovementId: movement.id,
            journalEntryId,
          },
          tx
        )

        if (!confirmed) {
          throw new AbortConfirm(Err.INVENTORY_ADJUSTMENT_NOT_FOUND)
        }

        const detail = await repo.findDetail(orgId, id, tx)
        return {
          ok: true as const,
          value: detail
            ? toInventoryAdjustmentDto(detail.row, detail.lines)
            : toInventoryAdjustmentDto(confirmed, current.lines),
        }
      })
      let outcome: Awaited<ReturnType<typeof run>>
      try {
        outcome = await run()
      } catch (err) {
        if (err instanceof AbortConfirm) return fail({ error: err.code, msg: err.msg ?? message(err.code) })
        throw err
      }

      if (!outcome.ok) return fail({ error: outcome.error, msg: message(outcome.error) })
      await audit(orgId, actorId, "inventory_adjustment.confirmed" as any, id)
      return ok({ data: outcome.value, msg: "Inventory adjustment confirmed successfully" })
    },

    async cancel(actorId: string, orgId: string, id: string): Promise<Result<InventoryAdjustmentDto, Code>> {
      if (!(await can(actorId, P.CANCEL, orgId, id))) return forbidden()

      const outcome = await repo.transaction(async (tx) => {
        const current = await repo.findAggregate(orgId, id, tx, { forUpdate: true })
        if (!current) return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_NOT_FOUND }
        if (current.row.status === "CONFIRMED") {
          return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_CANNOT_CANCEL_CONFIRMED }
        }
        if (current.row.status === "CANCELLED") {
          return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_ALREADY_CANCELLED }
        }

        const cancelled = await repo.updateAggregate(orgId, id, { status: "CANCELLED" }, tx)
        if (!cancelled) return { ok: false as const, error: Err.INVENTORY_ADJUSTMENT_NOT_FOUND }

        const detail = await repo.findDetail(orgId, id, tx)
        return {
          ok: true as const,
          value: detail
            ? toInventoryAdjustmentDto(detail.row, detail.lines)
            : toInventoryAdjustmentDto(cancelled, current.lines),
        }
      })

      if (!outcome.ok) return fail({ error: outcome.error, msg: message(outcome.error) })
      await audit(orgId, actorId, "inventory_adjustment.cancelled" as any, id)
      return ok({ data: outcome.value, msg: "Inventory adjustment cancelled successfully" })
    },

    async getSnapshot(
      actorId: string,
      orgId: string,
      query: StockSnapshotQuery
    ): Promise<Result<StockSnapshotDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()

      const batchModuleOn = await batchModuleEnabled(orgId)

      const locCheck = await deps.warehouseLocation.validateLocation(
        orgId,
        query.warehouseId,
        query.locationId
      )
      if (!locCheck.ok) {
        const errMap = {
          warehouse_not_found: Err.INVENTORY_ADJUSTMENT_WAREHOUSE_NOT_FOUND,
          warehouse_not_physical: Err.INVENTORY_ADJUSTMENT_WAREHOUSE_NOT_PHYSICAL,
          location_not_found: Err.INVENTORY_ADJUSTMENT_LOCATION_NOT_FOUND,
          location_not_in_warehouse: Err.INVENTORY_ADJUSTMENT_LOCATION_NOT_IN_WAREHOUSE,
          location_not_stockable: Err.INVENTORY_ADJUSTMENT_LOCATION_NOT_STOCKABLE,
          location_blocked: Err.INVENTORY_ADJUSTMENT_LOCATION_BLOCKED,
        } as const
        return fail({ error: errMap[locCheck.reason], msg: message(errMap[locCheck.reason]) })
      }

      const itemCheck = await deps.itemConversion.resolveUnitConversion(
        orgId,
        query.itemId,
        query.unitId
      )
      if (!itemCheck.ok) {
        const errMap = {
          item_not_found: Err.INVENTORY_ADJUSTMENT_ITEM_NOT_FOUND,
          item_inactive: Err.INVENTORY_ADJUSTMENT_ITEM_INACTIVE,
          item_not_stocked: Err.INVENTORY_ADJUSTMENT_ITEM_NOT_STOCKED,
          unit_not_in_collection: Err.INVENTORY_ADJUSTMENT_UNIT_NOT_IN_COLLECTION,
        } as const
        return fail({ error: errMap[itemCheck.reason], msg: message(errMap[itemCheck.reason]) })
      }

      // Batch-tracked item with no batch: return the location total with batchRequired set, instead of
      // refusing before reading any stock. Posting still refuses without a batch (create / update keep
      // their BATCH_REQUIRED gate), so nothing can post against the location total. (#994)
      // With the module off no batch can exist here, so nothing is required and a supplied batch is
      // refused rather than accepted and ignored (#1618).
      const batchRule = batchRequirement(itemCheck.isBatchTracked, query.batchId, batchModuleOn)
      if (!batchRule.ok) {
        return fail({ error: batchRule.error, msg: message(batchRule.error) })
      }
      const batchRequired = batchRule.required

      if (query.batchId) {
        const batchCheck = await deps.batch.validateBatch(orgId, query.itemId, query.batchId)
        if (!batchCheck.ok) {
          return fail({ error: Err.INVENTORY_ADJUSTMENT_BATCH_NOT_FOUND, msg: message(Err.INVENTORY_ADJUSTMENT_BATCH_NOT_FOUND) })
        }
      }

      const currentStock = await repo.findCurrentStock(
        orgId,
        query.itemId,
        query.locationId,
        query.batchId
      )
      const systemQuantityBase = currentStock.onHandQty
      const systemQuantitySelectedUnit = divideDecimal(systemQuantityBase, itemCheck.factor)
      const snapshotToken = makeSnapshotToken(systemQuantityBase)

      return ok({
        data: {
          itemId: query.itemId,
          locationId: query.locationId,
          batchId: query.batchId ?? null,
          batchRequired,
          baseUnitId: itemCheck.baseUnitId,
          selectedUnitId: query.unitId,
          conversionFactor: itemCheck.factor,
          systemQuantityBase,
          systemQuantitySelectedUnit,
          snapshotToken,
          proposedUnitCost: await deps.inventoryCosting.proposeUnitCost(
            orgId,
            query.itemId,
            query.locationId
          ),
        },
        msg: "Stock snapshot retrieved successfully",
      })
    },

    async listReasons(
      actorId: string,
      orgId: string
    ): Promise<Result<{ items: InventoryAdjustmentReasonDto[] }, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const reasons = await repo.listReasons(orgId)
      return ok({
        data: {
          items: reasons.map(toInventoryAdjustmentReasonDto),
        },
        msg: "Adjustment reasons retrieved successfully",
      })
    },
  }
}

export type InventoryAdjustmentService = ReturnType<typeof createInventoryAdjustmentService>

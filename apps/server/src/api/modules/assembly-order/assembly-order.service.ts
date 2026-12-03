import {
  ASSEMBLY_MAX_COMPONENT_LINES,
  ASSEMBLY_MAX_COST_LINES,
  ASSEMBLY_MAX_MOVEMENT_LINES,
  defaultAssemblyBatchNumber,
  ASSEMBLY_ORDER_AUDIT_EVENTS,
  AssemblyOrderErrorCode as Err,
  RoleErrorCode,
  assemblyOrderTranslationsEn,
  expectedAssemblyCostLineAmountMinor,
  isAssemblyDateInFuture,
  scaleComponentBaseQty,
  scaleCostLineAmountMinor,
  toScaled6,
  type AssemblyComponentInput,
  type AssemblyCostLineInput,
  type AssemblyOrderDetailDto,
  type AssemblyOrderListRow,
  type AssemblyOrderListQuery,
  type AssemblyOrderListResponse,
  type AssemblyOutputInput,
  type AssemblyPreviewResponse,
  type AssemblyTraceResponse,
  type CreateAssemblyOrderInput,
  type ReverseAssemblyOrderInput,
  type UpdateAssemblyOrderInput,
} from "@avuny/contracts"
import { businessToday, currencyMinorUnitExponent } from "@avuny/contracts/accounting"
import { allocateBatches } from "@avuny/contracts/stock-movement"
import type { ActivityLogAction } from "@avuny/contracts"
import type { Tx } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import { divQty, lineValueMinor, mulQty, priceToMinor } from "../bill-of-materials/bill-of-materials.math.js"
import {
  emptyNames,
  toAssemblyOrderDetailDto,
  toAssemblyOrderListRowDto,
  type Names,
} from "./assembly-order.mapper.js"
import { ASSEMBLY_ORDER_PERMISSIONS as P } from "./assembly-order.permissions.js"
import type {
  AssemblyBomSnapshot,
  AssemblyItemInfo,
  AssemblyOrderAggregate,
  AssemblyOrderServiceDeps,
  Code,
  ComponentValues,
  CostLineValues,
  OrderValues,
  OutputValues,
} from "./assembly-order.types.js"

const messages = assemblyOrderTranslationsEn.errors as Record<string, string>

const message = (code: Err, vars?: Record<string, string>): string => {
  let text = messages[code] ?? code
  for (const [key, value] of Object.entries(vars ?? {})) text = text.replace(`{${key}}`, value)
  return text
}

const failWith = (code: Err, vars?: Record<string, string>) => fail({ error: code, msg: message(code, vars) })

type Resolved<T> = { ok: true; value: T } | { ok: false; code: Err; vars?: Record<string, string> }

const bad = <T>(code: Err, vars?: Record<string, string>): Resolved<T> => ({ ok: false, code, vars })

export function createAssemblyOrderService(deps: AssemblyOrderServiceDeps) {
  const repo = deps.repository
  const now = () => (deps.now ? deps.now() : new Date())

  const can = (actorId: string, action: (typeof P)[keyof typeof P], orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, { resourceId: orgId, orgId })

  const forbidden = () =>
    fail({ error: RoleErrorCode.ROLE_PERMISSION_DENIED, msg: "You do not have permission to perform this action" })

  const audit = (orgId: string, actorId: string, action: string, resourceId: string, metadata?: Record<string, unknown>) =>
    deps.activityLog.record({ orgId, actorId, action: action as ActivityLogAction, resourceId, metadata })

  /** One batched name lookup per response (SPEC section 6: DTOs carry display names). */
  const namesFor = async (orgId: string, agg: AssemblyOrderAggregate, tx?: Tx): Promise<Names> => {
    const ids = <T>(values: (T | null)[]) => [...new Set(values.filter((v): v is T => v !== null))]
    const itemIds = ids([
      ...agg.components.map((c) => c.itemId),
      ...agg.outputs.map((o) => o.itemId),
      ...agg.consumptions.map((c) => c.itemId),
    ])
    const unitIds = ids([...agg.components.map((c) => c.unitId), ...agg.outputs.map((o) => o.unitId)])
    const locationIds = ids([...agg.components.map((c) => c.fromLocationId), ...agg.outputs.map((o) => o.toLocationId)])
    const batchIds = ids([
      ...agg.components.map((c) => c.batchId),
      ...agg.outputs.map((o) => o.resultBatchId),
      ...agg.consumptions.map((c) => c.batchId),
    ])
    const costTypeIds = ids(agg.costLines.map((c) => c.costTypeId))
    return {
      itemNames: await repo.itemNames(orgId, itemIds, tx),
      unitSymbols: await repo.unitSymbols(orgId, unitIds, tx),
      locationNames: await repo.locationNames(orgId, locationIds, tx),
      warehouseNames: await repo.warehouseNames(orgId, [agg.order.warehouseId], tx),
      costTypeNames: await repo.costTypeNames(orgId, costTypeIds, tx),
      batchNumbers: await repo.batchNumbers(orgId, batchIds, tx),
      bomCodes: await repo.bomCodes(orgId, agg.order.bomId ? [agg.order.bomId] : [], tx),
    }
  }

  const detailOf = async (orgId: string, id: string, tx?: Tx): Promise<AssemblyOrderDetailDto | null> => {
    const agg = await repo.findAggregate(orgId, id, tx)
    if (!agg) return null
    const names = await namesFor(orgId, agg, tx)
    return toAssemblyOrderDetailDto(agg.order, agg, names)
  }

  const listRows = async (orgId: string, rows: AssemblyOrderAggregate["order"][]): Promise<AssemblyOrderListRow[]> => {
    const summaries = await repo.outputSummaries(orgId, rows.map((r) => r.id))
    const byOrder = new Map(summaries.map((summary) => [summary.assemblyOrderId, summary]))
    const names: Names = {
      ...emptyNames(),
      warehouseNames: await repo.warehouseNames(orgId, rows.map((r) => r.warehouseId)),
      bomCodes: await repo.bomCodes(orgId, rows.map((r) => r.bomId).filter((v): v is string => v !== null)),
      itemNames: await repo.itemNames(orgId, summaries.map((summary) => summary.itemId)),
    }
    return rows.map((row) => toAssemblyOrderListRowDto(row, byOrder.get(row.id), names))
  }

  /* ---------- validation (R1 to R10, R21, R24) ---------- */

  const checkHeader = async (
    orgId: string,
    header: { warehouseId: string; assemblyDate: string },
    tx?: Tx
  ): Promise<Resolved<{ currency: string; timezone: string }>> => {
    const settings = await deps.orgs.findSettings(orgId, tx)
    if (!settings) throw new Error("Organization settings are missing")
    const warehouse = await deps.locations.findWarehouse(orgId, header.warehouseId, tx)
    if (!warehouse || !warehouse.isActive) return bad(Err.ASSEMBLY_WAREHOUSE_MISMATCH)
    // R24 (Q10): the assembly date is judged in the organization's time zone, never UTC.
    if (isAssemblyDateInFuture(header.assemblyDate, businessToday(settings.timezone, now())))
      return bad(Err.ASSEMBLY_DATE_IN_FUTURE)
    return { ok: true, value: settings }
  }

  const resolveOutput = async (
    orgId: string,
    warehouseId: string,
    output: AssemblyOutputInput,
    tx?: Tx
  ): Promise<Resolved<{ values: OutputValues; baseQty: string; item: AssemblyItemInfo }>> => {
    // R1
    const item = await deps.items.findItem(orgId, output.itemId, tx)
    if (!item || !item.isActive || !item.isInventoryTracked || !item.canAssembled)
      return bad(Err.ASSEMBLY_OUTPUT_ITEM_NOT_ASSEMBLABLE)
    const factor = await deps.items.resolveUnitFactor(orgId, item, output.unitId, tx)
    if (factor === null) return bad(Err.ASSEMBLY_OUTPUT_ITEM_NOT_ASSEMBLABLE)
    // R7
    const location = await deps.locations.findLocation(orgId, output.toLocationId, tx)
    if (
      !location ||
      location.warehouseId !== warehouseId ||
      !location.isActive ||
      !location.isStockable ||
      location.isBlocked
    )
      return bad(Err.ASSEMBLY_WAREHOUSE_MISMATCH)
    const baseQty = mulQty(output.quantity, factor)
    return {
      ok: true,
      value: {
        baseQty,
        item,
        values: {
          lineNo: 1,
          itemId: output.itemId,
          warehouseId,
          toLocationId: output.toLocationId,
          unitId: output.unitId,
          qty: output.quantity,
          conversionFactorSnapshot: factor,
          baseQty,
          batchNumber: output.batchNumber ?? null,
          expiresOn: output.expiresOn ?? null,
        },
      },
    }
  }

  const loadBom = async (
    orgId: string,
    bomId: string | null | undefined,
    outputItemId: string,
    tx?: Tx
  ): Promise<Resolved<AssemblyBomSnapshot | null>> => {
    if (!bomId) return { ok: true, value: null }
    const bom = await deps.boms.findBom(orgId, bomId, tx)
    if (!bom || !bom.isActive) return bad(Err.ASSEMBLY_BOM_NOT_FOUND)
    if (bom.outputItemId !== outputItemId) return bad(Err.ASSEMBLY_BOM_OUTPUT_MISMATCH)
    return { ok: true, value: bom }
  }

  /**
   * R2, R3, R5 to R9. With a BOM the plan comes from the BOM: `planned_base_qty` is the scaled BOM
   * base quantity (never edited afterwards) and a component that omits `quantity` takes the scaled
   * quantity. A provided quantity is the user's edit of the draft and wins for `qty`/`base_qty`.
   */
  const resolveComponents = async (
    orgId: string,
    args: {
      warehouseId: string
      outputItemId: string
      orderOutputBaseQty: string
      bom: AssemblyBomSnapshot | null
      components: readonly AssemblyComponentInput[]
    },
    tx?: Tx
  ): Promise<Resolved<ComponentValues[]>> => {
    if (args.components.length > ASSEMBLY_MAX_COMPONENT_LINES) return bad(Err.ASSEMBLY_TOO_MANY_COMPONENTS)
    const bomLineByItem = new Map((args.bom?.lines ?? []).map((line) => [line.itemId, line]))
    const seen = new Set<string>()
    const values: ComponentValues[] = []

    for (const [index, component] of args.components.entries()) {
      const item = await deps.items.findItem(orgId, component.itemId, tx)
      if (!item || !item.isActive || !item.isInventoryTracked) return bad(Err.ASSEMBLY_COMPONENT_ITEM_INVALID)
      if (component.itemId === args.outputItemId) return bad(Err.ASSEMBLY_OUTPUT_IS_COMPONENT)

      const location = await deps.locations.findLocation(orgId, component.fromLocationId, tx)
      if (
        !location ||
        location.warehouseId !== args.warehouseId ||
        !location.isActive ||
        !location.isStockable ||
        location.isBlocked
      )
        return bad(Err.ASSEMBLY_WAREHOUSE_MISMATCH)

      const dimensionKey = `${component.itemId}|${component.fromLocationId}|${component.batchId ?? ""}`
      if (seen.has(dimensionKey)) return bad(Err.ASSEMBLY_COMPONENT_DUPLICATE)
      seen.add(dimensionKey)

      const factor = await deps.items.resolveUnitFactor(orgId, item, component.unitId, tx)
      if (factor === null) return bad(Err.ASSEMBLY_COMPONENT_ITEM_INVALID)

      const bomLine = bomLineByItem.get(component.itemId)
      const plannedBaseQty =
        bomLine && args.bom
          ? scaleComponentBaseQty({
              bomLineBaseQty: bomLine.baseQty,
              orderOutputBaseQty: args.orderOutputBaseQty,
              bomOutputBaseQty: args.bom.outputBaseQty,
              scrapPercent: bomLine.scrapPercent,
            })
          : null

      const qty = component.quantity ?? (plannedBaseQty === null ? null : divQty(plannedBaseQty, factor))
      if (qty === null) return bad(Err.ASSEMBLY_COMPONENT_ITEM_INVALID)
      const baseQty = component.quantity === undefined && plannedBaseQty !== null ? plannedBaseQty : mulQty(qty, factor)

      values.push({
        lineNo: index + 1,
        itemId: component.itemId,
        warehouseId: args.warehouseId,
        fromLocationId: component.fromLocationId,
        batchId: component.batchId ?? null,
        unitId: component.unitId,
        qty,
        conversionFactorSnapshot: factor,
        baseQty,
        plannedBaseQty,
        bomLineId: bomLine?.id ?? null,
        notes: component.notes ?? null,
      })
    }
    return { ok: true, value: values }
  }

  /** R21, R10: provided lines are used as is; a BOM supplies its own lines scaled to the order. */
  const resolveCostLines = async (
    orgId: string,
    args: {
      bom: AssemblyBomSnapshot | null
      orderOutputBaseQty: string
      costLines: readonly AssemblyCostLineInput[] | undefined
    },
    tx?: Tx
  ): Promise<Resolved<CostLineValues[]>> => {
    const source: AssemblyCostLineInput[] =
      args.costLines !== undefined
        ? [...args.costLines]
        : (args.bom?.costLines ?? []).map((line) => ({
            costTypeId: line.costTypeId,
            description: line.description,
            quantity: line.quantity,
            rateMinor: line.rateMinor === null ? null : String(line.rateMinor),
            amountMinor:
              line.scalesWithQty && args.bom
                ? scaleCostLineAmountMinor({
                    amountMinor: String(line.amountMinor),
                    orderOutputBaseQty: args.orderOutputBaseQty,
                    bomOutputBaseQty: args.bom.outputBaseQty,
                  })
                : String(line.amountMinor),
            scalesWithQty: line.scalesWithQty,
          }))

    if (source.length > ASSEMBLY_MAX_COST_LINES) return bad(Err.ASSEMBLY_TOO_MANY_COST_LINES)
    const values: CostLineValues[] = []
    for (const [index, line] of source.entries()) {
      const costType = await deps.costTypes.findActive(orgId, line.costTypeId, tx)
      if (!costType) return bad(Err.ASSEMBLY_COST_TYPE_INVALID)
      if (line.quantity != null && line.rateMinor != null) {
        const expected = expectedAssemblyCostLineAmountMinor(line.quantity, line.rateMinor)
        if (expected === null || expected !== line.amountMinor) return bad(Err.ASSEMBLY_COST_LINE_AMOUNT_MISMATCH)
      }
      values.push({
        lineNo: index + 1,
        costTypeId: line.costTypeId,
        description: line.description ?? null,
        quantity: line.quantity ?? null,
        rateMinor: line.rateMinor != null ? Number(line.rateMinor) : null,
        amountMinor: Number(line.amountMinor),
        scalesWithQty: line.scalesWithQty ?? false,
      })
    }
    return { ok: true, value: values }
  }

  return {
    async list(actorId: string, orgId: string, query: AssemblyOrderListQuery): Promise<Result<AssemblyOrderListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const { rows, total } = await repo.list(orgId, {
        status: query.status,
        from: query.from,
        to: query.to,
        outputItemId: query.outputItemId,
        warehouseId: query.warehouseId,
        search: query.search,
        offset: query.offset ?? 0,
        limit: Math.min(query.limit ?? 50, 100),
      })
      return ok({ data: { items: await listRows(orgId, rows), total } })
    },

    async get(actorId: string, orgId: string, id: string): Promise<Result<AssemblyOrderDetailDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const detail = await detailOf(orgId, id)
      if (!detail) return failWith(Err.ASSEMBLY_ORDER_NOT_FOUND)
      return ok({ data: detail })
    },

    async create(actorId: string, orgId: string, input: CreateAssemblyOrderInput): Promise<Result<AssemblyOrderDetailDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden()

      class QuotaRefused extends Error {}
      try {
        return await repo.transaction(async (tx) => {
        const header = await checkHeader(orgId, input, tx)
        if (!header.ok) return failWith(header.code, header.vars)

        const output = await resolveOutput(orgId, input.warehouseId, input.output, tx)
        if (!output.ok) return failWith(output.code, output.vars)

        const bom = await loadBom(orgId, input.bomId, input.output.itemId, tx)
        if (!bom.ok) return failWith(bom.code, bom.vars)

        const components = await resolveComponents(
          orgId,
          {
            warehouseId: input.warehouseId,
            outputItemId: input.output.itemId,
            orderOutputBaseQty: output.value.baseQty,
            bom: bom.value,
            components: input.components ?? [],
          },
          tx
        )
        if (!components.ok) return failWith(components.code, components.vars)

        const costLines = await resolveCostLines(
          orgId,
          { bom: bom.value, orderOutputBaseQty: output.value.baseQty, costLines: input.costLines },
          tx
        )
        if (!costLines.ok) return failWith(costLines.code, costLines.vars)

        const headerValues: OrderValues = {
          status: "DRAFT",
          mode: "SINGLE_STEP",
          warehouseId: input.warehouseId,
          assemblyDate: input.assemblyDate,
          bomId: input.bomId ?? null,
          notes: input.notes ?? null,
          createdBy: actorId,
          updatedBy: actorId,
        }

        const number = await repo.nextNumber(orgId, tx)
        const inserted = await repo.insert(
          orgId,
          headerValues,
          number,
          components.value,
          [output.value.values],
          costLines.value,
          tx
        )
        if (!inserted.ok) return failWith(Err.ASSEMBLY_ORDER_NUMBER_TAKEN)
        // DOCUMENT-QUOTAS.md rule 8: the document and its quota unit commit together, on first save.
        if (deps.quota) {
          const q = await deps.quota.consume(tx, { orgId, documentId: inserted.row.id })
          // A returned failure does not roll back: throw so the order row and its lines do not commit.
          if (!q.ok) throw new QuotaRefused()
        }

        await audit(orgId, actorId, ASSEMBLY_ORDER_AUDIT_EVENTS.CREATED, inserted.row.id)
        const detail = await detailOf(orgId, inserted.row.id, tx)
        return ok({ data: detail! })
        })
      } catch (err) {
        if (err instanceof QuotaRefused) return failWith(Err.ASSEMBLY_ORDER_LIMIT_REACHED)
        throw err
      }
    },

    async update(
      actorId: string,
      orgId: string,
      id: string,
      input: UpdateAssemblyOrderInput
    ): Promise<Result<AssemblyOrderDetailDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden()
      const existing = await repo.findAggregate(orgId, id)
      if (!existing) return failWith(Err.ASSEMBLY_ORDER_NOT_FOUND)
      // R30: edit is DRAFT only.
      if (existing.order.status !== "DRAFT") return failWith(Err.ASSEMBLY_ORDER_NOT_DRAFT)

      return repo.transaction(async (tx) => {
        const locked = await repo.lockById(orgId, id, tx)
        if (!locked) return failWith(Err.ASSEMBLY_ORDER_NOT_FOUND)
        if (locked.status !== "DRAFT") return failWith(Err.ASSEMBLY_ORDER_NOT_DRAFT)

        const warehouseId = input.warehouseId ?? locked.warehouseId
        const assemblyDate = input.assemblyDate ?? locked.assemblyDate
        const header = await checkHeader(orgId, { warehouseId, assemblyDate }, tx)
        if (!header.ok) return failWith(header.code, header.vars)

        const currentOutput = existing.outputs[0]
        const outputInput: AssemblyOutputInput | null = input.output
          ? input.output
          : currentOutput
            ? {
                itemId: currentOutput.itemId,
                toLocationId: currentOutput.toLocationId,
                unitId: currentOutput.unitId,
                quantity: currentOutput.qty,
                batchNumber: currentOutput.batchNumber,
                expiresOn: currentOutput.expiresOn,
              }
            : null
        if (!outputInput) return failWith(Err.ASSEMBLY_OUTPUT_COUNT_INVALID)

        const output = await resolveOutput(orgId, warehouseId, outputInput, tx)
        if (!output.ok) return failWith(output.code, output.vars)

        const bomId = input.bomId !== undefined ? input.bomId : locked.bomId
        const bom = await loadBom(orgId, bomId, outputInput.itemId, tx)
        if (!bom.ok) return failWith(bom.code, bom.vars)

        let components: ComponentValues[] | undefined
        if (input.components !== undefined) {
          const resolved = await resolveComponents(
            orgId,
            {
              warehouseId,
              outputItemId: outputInput.itemId,
              orderOutputBaseQty: output.value.baseQty,
              bom: bom.value,
              components: input.components,
            },
            tx
          )
          if (!resolved.ok) return failWith(resolved.code, resolved.vars)
          components = resolved.value
        }

        let costLines: CostLineValues[] | undefined
        if (input.costLines !== undefined) {
          const resolved = await resolveCostLines(
            orgId,
            { bom: bom.value, orderOutputBaseQty: output.value.baseQty, costLines: input.costLines },
            tx
          )
          if (!resolved.ok) return failWith(resolved.code, resolved.vars)
          costLines = resolved.value
        }

        await repo.updateHeader(
          orgId,
          id,
          {
            warehouseId,
            assemblyDate,
            bomId: bomId ?? null,
            notes: input.notes !== undefined ? input.notes : locked.notes,
            updatedBy: actorId,
          },
          tx
        )
        await repo.replaceChildren(
          orgId,
          id,
          { components, outputs: [output.value.values], costLines },
          tx
        )
        await audit(orgId, actorId, ASSEMBLY_ORDER_AUDIT_EVENTS.UPDATED, id)
        const detail = await detailOf(orgId, id, tx)
        return ok({ data: detail! })
      })
    },

    async delete(actorId: string, orgId: string, id: string): Promise<Result<{ id: string }, Code>> {
      if (!(await can(actorId, P.DELETE, orgId))) return forbidden()
      const existing = await repo.findById(orgId, id)
      if (!existing) return failWith(Err.ASSEMBLY_ORDER_NOT_FOUND)
      // R30: delete is DRAFT only.
      if (existing.status !== "DRAFT") return failWith(Err.ASSEMBLY_ORDER_NOT_DRAFT)
      return repo.transaction(async (tx) => {
        const locked = await repo.lockById(orgId, id, tx)
        if (!locked) return failWith(Err.ASSEMBLY_ORDER_NOT_FOUND)
        if (locked.status !== "DRAFT") return failWith(Err.ASSEMBLY_ORDER_NOT_DRAFT)
        await repo.deleteDraft(orgId, id, tx)
        await audit(orgId, actorId, ASSEMBLY_ORDER_AUDIT_EVENTS.DELETED, id)
        return ok({ data: { id } })
      })
    },

    async cancel(actorId: string, orgId: string, id: string): Promise<Result<AssemblyOrderDetailDto, Code>> {
      if (!(await can(actorId, P.CANCEL, orgId))) return forbidden()
      const existing = await repo.findById(orgId, id)
      if (!existing) return failWith(Err.ASSEMBLY_ORDER_NOT_FOUND)
      // R30: cancel is DRAFT only.
      if (existing.status !== "DRAFT") return failWith(Err.ASSEMBLY_ORDER_NOT_DRAFT)
      return repo.transaction(async (tx) => {
        const locked = await repo.lockById(orgId, id, tx)
        if (!locked) return failWith(Err.ASSEMBLY_ORDER_NOT_FOUND)
        if (locked.status !== "DRAFT") return failWith(Err.ASSEMBLY_ORDER_NOT_DRAFT)
        await repo.markCancelled(orgId, id, now(), tx)
        await audit(orgId, actorId, ASSEMBLY_ORDER_AUDIT_EVENTS.CANCELLED, id)
        const detail = await detailOf(orgId, id, tx)
        return ok({ data: detail! })
      })
    },

    /**
     * SPEC 9.2: post a draft in one transaction: consume components (engine costed), produce the
     * output with the inherited cost plus additional cost, journal the additional cost. A failure
     * anywhere rolls everything back (R22, R25).
     */
    async post(actorId: string, orgId: string, id: string): Promise<Result<AssemblyOrderDetailDto, Code>> {
      if (!(await can(actorId, P.POST, orgId))) return forbidden()
      const stockPort = deps.stock
      const batchesPort = deps.batches
      const accountingPort = deps.accounting
      const expiryPort = deps.itemExpiry
      if (!stockPort || !batchesPort || !accountingPort || !expiryPort) {
        throw new Error("The assembly post ports are not wired")
      }
      return repo.transaction(async (tx) => {
        // 1. lock, then status (R23); the unique movement source is the second guard.
        const locked = await repo.lockById(orgId, id, tx)
        if (!locked) return failWith(Err.ASSEMBLY_ORDER_NOT_FOUND)
        if (locked.status !== "DRAFT") return failWith(Err.ASSEMBLY_ORDER_NOT_DRAFT)

        const agg = await repo.findAggregate(orgId, id, tx)
        if (!agg) return failWith(Err.ASSEMBLY_ORDER_NOT_DRAFT)
        const output = agg.outputs[0]
        if (!output || agg.outputs.length !== 1) return failWith(Err.ASSEMBLY_OUTPUT_COUNT_INVALID)

        const header = await checkHeader(orgId, { warehouseId: locked.warehouseId, assemblyDate: locked.assemblyDate }, tx)
        if (!header.ok) return failWith(header.code, header.vars)
        const settings = header.value
        // R24 (Q10): the assembly date must sit in an open accounting period.
        if (await accountingPort.isPeriodClosed(orgId, locked.assemblyDate, tx)) {
          return failWith(Err.ASSEMBLY_PERIOD_CLOSED, { date: locked.assemblyDate })
        }

        // 2. re-validate items, locations, cost types and the account mapping (R1 to R3, R7, R21).
        const outItem = await deps.items.findItem(orgId, output.itemId, tx)
        if (!outItem || !outItem.isActive || !outItem.isInventoryTracked || !outItem.canAssembled) {
          return failWith(Err.ASSEMBLY_OUTPUT_ITEM_NOT_ASSEMBLABLE)
        }
        const outLoc = await deps.locations.findLocation(orgId, output.toLocationId, tx)
        if (!outLoc || outLoc.warehouseId !== locked.warehouseId || !outLoc.isActive || !outLoc.isStockable || outLoc.isBlocked) {
          return failWith(Err.ASSEMBLY_WAREHOUSE_MISMATCH)
        }
        const itemInfos = new Map<string, NonNullable<typeof outItem>>()
        for (const c of agg.components) {
          const item = await deps.items.findItem(orgId, c.itemId, tx)
          if (!item || !item.isActive || !item.isInventoryTracked) return failWith(Err.ASSEMBLY_COMPONENT_ITEM_INVALID)
          if (c.itemId === output.itemId) return failWith(Err.ASSEMBLY_OUTPUT_IS_COMPONENT)
          itemInfos.set(c.itemId, item)
          const loc = await deps.locations.findLocation(orgId, c.fromLocationId, tx)
          if (!loc || loc.warehouseId !== locked.warehouseId || !loc.isActive || !loc.isStockable || loc.isBlocked) {
            return failWith(Err.ASSEMBLY_WAREHOUSE_MISMATCH)
          }
        }
        for (const line of agg.costLines) {
          if (!(await deps.costTypes.findActive(orgId, line.costTypeId, tx))) return failWith(Err.ASSEMBLY_COST_TYPE_INVALID)
        }
        const additionalCost = agg.costLines.reduce((sum, l) => sum + BigInt(l.amountMinor), 0n)
        if (additionalCost > 0n && !(await accountingPort.hasMapping(orgId, "ASSEMBLY_COST_ABSORBED", tx))) {
          return failWith(Err.ASSEMBLY_MAPPING_MISSING)
        }

        // 3. resolve component batches (R12) and check availability (R11: even when the item allows
        // negative stock, assembly never creates it).
        const picks: { componentId: string; itemId: string; fromLocationId: string; batchId: string | null; baseQty: string }[] = []
        const batchExpires = new Map<string, string | null>()
        for (const c of agg.components) {
          const item = itemInfos.get(c.itemId)!
          if (item.isBatchTracked) {
            const pool = (await batchesPort.listAllocatable(orgId, c.itemId, c.fromLocationId, tx)).filter((b) => b.issuable)
            if (c.batchId) {
              const chosen = pool.find((b) => b.batchId === c.batchId)
              const info = await batchesPort.findForPosting(orgId, [c.batchId], tx)
              if (!chosen || info.get(c.batchId)?.itemId !== c.itemId) return failWith(Err.ASSEMBLY_BATCH_UNAVAILABLE)
              if (toScaled6(chosen.available) < toScaled6(c.baseQty)) {
                return failWith(Err.ASSEMBLY_INSUFFICIENT_STOCK, { item: item.name, required: c.baseQty, available: chosen.available })
              }
              batchExpires.set(c.batchId, chosen.expiresOn)
              picks.push({ componentId: c.id, itemId: c.itemId, fromLocationId: c.fromLocationId, batchId: c.batchId, baseQty: c.baseQty })
            } else {
              const res = allocateBatches(c.baseQty, pool, item.isExpiryTracked ? "fefo" : "fifo")
              if (!res.ok) {
                const available = pool.reduce((sum, b) => (sum + toScaled6(b.available)).toString(), "0")
                return failWith(Err.ASSEMBLY_INSUFFICIENT_STOCK, { item: item.name, required: c.baseQty, available })
              }
              for (const part of res.lines) {
                batchExpires.set(part.batchId, pool.find((b) => b.batchId === part.batchId)?.expiresOn ?? null)
                picks.push({ componentId: c.id, itemId: c.itemId, fromLocationId: c.fromLocationId, batchId: part.batchId, baseQty: part.quantity })
              }
            }
          } else {
            const available = await deps.inventory.availableBaseQty(orgId, c.itemId, c.fromLocationId, tx)
            if (toScaled6(available) < toScaled6(c.baseQty)) {
              return failWith(Err.ASSEMBLY_INSUFFICIENT_STOCK, { item: item.name, required: c.baseQty, available })
            }
            picks.push({ componentId: c.id, itemId: c.itemId, fromLocationId: c.fromLocationId, batchId: null, baseQty: c.baseQty })
          }
        }
        // R6: the batch expansion must stay under the movement line limit.
        if (picks.length > ASSEMBLY_MAX_MOVEMENT_LINES) return failWith(Err.ASSEMBLY_TOO_MANY_LINES)

        // 4. output batch inputs (R14): expiry from the user or the item shelf life, capped by the
        // earliest consumed component expiry. The batch itself is created after the consume posts.
        let outputExpiry: string | null = null
        if (outItem.isExpiryTracked) {
          let cap: string | null = null
          for (const p of picks) {
            const item = itemInfos.get(p.itemId)!
            if (!p.batchId || !item.isExpiryTracked) continue
            const exp = batchExpires.get(p.batchId) ?? null
            if (exp && (!cap || exp < cap)) cap = exp
          }
          if (output.expiresOn) {
            if (cap && output.expiresOn > cap) return failWith(Err.ASSEMBLY_OUTPUT_EXPIRY_AFTER_COMPONENT, { cap })
            outputExpiry = output.expiresOn
          } else {
            const shelf = await expiryPort.findExpirySettings(orgId, output.itemId, tx)
            if (!shelf?.defaultShelfLifeValue || !shelf.defaultShelfLifeUnit) return failWith(Err.ASSEMBLY_OUTPUT_EXPIRY_REQUIRED)
            const d = new Date(`${locked.assemblyDate}T00:00:00Z`)
            if (shelf.defaultShelfLifeUnit === "DAY") d.setUTCDate(d.getUTCDate() + shelf.defaultShelfLifeValue)
            else if (shelf.defaultShelfLifeUnit === "MONTH") d.setUTCMonth(d.getUTCMonth() + shelf.defaultShelfLifeValue)
            else d.setUTCFullYear(d.getUTCFullYear() + shelf.defaultShelfLifeValue)
            const derived = d.toISOString().slice(0, 10)
            outputExpiry = cap && derived > cap ? cap : derived
          }
        }

        // 5. consume movement; the engine costs every line (R16). A costing failure aborts before
        // anything else is written (R17).
        const consume = await stockPort.post(
          actorId,
          orgId,
          {
            type: "assembly_consume",
            sourceType: "assembly_order_consume",
            sourceId: id,
            sourceRef: locked.number,
            currency: settings.currency,
            lines: picks.map((p) => ({ itemId: p.itemId, batchId: p.batchId ?? undefined, fromLocationId: p.fromLocationId, quantity: p.baseQty })),
          },
          tx,
          { engineCosted: true }
        )
        if (!consume.success) {
          const e = String((consume as any).error ?? "")
          if (e === "COST_CURRENCY_MISMATCH") return failWith(Err.ASSEMBLY_CURRENCY_MISMATCH)
          if (e.startsWith("COST_")) return failWith(Err.ASSEMBLY_COMPONENT_UNCOSTED)
          if (e === "STOCK_MOVEMENT_INSUFFICIENT_STOCK") return failWith(Err.ASSEMBLY_INSUFFICIENT_STOCK)
          return failWith(Err.ASSEMBLY_COMPONENT_UNCOSTED)
        }
        const consumeData = consume.data!
        const postedLines = [...consumeData.lines].sort((a: any, b: any) => a.lineNo - b.lineNo)
        let materialCost = 0n
        const consumptionRows = picks.map((p, i) => {
          const movementLineId = postedLines[i]!.id as string
          const value = BigInt(consumeData.costedOutByLineId?.[movementLineId] ?? "0")
          materialCost += value
          return {
            assemblyOrderId: id,
            componentId: p.componentId,
            itemId: p.itemId,
            fromLocationId: p.fromLocationId,
            batchId: p.batchId,
            baseQty: p.baseQty,
            postingSeq: 1,
            movementLineId,
            valueMinor: Number(value),
          }
        })
        const totalCost = materialCost + additionalCost

        // 8. output batch (R13): typed number or ASM-<order number>, manufactured on the assembly date.
        let outputBatchId: string | null = null
        if (outItem.isBatchTracked) {
          const ensured = await batchesPort.ensureBatches(
            orgId,
            output.itemId,
            [{ number: output.batchNumber ?? defaultAssemblyBatchNumber(locked.number), manufacturedOn: locked.assemblyDate, expiresOn: outputExpiry }],
            tx
          )
          if (!ensured.success || !ensured.data?.[0]) return failWith(Err.ASSEMBLY_OUTPUT_BATCH_REQUIRED)
          outputBatchId = ensured.data[0].id
        }

        // 9 + 10. produce movement with the inherited consume cost plus the additional cost (R19).
        const produce = await stockPort.post(
          actorId,
          orgId,
          {
            type: "assembly_produce",
            sourceType: "assembly_order_produce",
            sourceId: id,
            sourceRef: locked.number,
            currency: settings.currency,
            lines: [
              {
                itemId: output.itemId,
                batchId: outputBatchId ?? undefined,
                toLocationId: output.toLocationId,
                quantity: output.baseQty,
                cost: {
                  source: "INHERITED",
                  fromMovementId: consumeData.id,
                  ...(additionalCost > 0n ? { additionalValueMinor: additionalCost.toString() } : {}),
                },
              },
            ],
          },
          tx
        )
        if (!produce.success) {
          const e = String((produce as any).error ?? "")
          if (e === "COST_CURRENCY_MISMATCH") return failWith(Err.ASSEMBLY_CURRENCY_MISMATCH)
          return failWith(Err.ASSEMBLY_COMPONENT_UNCOSTED)
        }
        const produceData = produce.data!
        const produceLineId = ([...produceData.lines].sort((a: any, b: any) => a.lineNo - b.lineNo)[0] as any).id as string

        // 11. the journal only when the additional cost is above zero; a failure rolls back (R25).
        let journalEntryId: string | null = null
        if (additionalCost > 0n) {
          const journal = await accountingPort.postBusinessEvent(
            actorId,
            orgId,
            {
              event: "assembly_cost",
              sourceId: id,
              sourceRef: locked.number,
              date: locked.assemblyDate,
              description: `Assembly order ${locked.number} additional cost`,
              amountMinor: additionalCost.toString(),
            },
            tx
          )
          if (!journal.success) return failWith(Err.ASSEMBLY_JOURNAL_FAILED)
          journalEntryId = journal.data!.id
        }

        // 12. consumptions, output result columns and the order totals (R19, R26).
        await repo.insertConsumptions(orgId, consumptionRows, tx)
        await repo.updateOutputResult(
          orgId,
          output.id,
          {
            resultBatchId: outputBatchId,
            resultMovementLineId: produceLineId,
            resultCostLayerId: null,
            resultValueMinor: Number(totalCost),
          },
          tx
        )
        await repo.markPosted(
          orgId,
          id,
          {
            status: "POSTED",
            currency: settings.currency,
            materialCostMinor: Number(materialCost),
            additionalCostMinor: Number(additionalCost),
            totalCostMinor: Number(totalCost),
            consumeMovementId: consumeData.id,
            produceMovementId: produceData.id,
            journalEntryId,
            postedAt: now(),
            postedBy: actorId,
            updatedBy: actorId,
          },
          tx
        )
        await audit(orgId, actorId, ASSEMBLY_ORDER_AUDIT_EVENTS.POSTED, id)
        const detail = await detailOf(orgId, id, tx)
        return ok({ data: detail! })
      })
    },

    /**
     * SPEC 9.4, R27 to R29 (AC11, AC12), one transaction. The reverse is allowed only while the
     * whole output is untouched (R28); otherwise it is blocked with ASSEMBLY_OUTPUT_ALREADY_USED
     * naming the documents that used it. Order: reverse the produce movement and consume the
     * output layer back, reverse the consume movement and restore the component allocations at
     * their original value, reverse the journal. Weighted average items cost the reversal inside
     * the movement post; FIFO items go through the costing port calls below.
     */
    async reverse(actorId: string, orgId: string, id: string, input: ReverseAssemblyOrderInput): Promise<Result<AssemblyOrderDetailDto, Code>> {
      if (!(await can(actorId, P.REVERSE, orgId))) return forbidden()
      const stockPort = deps.stock
      const costingPort = deps.costing
      const accountingPort = deps.accounting
      if (!stockPort?.reverse || !costingPort || !accountingPort) {
        throw new Error("The assembly reverse ports are not wired")
      }
      class ReverseAbort extends Error {
        constructor(readonly code: Code, readonly vars?: Record<string, string>) {
          super(code)
        }
      }
      try {
        const result = await repo.transaction(async (tx) => {
          const locked = await repo.lockById(orgId, id, tx)
          if (!locked) return failWith(Err.ASSEMBLY_ORDER_NOT_FOUND)
          // R27: only POSTED orders can be reversed, once.
          if (locked.status === "REVERSED") return failWith(Err.ASSEMBLY_ORDER_ALREADY_REVERSED)
          if (locked.status !== "POSTED") return failWith(Err.ASSEMBLY_ORDER_NOT_POSTED)
          const agg = await repo.findAggregate(orgId, id, tx)
          const output = agg?.outputs[0]
          if (!agg || !output || !locked.produceMovementId || !locked.consumeMovementId) {
            return failWith(Err.ASSEMBLY_ORDER_NOT_POSTED)
          }

          // R28: the whole output must be untouched.
          // 1. the full produced quantity is still on hand and not reserved at the output
          //    location (and batch, when tracked).
          const outItem = await deps.items.findItem(orgId, output.itemId, tx)
          const available = await deps.inventory.availableBaseQty(orgId, output.itemId, output.toLocationId, tx)
          if (toScaled6(available) < toScaled6(output.baseQty)) {
            return failWith(Err.ASSEMBLY_OUTPUT_ALREADY_USED, { documents: output.itemId })
          }
          // 2. no movement after the produce took the output item out of its location/batch.
          const usages = await repo.findOutputUsages(
            orgId,
            {
              itemId: output.itemId,
              toLocationId: output.toLocationId,
              batchId: outItem?.isBatchTracked ? output.resultBatchId : null,
              produceMovementId: locked.produceMovementId,
            },
            tx
          )
          if (usages.length > 0) {
            const documents = usages.map((u) => u.sourceRef ?? u.sourceType ?? "?").join(", ")
            return failWith(Err.ASSEMBLY_OUTPUT_ALREADY_USED, { documents })
          }
          // 3. the output layer is untouched (FIFO; weighted average has no layers).
          const outWA = await costingPort.isWeightedAverage(orgId, output.itemId, tx)
          let outputLayers: { id: string; receivedQty: string; remainingQty: string }[] = []
          if (!outWA && output.resultMovementLineId) {
            outputLayers = await costingPort.getLayersBySourceLine(orgId, output.resultMovementLineId, tx)
            if (outputLayers.some((l) => toScaled6(l.remainingQty) !== toScaled6(l.receivedQty))) {
              return failWith(Err.ASSEMBLY_OUTPUT_ALREADY_USED, { documents: locked.number })
            }
          }
          // 5 (checked before the writes): the journal reversal needs an open period.
          const settings = await deps.orgs.findSettings(orgId, tx)
          if (locked.journalEntryId && settings) {
            const today = businessToday(settings.timezone)
            if (await accountingPort.isPeriodClosed(orgId, today, tx)) {
              return failWith(Err.ASSEMBLY_PERIOD_CLOSED, { date: today })
            }
          }

          // R29 step 1: reverse the produce movement; the output stock leaves again.
          const produceRev = await stockPort.reverse(
            actorId,
            orgId,
            locked.produceMovementId,
            { note: `Reversal of ${locked.number}` },
            tx
          )
          if (!produceRev.success) throw new ReverseAbort(Err.ASSEMBLY_OUTPUT_ALREADY_USED, { documents: outItem?.name ?? output.itemId })
          if (!outWA && output.resultMovementLineId) {
            const revLine = [...produceRev.data.lines].sort((a: any, b: any) => a.lineNo - b.lineNo)[0] as any
            const consumed = await costingPort.consumeLayersOfSourceLine(
              {
                orgId,
                sourceMovementLineId: output.resultMovementLineId,
                qty: output.baseQty,
                outgoingMovementLineId: revLine.id as string,
              },
              tx
            )
            if (toScaled6(consumed.uncoveredQty) > 0n) {
              throw new ReverseAbort(Err.ASSEMBLY_OUTPUT_ALREADY_USED, { documents: locked.number })
            }
          }

          // R29 step 2: reverse the consume movement; the component layers get their cost back.
          const consumeRev = await stockPort.reverse(
            actorId,
            orgId,
            locked.consumeMovementId,
            { note: `Reversal of ${locked.number}` },
            tx
          )
          // Inbound stock cannot run short; a failure here means the movement was already
          // reversed outside this flow (a race with a direct movement reversal).
          if (!consumeRev.success) throw new ReverseAbort(Err.ASSEMBLY_ORDER_ALREADY_REVERSED)
          for (const c of agg.consumptions) {
            if (!c.movementLineId) continue
            if (await costingPort.isWeightedAverage(orgId, c.itemId, tx)) continue
            await costingPort.restoreAllocationsOfLine(orgId, c.movementLineId, tx)
          }

          // R29 step 3: reverse the journal when one was posted.
          if (locked.journalEntryId) {
            const journal = await accountingPort.reverseJournalEntry(
              actorId,
              orgId,
              locked.journalEntryId,
              { description: `Reversal of ${locked.number}` },
              tx
            )
            if (!journal.success) throw new ReverseAbort(Err.ASSEMBLY_JOURNAL_FAILED)
          }

          await repo.markReversed(
            orgId,
            id,
            {
              status: "REVERSED",
              reversedAt: now(),
              reversedBy: actorId,
              reverseReason: input.reason,
              updatedBy: actorId,
            },
            tx
          )
          await audit(orgId, actorId, ASSEMBLY_ORDER_AUDIT_EVENTS.REVERSED, id)
          const detail = await detailOf(orgId, id, tx)
          return ok({ data: detail! })
        })
        return result
      } catch (err) {
        if (err instanceof ReverseAbort) return failWith(err.code, err.vars)
        throw err
      }
    },

    /**
     * SPEC 6.1: which component batches went into the produced batch, with quantities and costs.
     * Reads the consumption rows written at post, never the movements, so it stays correct for staged
     * production later (R35). A draft has no consumptions yet.
     */
    async trace(actorId: string, orgId: string, id: string): Promise<Result<AssemblyTraceResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const agg = await repo.findAggregate(orgId, id)
      if (!agg) return failWith(Err.ASSEMBLY_ORDER_NOT_FOUND)
      const names = await namesFor(orgId, agg)
      const output = agg.outputs[0]
      return ok({
        data: {
          orderId: agg.order.id,
          number: agg.order.number,
          status: agg.order.status,
          assemblyDate: agg.order.assemblyDate,
          output: output
            ? {
                itemId: output.itemId,
                itemName: names.itemNames.get(output.itemId) ?? null,
                batchId: output.resultBatchId,
                batchNumber: output.batchNumber,
                baseQty: output.baseQty,
                valueMinor: output.resultValueMinor == null ? null : String(output.resultValueMinor),
              }
            : null,
          components: agg.consumptions.map((row) => ({
            componentId: row.componentId,
            itemId: row.itemId,
            itemName: names.itemNames.get(row.itemId) ?? null,
            fromLocationId: row.fromLocationId,
            fromLocationName: names.locationNames.get(row.fromLocationId) ?? null,
            batchId: row.batchId,
            batchNumber: row.batchId ? (names.batchNumbers.get(row.batchId) ?? null) : null,
            baseQty: row.baseQty,
            valueMinor: row.valueMinor == null ? "0" : String(row.valueMinor),
          })),
        },
      })
    },

    /** SPEC 6.1: same body as create, saves nothing. Everything is an estimate, never the posted cost. */
    async preview(
      actorId: string,
      orgId: string,
      input: CreateAssemblyOrderInput
    ): Promise<Result<AssemblyPreviewResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()

      const header = await checkHeader(orgId, input)
      if (!header.ok) return failWith(header.code, header.vars)

      const output = await resolveOutput(orgId, input.warehouseId, input.output)
      if (!output.ok) return failWith(output.code, output.vars)

      const bom = await loadBom(orgId, input.bomId, input.output.itemId)
      if (!bom.ok) return failWith(bom.code, bom.vars)

      const components = await resolveComponents(orgId, {
        warehouseId: input.warehouseId,
        outputItemId: input.output.itemId,
        orderOutputBaseQty: output.value.baseQty,
        bom: bom.value,
        components: input.components ?? [],
      })
      if (!components.ok) return failWith(components.code, components.vars)

      const costLines = await resolveCostLines(orgId, {
        bom: bom.value,
        orderOutputBaseQty: output.value.baseQty,
        costLines: input.costLines,
      })
      if (!costLines.ok) return failWith(costLines.code, costLines.vars)

      const exponent = currencyMinorUnitExponent(header.value.currency)
      const itemNames = await repo.itemNames(orgId, [
        ...new Set([input.output.itemId, ...components.value.map((c) => c.itemId)]),
      ])
      const unitSymbols = await repo.unitSymbols(orgId, [
        ...new Set([input.output.unitId, ...components.value.map((c) => c.unitId)]),
      ])
      const costTypeNames = await repo.costTypeNames(orgId, [...new Set(costLines.value.map((l) => l.costTypeId))])

      const uncostedItemIds: string[] = []
      const warnings: string[] = []
      const previewComponents = []
      let materialTotal = 0n

      for (const component of components.value) {
        const availableBaseQty = await deps.inventory.availableBaseQty(
          orgId,
          component.itemId,
          component.fromLocationId
        )
        const isAvailable = toScaled6(availableBaseQty) >= toScaled6(component.baseQty)

        const lastCost = await deps.inventory.lastUnitCostMinor(orgId, component.itemId)
        let unitCostMinor: string | null = lastCost
        if (unitCostMinor === null) {
          const item = await deps.items.findItem(orgId, component.itemId)
          if (item?.costPrice) unitCostMinor = priceToMinor(item.costPrice, exponent)
        }
        if (unitCostMinor === null) uncostedItemIds.push(component.itemId)
        const valueMinor = unitCostMinor === null ? null : lineValueMinor(component.baseQty, unitCostMinor)
        if (valueMinor !== null) materialTotal += valueMinor
        if (!isAvailable)
          warnings.push(
            `Not enough stock for ${itemNames.get(component.itemId) ?? component.itemId}: ${component.baseQty} needed, ${availableBaseQty} available.`
          )

        previewComponents.push({
          itemId: component.itemId,
          itemName: itemNames.get(component.itemId) ?? null,
          fromLocationId: component.fromLocationId,
          unitId: component.unitId,
          unitSymbol: unitSymbols.get(component.unitId) ?? null,
          quantity: component.qty,
          baseQty: component.baseQty,
          plannedBaseQty: component.plannedBaseQty ?? null,
          availableBaseQty,
          isAvailable,
          estimatedUnitCostMinor: unitCostMinor,
          estimatedValueMinor: valueMinor === null ? null : valueMinor.toString(),
        })
      }

      let additionalTotal = 0n
      for (const line of costLines.value) additionalTotal += BigInt(line.amountMinor)

      if (uncostedItemIds.length)
        warnings.push("Some components have no known cost yet, so the estimate leaves them out.")
      if (materialTotal + additionalTotal === 0n) warnings.push("The estimated total cost is zero.")

      return ok({
        data: {
          outputItemId: input.output.itemId,
          outputQty: output.value.values.qty,
          outputBaseQty: output.value.baseQty,
          warehouseId: input.warehouseId,
          bomId: input.bomId ?? null,
          components: previewComponents,
          costLines: costLines.value.map((line) => ({
            costTypeId: line.costTypeId,
            costTypeName: costTypeNames.get(line.costTypeId) ?? null,
            description: line.description ?? null,
            amountMinor: String(line.amountMinor),
          })),
          estimatedMaterialCostMinor: materialTotal.toString(),
          estimatedAdditionalCostMinor: additionalTotal.toString(),
          estimatedTotalCostMinor: (materialTotal + additionalTotal).toString(),
          uncostedItemIds: [...new Set(uncostedItemIds)],
          warnings,
          isEstimate: true,
        },
      })
    },
  }
}

export type AssemblyOrderService = ReturnType<typeof createAssemblyOrderService>

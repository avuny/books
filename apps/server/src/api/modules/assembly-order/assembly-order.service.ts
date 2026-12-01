import {
  ASSEMBLY_MAX_COMPONENT_LINES,
  ASSEMBLY_MAX_COST_LINES,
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
  type UpdateAssemblyOrderInput,
} from "@avuny/contracts"
import { businessToday, currencyMinorUnitExponent } from "@avuny/contracts/accounting"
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

      return repo.transaction(async (tx) => {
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

        await audit(orgId, actorId, ASSEMBLY_ORDER_AUDIT_EVENTS.CREATED, inserted.row.id)
        const detail = await detailOf(orgId, inserted.row.id, tx)
        return ok({ data: detail! })
      })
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

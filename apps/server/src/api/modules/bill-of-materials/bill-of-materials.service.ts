import {
  BILL_OF_MATERIALS_AUDIT_EVENTS,
  BillOfMaterialsErrorCode as Err,
  RoleErrorCode,
  billOfMaterialsTranslationsEn,
  expectedCostLineAmountMinor,
  findBomCycle,
  type ActivityLogAction,
  type BomAvailabilityResponse,
  type BomDetailDto,
  type BomDto,
  type BomEstimateQuery,
  type BomEstimateResponse,
  type BomListQuery,
  type BomListResponse,
  type CreateBomInput,
  type ItemBomsResponse,
  type UpdateBomInput,
} from "@avuny/contracts"
import { currencyMinorUnitExponent } from "@avuny/contracts/accounting"
import type { NewBomCostLine, NewBomLine, Tx } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import { toBomDetailDto, toBomDto, toItemBomSummary, type Names } from "./bill-of-materials.mapper.js"
import { divMinorByQty, divQty, floorDivQty, lineValueMinor, minorToMajor, mulQty, priceToMinor, scaleMinor, withScrap } from "./bill-of-materials.math.js"
import { BILL_OF_MATERIALS_PERMISSIONS as P } from "./bill-of-materials.permissions.js"
import type { BillOfMaterialsServiceDeps, Code } from "./bill-of-materials.types.js"

const message = (code: Err) => (billOfMaterialsTranslationsEn.errors as Record<string, string>)[code] ?? code
const failWith = (code: Err, chain?: string) =>
  fail({ error: code, msg: chain ? message(code).replace("{chain}", chain) : message(code) })

type ResolvedLine = Omit<NewBomLine, "orgId" | "id" | "bomId">
type ResolvedCostLine = Omit<NewBomCostLine, "orgId" | "id" | "bomId">

export function createBillOfMaterialsService(deps: BillOfMaterialsServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: (typeof P)[keyof typeof P], orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, { resourceId: orgId, orgId })

  const forbidden = () =>
    fail({ error: RoleErrorCode.ROLE_PERMISSION_DENIED, msg: "You do not have permission to perform this action" })

  const audit = (orgId: string, actorId: string, action: string, resourceId: string, metadata?: Record<string, unknown>) =>
    deps.activityLog.record({ orgId, actorId, action: action as ActivityLogAction, resourceId, metadata })

  const namesFor = async (
    orgId: string,
    args: { itemIds: string[]; unitIds: string[]; costTypeIds: string[]; lineCount?: number },
    tx?: Tx
  ): Promise<Names> => ({
    itemNames: await repo.itemNames(orgId, args.itemIds, tx),
    unitSymbols: await repo.unitSymbols(orgId, args.unitIds, tx),
    costTypeNames: await repo.costTypeNames(orgId, args.costTypeIds, tx),
    lineCount: args.lineCount,
  })

  /** Validates header, lines and cost lines; resolves conversion snapshots and base quantities (R1-R7, R10). */
  const resolveInput = async (
    orgId: string,
    input: {
      outputItemId: string
      outputUnitId: string
      outputQty: string
      lines: CreateBomInput["lines"]
      costLines?: CreateBomInput["costLines"]
    },
    tx?: Tx
  ): Promise<
    | {
        ok: true
        outputFactor: string
        outputBaseQty: string
        lines: ResolvedLine[]
        costLines: ResolvedCostLine[]
      }
    | { ok: false; code: Err; chain?: string }
  > => {
    const outputItem = await deps.items.findItem(orgId, input.outputItemId, tx)
    if (!outputItem || !outputItem.isActive || !outputItem.isInventoryTracked || !outputItem.canAssembled)
      return { ok: false, code: Err.BOM_OUTPUT_ITEM_INVALID }
    const outputFactor = await deps.items.resolveUnitFactor(orgId, outputItem, input.outputUnitId, tx)
    if (outputFactor === null) return { ok: false, code: Err.BOM_OUTPUT_ITEM_INVALID }
    const outputBaseQty = mulQty(input.outputQty, outputFactor)

    if (input.lines.length === 0) return { ok: false, code: Err.BOM_NO_LINES }
    const seen = new Set<string>()
    const lines: ResolvedLine[] = []
    for (const [i, l] of input.lines.entries()) {
      if (l.itemId === input.outputItemId) return { ok: false, code: Err.BOM_SELF_COMPONENT }
      if (seen.has(l.itemId)) return { ok: false, code: Err.BOM_COMPONENT_DUPLICATE }
      seen.add(l.itemId)
      const item = await deps.items.findItem(orgId, l.itemId, tx)
      // R5 (Q7): components must be active and inventory tracked; service items are not stock tracked.
      if (!item || !item.isActive || !item.isInventoryTracked) return { ok: false, code: Err.BOM_COMPONENT_INVALID }
      const factor = await deps.items.resolveUnitFactor(orgId, item, l.unitId, tx)
      if (factor === null) return { ok: false, code: Err.BOM_COMPONENT_INVALID }
      lines.push({
        lineNo: i + 1,
        itemId: l.itemId,
        unitId: l.unitId,
        qty: l.quantity,
        conversionFactorSnapshot: factor,
        baseQty: mulQty(l.quantity, factor),
        scrapPercent: l.scrapPercent ?? "0",
        notes: l.notes ?? null,
      })
    }

    const costLines: ResolvedCostLine[] = []
    for (const [i, l] of (input.costLines ?? []).entries()) {
      const type = await deps.costTypes.findActive(orgId, l.costTypeId, tx)
      if (!type) return { ok: false, code: Err.BOM_COST_TYPE_INVALID }
      if (l.quantity != null && l.rateMinor != null) {
        const expected = expectedCostLineAmountMinor(l.quantity, l.rateMinor)
        if (expected === null || expected !== l.amountMinor) return { ok: false, code: Err.BOM_COST_TYPE_INVALID }
      }
      costLines.push({
        lineNo: i + 1,
        costTypeId: l.costTypeId,
        description: l.description ?? null,
        quantity: l.quantity ?? null,
        rateMinor: l.rateMinor != null ? Number(l.rateMinor) : null,
        amountMinor: Number(l.amountMinor),
        scalesWithQty: l.scalesWithQty ?? true,
      })
    }

    return { ok: true, outputFactor, outputBaseQty, lines, costLines }
  }

  /** R8: rejects when the (new or changed) BOM closes a cycle through other active BOMs. */
  const checkCycle = async (
    orgId: string,
    outputItemId: string,
    componentItemIds: string[],
    excludeBomId: string | null,
    tx?: Tx
  ): Promise<{ code: Err; chain: string } | null> => {
    const map = await repo.activeComponentsMap(orgId, tx)
    // Overlay the candidate BOM's components onto the graph.
    const merged = [...(map.get(outputItemId) ?? []), ...componentItemIds]
    map.set(outputItemId, [...new Set(merged)])
    const cycle = findBomCycle(map, outputItemId)
    if (!cycle) return null
    const names = await repo.itemNames(orgId, cycle, tx)
    return { code: Err.BOM_CYCLE, chain: cycle.map((id) => names.get(id) ?? id).join(" → ") }
  }

  return {
    async list(actorId: string, orgId: string, query: BomListQuery): Promise<Result<BomListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const offset = query.offset ?? 0
      const limit = Math.min(query.limit ?? 50, 100)
      const { rows, total } = await repo.list(orgId, {
        outputItemId: query.outputItemId,
        active: query.active,
        search: query.search,
        offset,
        limit,
      })
      const counts = await repo.lineCounts(orgId, rows.map((r) => r.id))
      const names = await namesFor(orgId, {
        itemIds: rows.map((r) => r.outputItemId),
        unitIds: rows.map((r) => r.outputUnitId),
        costTypeIds: [],
      })
      return ok({
        data: {
          items: rows.map((r) => toBomDto(r, { ...names, lineCount: counts.get(r.id) ?? 0 })),
          total,
        },
      })
    },

    async get(actorId: string, orgId: string, id: string): Promise<Result<BomDetailDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const found = await repo.findByIdWithLines(orgId, id)
      if (!found) return failWith(Err.BOM_NOT_FOUND)
      const { bom, lines, costLines } = found
      const names = await namesFor(orgId, {
        itemIds: [bom.outputItemId, ...lines.map((l) => l.itemId)],
        unitIds: [bom.outputUnitId, ...lines.map((l) => l.unitId)],
        costTypeIds: costLines.map((l) => l.costTypeId),
      })
      // R12: inactive component items are marked, not rejected.
      const actives = new Map<string, boolean>()
      for (const l of lines) {
        const item = await deps.items.findItem(orgId, l.itemId)
        actives.set(l.itemId, item?.isActive ?? false)
      }
      return ok({ data: toBomDetailDto(bom, lines, costLines, { ...names, itemActive: actives }) })
    },

    async create(actorId: string, orgId: string, input: CreateBomInput): Promise<Result<BomDetailDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden()
      if (await repo.findByCode(orgId, input.code)) return failWith(Err.BOM_CODE_TAKEN)

      return repo.transaction(async (tx) => {
        const resolved = await resolveInput(orgId, input, tx)
        if (!resolved.ok) return fail({ error: resolved.code, msg: message(resolved.code) })

        const cycle = await checkCycle(orgId, input.outputItemId, resolved.lines.map((l) => l.itemId), null, tx)
        if (cycle) return failWith(cycle.code, cycle.chain)

        // R9: the first active BOM of an item becomes the default automatically.
        const others = await repo.countActiveForOutputItem(orgId, input.outputItemId, undefined, tx)
        const isDefault = input.isDefault === true || others === 0
        if (isDefault) await repo.clearDefault(orgId, input.outputItemId, undefined, tx)

        const inserted = await repo.insert(
          orgId,
          {
            code: input.code,
            name: input.name,
            outputItemId: input.outputItemId,
            outputUnitId: input.outputUnitId,
            outputQty: input.outputQty,
            outputConversionFactorSnapshot: resolved.outputFactor,
            outputBaseQty: resolved.outputBaseQty,
            isDefault,
            isActive: true,
            notes: input.notes ?? null,
            createdBy: actorId,
            updatedBy: actorId,
          },
          resolved.lines,
          resolved.costLines,
          tx
        )
        if (!inserted.ok) return failWith(Err.BOM_CODE_TAKEN)

        await audit(orgId, actorId, BILL_OF_MATERIALS_AUDIT_EVENTS.CREATED, inserted.row.id)
        if (isDefault) await audit(orgId, actorId, BILL_OF_MATERIALS_AUDIT_EVENTS.DEFAULT_SET, inserted.row.id)

        const detail = await repo.findByIdWithLines(orgId, inserted.row.id, tx)
        const names = await namesFor(orgId, {
          itemIds: [input.outputItemId, ...resolved.lines.map((l) => l.itemId)],
          unitIds: [input.outputUnitId, ...resolved.lines.map((l) => l.unitId)],
          costTypeIds: resolved.costLines.map((l) => l.costTypeId),
        }, tx)
        return ok({ data: toBomDetailDto(detail!.bom, detail!.lines, detail!.costLines, names) })
      })
    },

    async update(actorId: string, orgId: string, id: string, input: UpdateBomInput): Promise<Result<BomDetailDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden()
      const existing = await repo.findByIdWithLines(orgId, id)
      if (!existing) return failWith(Err.BOM_NOT_FOUND)

      if (input.code && (await repo.findByCode(orgId, input.code, id))) return failWith(Err.BOM_CODE_TAKEN)

      return repo.transaction(async (tx) => {
        const merged = {
          outputItemId: input.outputItemId ?? existing.bom.outputItemId,
          outputUnitId: input.outputUnitId ?? existing.bom.outputUnitId,
          outputQty: input.outputQty ?? existing.bom.outputQty,
          lines:
            input.lines ??
            existing.lines.map((l) => ({
              itemId: l.itemId,
              unitId: l.unitId,
              quantity: l.qty,
              scrapPercent: l.scrapPercent,
              notes: l.notes,
            })),
          costLines: input.costLines,
        }
        const resolved = await resolveInput(orgId, merged, tx)
        if (!resolved.ok) return fail({ error: resolved.code, msg: message(resolved.code) })

        if (existing.bom.isActive) {
          // Rebuild the graph without this BOM's current lines, then overlay the new ones.
          const cycle = await checkCycleExcluding(orgId, id, merged.outputItemId, resolved.lines.map((l) => l.itemId), tx)
          if (cycle) return failWith(cycle.code, cycle.chain)
        }

        if (input.lines || input.costLines)
          await repo.replaceLines(orgId, id, input.lines ? resolved.lines : undefined, input.costLines ? resolved.costLines : undefined, tx)

        const updated = await repo.updateHeader(
          orgId,
          id,
          {
            code: input.code,
            name: input.name,
            outputItemId: input.outputItemId,
            outputUnitId: input.outputUnitId,
            outputQty: input.outputQty,
            outputConversionFactorSnapshot:
              input.outputItemId !== undefined || input.outputUnitId !== undefined || input.outputQty !== undefined
                ? resolved.outputFactor
                : undefined,
            outputBaseQty:
              input.outputItemId !== undefined || input.outputUnitId !== undefined || input.outputQty !== undefined
                ? resolved.outputBaseQty
                : undefined,
            notes: input.notes,
            updatedBy: actorId,
          },
          tx
        )
        if (!updated.ok) return failWith(updated.reason === "code_taken" ? Err.BOM_CODE_TAKEN : Err.BOM_NOT_FOUND)

        await audit(orgId, actorId, BILL_OF_MATERIALS_AUDIT_EVENTS.UPDATED, id)
        const detail = await repo.findByIdWithLines(orgId, id, tx)
        const names = await namesFor(orgId, {
          itemIds: [detail!.bom.outputItemId, ...detail!.lines.map((l) => l.itemId)],
          unitIds: [detail!.bom.outputUnitId, ...detail!.lines.map((l) => l.unitId)],
          costTypeIds: detail!.costLines.map((l) => l.costTypeId),
        }, tx)
        return ok({ data: toBomDetailDto(detail!.bom, detail!.lines, detail!.costLines, names) })
      })
    },

    async activate(actorId: string, orgId: string, id: string): Promise<Result<BomDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden()
      const existing = await repo.findByIdWithLines(orgId, id)
      if (!existing) return failWith(Err.BOM_NOT_FOUND)
      if (existing.bom.isActive) return ok({ data: toBomDto(existing.bom, { itemNames: new Map(), unitSymbols: new Map(), costTypeNames: new Map(), lineCount: existing.lines.length }) })

      return repo.transaction(async (tx) => {
        // R8: cycle check on activate too.
        const cycle = await checkCycle(orgId, existing.bom.outputItemId, existing.lines.map((l) => l.itemId), id, tx)
        if (cycle) return failWith(cycle.code, cycle.chain)

        // R9: when the item has no active default, the reactivated BOM becomes it.
        const currentDefault = await repo.findActiveDefault(orgId, existing.bom.outputItemId, tx)
        const becomeDefault = currentDefault === null
        const updated = await repo.updateHeader(orgId, id, { isActive: true, ...(becomeDefault && { isDefault: true }), updatedBy: actorId }, tx)
        if (!updated.ok) return failWith(Err.BOM_NOT_FOUND)
        await audit(orgId, actorId, BILL_OF_MATERIALS_AUDIT_EVENTS.ACTIVATED, id)
        if (becomeDefault) await audit(orgId, actorId, BILL_OF_MATERIALS_AUDIT_EVENTS.DEFAULT_SET, id)
        return ok({ data: toBomDto(updated.row, { itemNames: new Map(), unitSymbols: new Map(), costTypeNames: new Map(), lineCount: existing.lines.length }) })
      })
    },

    async deactivate(actorId: string, orgId: string, id: string): Promise<Result<BomDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden()
      const existing = await repo.findById(orgId, id)
      if (!existing) return failWith(Err.BOM_NOT_FOUND)
      // Deactivating also clears the default flag; the partial unique index only guards active rows,
      // and the next BOM does not auto-promote (the user picks the new default).
      const updated = await repo.updateHeader(orgId, id, { isActive: false, isDefault: false, updatedBy: actorId })
      if (!updated.ok) return failWith(Err.BOM_NOT_FOUND)
      await audit(orgId, actorId, BILL_OF_MATERIALS_AUDIT_EVENTS.DEACTIVATED, id)
      return ok({ data: toBomDto(updated.row, { itemNames: new Map(), unitSymbols: new Map(), costTypeNames: new Map() }) })
    },

    async setDefault(actorId: string, orgId: string, id: string): Promise<Result<BomDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden()
      const existing = await repo.findById(orgId, id)
      if (!existing || !existing.isActive) return failWith(Err.BOM_NOT_FOUND)
      return repo.transaction(async (tx) => {
        await repo.clearDefault(orgId, existing.outputItemId, id, tx)
        const updated = await repo.updateHeader(orgId, id, { isDefault: true, updatedBy: actorId }, tx)
        if (!updated.ok) return failWith(Err.BOM_NOT_FOUND)
        await audit(orgId, actorId, BILL_OF_MATERIALS_AUDIT_EVENTS.DEFAULT_SET, id)
        return ok({ data: toBomDto(updated.row, { itemNames: new Map(), unitSymbols: new Map(), costTypeNames: new Map() }) })
      })
    },

    async delete(actorId: string, orgId: string, id: string): Promise<Result<{ id: string }, Code>> {
      if (!(await can(actorId, P.DELETE, orgId))) return forbidden()
      const existing = await repo.findById(orgId, id)
      if (!existing) return failWith(Err.BOM_NOT_FOUND)
      if (await deps.orderUsage.isReferenced(orgId, id)) return failWith(Err.BOM_IN_USE)
      await repo.deleteById(orgId, id)
      await audit(orgId, actorId, BILL_OF_MATERIALS_AUDIT_EVENTS.DELETED, id)
      return ok({ data: { id } })
    },

    async estimate(actorId: string, orgId: string, id: string, query: BomEstimateQuery): Promise<Result<BomEstimateResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const found = await repo.findByIdWithLines(orgId, id)
      if (!found) return failWith(Err.BOM_NOT_FOUND)
      const { bom, lines, costLines } = found

      const outputItem = await deps.items.findItem(orgId, bom.outputItemId)
      const qty = query.qty ?? bom.outputQty
      let factor = bom.outputConversionFactorSnapshot
      if (query.unitId && query.unitId !== bom.outputUnitId) {
        if (!outputItem) return failWith(Err.BOM_OUTPUT_ITEM_INVALID)
        const resolved = await deps.items.resolveUnitFactor(orgId, outputItem, query.unitId)
        if (resolved === null) return failWith(Err.BOM_OUTPUT_ITEM_INVALID)
        factor = resolved
      }
      const requestedBaseQty = mulQty(qty, factor)
      const ratio = divQty(requestedBaseQty, bom.outputBaseQty)

      const currency = (await deps.orgs.findCurrency(orgId)) ?? "XXX"
      const exponent = currencyMinorUnitExponent(currency)

      const estimateLines = []
      let componentsTotal = 0n
      for (const l of lines) {
        const consumedBase = withScrap(mulQty(l.baseQty, ratio), l.scrapPercent)
        const consumedQty = divQty(consumedBase, l.conversionFactorSnapshot)
        const lastCost = await deps.costs.lastUnitCostMinor(orgId, l.itemId)
        let unitCostMinor: string | null = null
        let costSource: "item_cost_price" | "last_layer" | "none" = "none"
        if (lastCost !== null) {
          unitCostMinor = lastCost
          costSource = "last_layer"
        } else {
          const item = await deps.items.findItem(orgId, l.itemId)
          if (item?.costPrice) {
            unitCostMinor = priceToMinor(item.costPrice, exponent)
            costSource = "item_cost_price"
          }
        }
        const total = unitCostMinor !== null ? lineValueMinor(consumedBase, unitCostMinor) : null
        if (total !== null) componentsTotal += total
        estimateLines.push({
          itemId: l.itemId,
          itemName: null as string | null,
          unitId: l.unitId,
          unitSymbol: null as string | null,
          qtyPerOutput: l.qty,
          consumedQty,
          unitCost: unitCostMinor !== null ? minorToMajor(unitCostMinor, exponent) : null,
          costSource,
          lineTotalMinor: total === null ? null : total.toString(),
        })
      }

      const estimateCostLines = costLines.map((l) => ({
        costTypeId: l.costTypeId,
        costTypeName: null as string | null,
        description: l.description,
        amountMinor: String(l.amountMinor),
        scalesWithQty: l.scalesWithQty,
        scaledAmountMinor: (l.scalesWithQty ? scaleMinor(l.amountMinor, ratio) : BigInt(l.amountMinor)).toString(),
      }))
      const costsTotal = estimateCostLines.reduce((a, l) => a + BigInt(l.scaledAmountMinor), 0n)
      const totalMinor = componentsTotal + costsTotal

      const names = await namesFor(orgId, {
        itemIds: lines.map((l) => l.itemId),
        unitIds: lines.map((l) => l.unitId),
        costTypeIds: costLines.map((l) => l.costTypeId),
      })
      for (const l of estimateLines) {
        l.itemName = names.itemNames.get(l.itemId) ?? null
        l.unitSymbol = names.unitSymbols.get(l.unitId) ?? null
      }
      for (const l of estimateCostLines) l.costTypeName = names.costTypeNames.get(l.costTypeId) ?? null

      return ok({
        data: {
          bomId: bom.id,
          outputQty: qty,
          outputUnitId: query.unitId ?? bom.outputUnitId,
          outputUnitSymbol: (await repo.unitSymbols(orgId, [query.unitId ?? bom.outputUnitId])).get(
            query.unitId ?? bom.outputUnitId
          ) ?? null,
          lines: estimateLines,
          costLines: estimateCostLines,
          componentsTotalMinor: componentsTotal.toString(),
          costsTotalMinor: costsTotal.toString(),
          totalMinor: totalMinor.toString(),
          perOutputUnitMinor: divMinorByQty(totalMinor, qty).toString(),
          currency,
          isEstimate: true as const,
        },
      })
    },

    async availability(
      actorId: string,
      orgId: string,
      id: string,
      query: { warehouseId: string }
    ): Promise<Result<BomAvailabilityResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const found = await repo.findByIdWithLines(orgId, id)
      if (!found) return failWith(Err.BOM_NOT_FOUND)
      const { bom, lines } = found

      const names = await namesFor(orgId, { itemIds: lines.map((l) => l.itemId), unitIds: [], costTypeIds: [] })
      const availableCache = new Map<string, string>()
      const available = async (itemId: string) => {
        const cached = availableCache.get(itemId)
        if (cached !== undefined) return cached
        const v = await deps.availability.availableBaseQty(orgId, itemId, query.warehouseId)
        availableCache.set(itemId, v)
        return v
      }

      const availabilityLines = []
      let maxBuildable: bigint | null = null
      let limitingItemId: string | null = null
      for (const l of lines) {
        const neededPerOutputBaseUnit = divQty(withScrap(l.baseQty, l.scrapPercent), bom.outputBaseQty)
        const availableQty = await available(l.itemId)
        const buildable = floorDivQty(availableQty, neededPerOutputBaseUnit)
        const buildableN = BigInt(buildable)
        if (maxBuildable === null || buildableN < maxBuildable) {
          maxBuildable = buildableN
          limitingItemId = l.itemId
        }
        availabilityLines.push({
          itemId: l.itemId,
          itemName: names.itemNames.get(l.itemId) ?? null,
          neededPerOutputBaseUnit,
          availableBaseQty: availableQty,
          buildableQty: buildable,
        })
      }

      return ok({
        data: {
          bomId: bom.id,
          warehouseId: query.warehouseId,
          maxBuildableQty: (maxBuildable ?? 0n).toString(),
          limitingItemId,
          limitingItemName: limitingItemId ? (names.itemNames.get(limitingItemId) ?? null) : null,
          lines: availabilityLines,
        },
      })
    },

    /** Item details panel: BOMs whose output is the item. */
    async listForItem(actorId: string, orgId: string, itemId: string): Promise<Result<ItemBomsResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const rows = await repo.listForOutputItem(orgId, itemId)
      const counts = await repo.lineCounts(orgId, rows.map((r) => r.id))
      const names = await namesFor(orgId, { itemIds: [itemId], unitIds: [], costTypeIds: [] })
      return ok({ data: { items: rows.map((r) => toItemBomSummary(r, { ...names, lineCount: counts.get(r.id) ?? 0 })) } })
    },

    /** Item details panel: BOMs that use the item as a component. */
    async listUsedIn(actorId: string, orgId: string, itemId: string): Promise<Result<ItemBomsResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const rows = await repo.listUsingItem(orgId, itemId)
      const counts = await repo.lineCounts(orgId, rows.map((r) => r.id))
      const names = await namesFor(orgId, { itemIds: rows.map((r) => r.outputItemId), unitIds: [], costTypeIds: [] })
      return ok({ data: { items: rows.map((r) => toItemBomSummary(r, { ...names, lineCount: counts.get(r.id) ?? 0 })) } })
    },
  }

  /** Cycle check for update: the stored graph includes this BOM's old lines, so rebuild without them. */
  async function checkCycleExcluding(
    orgId: string,
    bomId: string,
    outputItemId: string,
    newComponentItemIds: string[],
    tx?: Tx
  ): Promise<{ code: Err; chain: string } | null> {
    const rows = await repo.activeComponentsMap(orgId, tx)
    // The aggregate map cannot separate this BOM's contribution; rebuild it per BOM.
    // activeComponentsMap joins per (output, item) over active BOMs, so removing this BOM's own
    // old lines needs the per-BOM view: for correctness we recompute the entry for the output item.
    const others = await repo.listForOutputItem(orgId, outputItemId, tx)
    const merged: string[] = []
    for (const b of others) {
      if (!b.isActive || b.id === bomId) continue
      const detail = await repo.findByIdWithLines(orgId, b.id, tx)
      for (const l of detail?.lines ?? []) merged.push(l.itemId)
    }
    rows.set(outputItemId, [...new Set([...merged, ...newComponentItemIds])])
    const cycle = findBomCycle(rows, outputItemId)
    if (!cycle) return null
    const names = await repo.itemNames(orgId, cycle, tx)
    return { code: Err.BOM_CYCLE, chain: cycle.map((id) => names.get(id) ?? id).join(" → ") }
  }
}

export type BillOfMaterialsService = ReturnType<typeof createBillOfMaterialsService>

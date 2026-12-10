import { createHash } from "node:crypto"

import {
  ITEM_AUDIT_EVENTS,
  ITEM_UNIT_MIGRATION_PREVIEW_TTL_MINUTES,
  UNIT_BASE_CONVERSION_FACTOR,
  UnitMigrationApplySchema,
  UnitMigrationPreviewInputSchema,
  type UnitMigrationApply,
  type UnitMigrationBlocker,
  type UnitMigrationPreview,
  type UnitMigrationPreviewInput,
  type UnitMigrationResult,
  type UnitMigrationSide,
  type PermissionKey,
} from "@avuny/contracts"
import type { Item, Tx, Unit } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"

import type { ActivityLog, ActivityLogEntry } from "../activity-log/activity-log.port.js"
import type { PermissionChecker } from "../role/index.js"
import type { UnitCollectionRepository } from "../unit-collection/unit-collection.repository.js"
import { ItemErrorCode, type ItemErrorCode as Code } from "./item.errors.js"
import type { ItemRepository, ItemRow } from "./item.repository.js"
import { toBaseUnitPrice } from "./item-unit.rules.js"

const Err = ItemErrorCode

const MSG = {
  itemNotFound: "Item not found",
  forbidden: "You do not have access to this item",
  unitInvalid: "That unit is not available in this organization",
  collectionInvalid: "That unit collection is not available in this organization",
  previewInvalid: "This preview is not one this item could have returned",
  previewStale: "The item changed since this preview was taken. Run it again",
  blocked: "This migration is blocked",
  factorLocked: "The target collection already states that unit's conversion factor",
} as const

/** What the preview needs to know about an item's transactions. One port, so there is one definition. */
export interface ItemTransactionCounter {
  hasAny(orgId: string, itemId: string, tx?: Tx): Promise<boolean>
  count(orgId: string, itemId: string, tx?: Tx): Promise<{ batches: number; transactionRows: number }>
}

/** Nothing has a transaction unless a test says so. */
export class DummyItemTransactionCounter implements ItemTransactionCounter {
  constructor(
    private readonly hasAnyTransaction = false,
    private readonly counts: { batches: number; transactionRows: number } = { batches: 0, transactionRows: 0 }
  ) {}
  async hasAny(): Promise<boolean> {
    return this.hasAnyTransaction
  }
  async count(): Promise<{ batches: number; transactionRows: number }> {
    return this.counts
  }
}

/** Nothing is logged unless a test says so. */
export class DummyItemUnitMigrationActivityLog {
  async log(_entry: ActivityLogEntry): Promise<void> {}
}

/** The preview without the two fields that make it an instruction. */
type PreviewBody = Omit<UnitMigrationPreview, "previewToken" | "expiresAt">

/** Where the item's units would end up, and how the target states its factors. */
type MigrationTarget = {
  unitMode: UnitMigrationPreviewInput["unitMode"]
  baseUnitId: string
  /** Null for a move to a single unit: that collection is created by the apply. */
  collectionId: string | null
  /** Base units per 1 of each unit the target knows. */
  factors: Map<string, string>
  /** The target unit of a single-unit move, so the apply can name the collection it creates. */
  unit?: Unit
}

/** The target, or why this request cannot have one. */
type TargetLookup = { ok: true; target: MigrationTarget } | { ok: false; error: Code; msg: string }

export interface ItemUnitMigrationDeps {
  repository: Pick<
    ItemRepository,
    | "findDetail"
    | "countUnitMigrationFootprint"
    | "transaction"
    | "lockOrgItems"
    | "updateItem"
    | "replaceUnitPrices"
    | "convertInventoryQuantities"
    | "convertCostLayerQuantities"
    | "insertUnitMigration"
  >
  unitRepository: Pick<
    UnitCollectionRepository,
    "findCollection" | "listCollectionUnits" | "findUnitsByIds" | "insertCollection" | "insertCollectionUnits"
  >
  transactions?: ItemTransactionCounter
  permissions?: PermissionChecker
  activityLog?: Pick<ActivityLog, "log">
  /** Injected so a test can pin the token's expiry instead of racing the clock. */
  clock?: () => Date
}

/** "1000.000000000000" -> "1000", "0.500000" -> "0.5": the same trim the item DTO uses. */
const trimDecimal = (v: string): string => (v.includes(".") ? v.replace(/0+$/, "").replace(/\.$/, "") : v)

/** True when a factor changes nothing, whatever scale the database printed it at. */
const isOne = (factor: string): boolean => Number(factor) === 1

/**
 * The base price after a base-unit change, per 1 new base unit.
 *
 * A conversion factor is base units per 1 of its unit, so the migration's ratio `r` is new base units
 * per 1 old base unit. The value of the same physical quantity must not change:
 * `qty_old * price_old = qty_new * price_new` with `qty_new = qty_old * r`, so `price_new = price_old / r`.
 * Dividing is the operation the repository already states as `toBaseUnitPrice = pricePerUnit / factor`.
 */
const convertBasePrice = (price: string | null, ratio: string | null): string | null => {
  if (price === null) return null
  // Nothing states how the two bases relate, so nothing can be converted; the preview blocks instead.
  if (ratio === null) return null
  if (isOne(ratio)) return trimDecimal(price)
  return trimDecimal(toBaseUnitPrice(price, ratio))
}

/**
 * The preview half and the apply half of rule R-B (unit migration, #566).
 *
 * The preview answers one question: if this item moved to that unit or collection, what would change,
 * what would be converted, and what stops it. It writes nothing, so it is safe to run as often as the
 * user likes, and the token it returns is what the apply compares against so a stale preview cannot be
 * applied by accident.
 *
 * The apply is the only path that moves an item's units, and the only path that changes a price.
 */
export function createItemUnitMigrationService(deps: ItemUnitMigrationDeps) {
  const repo = deps.repository
  const units = deps.unitRepository
  const transactions = deps.transactions ?? new DummyItemTransactionCounter()
  const permissions = deps.permissions
  const activityLog = deps.activityLog ?? new DummyItemUnitMigrationActivityLog()
  const clock = deps.clock ?? (() => new Date())

  const allowed = async (actorId: string, orgId: string): Promise<boolean> => {
    if (!permissions) return true
    const action: PermissionKey = "migrate_units:item"
    return permissions.check({ userId: actorId }, action, { orgId })
  }

  /** The units the target can convert through: its base, and base units per 1 of each unit. */
  const targetUnits = async (
    orgId: string,
    input: UnitMigrationPreviewInput,
    tx?: Tx
  ): Promise<TargetLookup> => {
    if (input.unitMode === "single") {
      const [unit] = await units.findUnitsByIds([input.baseUnitId!], tx)
      if (!unit || !unit.isActive) return { ok: false, error: Err.ITEM_UNIT_INVALID, msg: MSG.unitInvalid }
      return {
        ok: true,
        target: {
          unitMode: "single",
          baseUnitId: unit.id,
          collectionId: null,
          factors: new Map([[unit.id, "1"]]),
          unit,
        },
      }
    }
    const collection = await units.findCollection(orgId, input.unitCollectionId!, tx)
    if (!collection) {
      return { ok: false, error: Err.ITEM_UNIT_COLLECTION_INVALID, msg: MSG.collectionInvalid }
    }
    const records = await units.listCollectionUnits(collection.id, tx)
    const factors = new Map(records.map((r) => [r.unit.id, r.link.conversionFactor]))
    // A supplied factor is only for a unit the target collection does not carry yet. Where the
    // collection already states the relationship, that stored factor is the one the money uses, and a
    // request may not restate it: the ratio that reaches the price arithmetic never comes from the body.
    const supplied = input.factors ?? []
    const locked = supplied.filter((f) => factors.has(f.unitId))
    if (locked.length > 0) {
      const named = await units.findUnitsByIds(
        locked.map((f) => f.unitId),
        tx
      )
      const label = locked
        .map((f) => named.find((u) => u.id === f.unitId)?.symbol ?? f.unitId)
        .join(", ")
      return {
        ok: false,
        error: Err.ITEM_UNIT_MIGRATION_FACTOR_LOCKED,
        msg: `${MSG.factorLocked}: ${label}`,
      }
    }
    for (const f of supplied) factors.set(f.unitId, f.conversionFactor)
    return {
      ok: true,
      target: { unitMode: "collection", baseUnitId: collection.baseUnitId, collectionId: collection.id, factors },
    }
  }

  /**
   * Everything the preview reports, computed once and used by both halves. The apply recomputes it
   * against the data it is about to change: that recomputation is what the token is compared to.
   */
  const buildPreview = async (
    orgId: string,
    detail: ItemRow,
    input: UnitMigrationPreviewInput,
    tx?: Tx
  ): Promise<Result<{ target: MigrationTarget; preview: PreviewBody }, Code>> => {
    const item: Item = detail.item
    const looked = await targetUnits(orgId, input, tx)
    if (!looked.ok) return fail({ error: looked.error, msg: looked.msg })
    const target = looked.target

    const from: UnitMigrationSide = {
      unitMode: item.unitMode,
      baseUnitId: item.baseUnitId,
      unitCollectionId: item.unitCollectionId,
    }
    const to: UnitMigrationSide = {
      unitMode: target.unitMode,
      baseUnitId: target.baseUnitId,
      unitCollectionId: target.collectionId,
    }

    const baseChanges = target.baseUnitId !== item.baseUnitId
    const blockers: UnitMigrationBlocker[] = []

    // Rule R-C: the base unit cannot move once the item has any transaction.
    if (baseChanges && (await transactions.hasAny(orgId, item.id, tx))) {
      blockers.push({ code: "BASE_UNIT_LOCKED", count: 1 })
    }

    // How many new base units one old base unit is. "1" when the base unit stays.
    const ratio = baseChanges ? (target.factors.get(item.baseUnitId) ?? null) : "1"
    if (ratio === null) blockers.push({ code: "NO_CONVERSION_FACTOR", count: 1 })

    const footprint = await repo.countUnitMigrationFootprint(orgId, item.id, tx)
    const counted = await transactions.count(orgId, item.id, tx)

    // A per-unit price is money per 1 of its own unit, and that does not move when the base does, so a
    // surviving row keeps its value. A row is cleared when the target does not have its unit, and when
    // its unit is the new base unit, because a per-unit price may never name the base.
    const kept: string[] = []
    const cleared: string[] = []
    for (const row of detail.unitPrices ?? []) {
      const unitId = row.unit.id
      if (unitId !== target.baseUnitId && target.factors.has(unitId)) kept.push(unitId)
      else cleared.push(unitId)
    }

    const preview: PreviewBody = {
      from,
      to,
      factor: ratio === null ? "1" : trimDecimal(ratio),
      affected: {
        stockBalances: footprint.stockBalances,
        costLayers: footprint.costLayers,
        batches: counted.batches,
        transactionRows: counted.transactionRows,
      },
      unitPrices: { kept, cleared },
      basePrices: {
        costPrice: convertBasePrice(item.costPrice ?? null, ratio),
        sellingPrice: convertBasePrice(item.sellingPrice ?? null, ratio),
      },
      blockers,
    }

    return ok({ data: { target, preview } })
  }

  return {
    async previewUnitMigration(
      actorId: string,
      orgId: string,
      itemId: string,
      input: UnitMigrationPreviewInput
    ): Promise<Result<UnitMigrationPreview, Code>> {
      if (!(await allowed(actorId, orgId))) return fail({ error: Err.ITEM_FORBIDDEN, msg: MSG.forbidden })

      const detail = await repo.findDetail(orgId, itemId)
      if (!detail) return fail({ error: Err.ITEM_NOT_FOUND, msg: MSG.itemNotFound })

      const parsed = UnitMigrationPreviewInputSchema.safeParse(input)
      if (!parsed.success) return fail({ error: Err.ITEM_UNIT_INVALID, msg: MSG.unitInvalid })

      const built = await buildPreview(orgId, detail, parsed.data)
      if (!built.success) return built

      const expiresAt = new Date(clock().getTime() + ITEM_UNIT_MIGRATION_PREVIEW_TTL_MINUTES * 60_000)
      return ok({
        data: {
          ...built.data.preview,
          previewToken: migrationToken(itemId, built.data.preview, expiresAt),
          expiresAt: expiresAt.toISOString(),
        },
      })
    },

    /**
     * Applies a preview the user confirmed. One transaction: the item, its prices, its quantities, the
     * new collection when the target is a single unit, and the audit row all land together or not at all.
     * The preview is recomputed here and compared to the token, so anything that changed in between is a
     * refusal rather than a migration of data the user never saw.
     */
    async applyUnitMigration(
      actorId: string,
      orgId: string,
      itemId: string,
      input: UnitMigrationApply
    ): Promise<Result<UnitMigrationResult, Code>> {
      if (!(await allowed(actorId, orgId))) return fail({ error: Err.ITEM_FORBIDDEN, msg: MSG.forbidden })

      const parsed = UnitMigrationApplySchema.safeParse(input)
      if (!parsed.success) {
        return fail({ error: Err.ITEM_UNIT_MIGRATION_PREVIEW_INVALID, msg: MSG.previewInvalid })
      }

      const outcome = await repo.transaction(async (tx): Promise<Result<UnitMigrationResult, Code>> => {
        // Serializes item writes of the organization, so two applies cannot interleave.
        await repo.lockOrgItems(orgId, tx)

        const detail = await repo.findDetail(orgId, itemId, tx)
        if (!detail) return fail({ error: Err.ITEM_NOT_FOUND, msg: MSG.itemNotFound })

        const built = await buildPreview(orgId, detail, parsed.data, tx)
        if (!built.success) return built
        const { target, preview } = built.data

        if (!tokenMatches(itemId, preview, parsed.data.previewToken, clock())) {
          return fail({ error: Err.ITEM_UNIT_MIGRATION_PREVIEW_STALE, msg: MSG.previewStale })
        }
        if (preview.blockers.length > 0) {
          return fail({
            error: Err.ITEM_UNIT_MIGRATION_BLOCKED,
            msg: MSG.blocked,
            meta: { blockers: preview.blockers },
          })
        }

        // A move to a single unit creates that unit's own one-unit collection, exactly as create does.
        let toCollectionId = target.collectionId
        if (!toCollectionId) {
          const unit = target.unit
          if (!unit) return fail({ error: Err.ITEM_UNIT_INVALID, msg: MSG.unitInvalid })
          const collection = await units.insertCollection(
            { orgId, baseUnitId: unit.id, name: `${unit.name} (${unit.symbol})` },
            tx
          )
          await units.insertCollectionUnits(
            collection.id,
            [{ unitId: unit.id, conversionFactor: UNIT_BASE_CONVERSION_FACTOR }],
            tx
          )
          toCollectionId = collection.id
        }

        // Quantities follow the base unit. Rule R-C means there is nothing to convert in practice; this
        // runs anyway so the apply never depends on that.
        if (!isOne(preview.factor)) {
          await repo.convertInventoryQuantities(orgId, itemId, preview.factor, tx)
          await repo.convertCostLayerQuantities(orgId, itemId, preview.factor, tx)
        }

        const keep = new Set(preview.unitPrices.kept)
        await repo.replaceUnitPrices(
          orgId,
          itemId,
          (detail.unitPrices ?? [])
            .filter((r) => keep.has(r.unit.id))
            .map((r) => ({ unitId: r.unit.id, costPrice: r.price.costPrice, sellingPrice: r.price.sellingPrice })),
          tx
        )

        const written = await repo.updateItem(
          orgId,
          itemId,
          {
            unitMode: parsed.data.unitMode,
            baseUnitId: target.baseUnitId,
            unitCollectionId: toCollectionId,
            // The only place a stored base price changes.
            costPrice: preview.basePrices.costPrice,
            sellingPrice: preview.basePrices.sellingPrice,
          },
          tx
        )
        if (!written.ok) return fail({ error: Err.ITEM_NOT_FOUND, msg: MSG.itemNotFound })

        const row = await repo.insertUnitMigration(
          {
            orgId,
            itemId,
            fromMode: detail.item.unitMode,
            toMode: parsed.data.unitMode,
            fromBaseUnitId: detail.item.baseUnitId,
            toBaseUnitId: target.baseUnitId,
            fromCollectionId: detail.item.unitCollectionId,
            toCollectionId,
            previewSummary: preview as unknown as Record<string, unknown>,
            appliedBy: actorId,
          },
          tx
        )

        return ok({
          data: {
            id: row.id,
            itemId,
            from: preview.from,
            to: { ...preview.to, unitCollectionId: toCollectionId },
            factor: preview.factor,
            affected: preview.affected,
            basePrices: preview.basePrices,
            appliedAt: row.appliedAt.toISOString(),
          },
        })
      })

      if (!outcome.success) return outcome

      await activityLog.log({
        action: ITEM_AUDIT_EVENTS.UNIT_MIGRATED,
        actorId,
        orgId,
        resourceId: itemId,
        metadata: { from: outcome.data.from, to: outcome.data.to, factor: outcome.data.factor },
      })
      return ok({ data: outcome.data, msg: "Units migrated" })
    },
  }
}

/**
 * The token is the preview, hashed. The apply recomputes the preview and hashes it again: if the
 * data moved, the digest differs and the apply is refused as stale. Nothing is stored, so a preview
 * cannot be replayed after the item changes and there is no table to keep clean.
 */
export function migrationToken(
  itemId: string,
  preview: PreviewBody,
  expiresAt: Date
): string {
  // The expiry is inside the digest, not just beside it: a prefix that could be rewritten would make
  // the time bound advisory, and this token is the only thing standing between a preview and a write.
  const digest = createHash("sha256")
    .update(JSON.stringify({ itemId, preview, expiresAt: expiresAt.toISOString() }))
    .digest("hex")
  return `${expiresAt.toISOString()}.${digest}`
}

/** True when the token is this preview's, has not expired, and could have come from this service. */
function tokenMatches(itemId: string, preview: PreviewBody, token: string, now: Date): boolean {
  const cut = token.lastIndexOf(".")
  if (cut <= 0) return false
  const expiresAt = new Date(token.slice(0, cut))
  if (Number.isNaN(expiresAt.getTime())) return false
  if (expiresAt.getTime() <= now.getTime()) return false
  // An expiry further out than this service ever issues is refused even when the digest matches.
  const furthest = now.getTime() + ITEM_UNIT_MIGRATION_PREVIEW_TTL_MINUTES * 60_000
  if (expiresAt.getTime() > furthest) return false
  return migrationToken(itemId, preview, expiresAt) === token
}

export type ItemUnitMigrationService = ReturnType<typeof createItemUnitMigrationService>

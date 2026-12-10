import { createHash } from "node:crypto"

import {
  ITEM_UNIT_MIGRATION_PREVIEW_TTL_MINUTES,
  UnitMigrationPreviewInputSchema,
  type UnitMigrationPreviewInput,
  type UnitMigrationPreview,
  type PermissionKey,
  type UnitMigrationBlocker,
  type UnitMigrationSide,
} from "@avuny/contracts"
import type { Tx } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"

import { ItemErrorCode, type ItemErrorCode as Code } from "./item.errors.js"
import type { ItemRepository } from "./item.repository.js"
import type { PermissionChecker } from "../role/index.js"
import type { UnitCollectionRepository } from "../unit-collection/unit-collection.repository.js"

const Err = ItemErrorCode

const MSG = {
  itemNotFound: "Item not found",
  forbidden: "You do not have access to this item",
  unitInvalid: "That unit is not available in this organization",
  collectionInvalid: "That unit collection is not available in this organization",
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

export interface ItemUnitMigrationDeps {
  repository: Pick<ItemRepository, "findById" | "countUnitMigrationFootprint">
  unitRepository: Pick<
    UnitCollectionRepository,
    "findCollection" | "listCollectionUnits" | "findUnitsByIds"
  >
  transactions?: ItemTransactionCounter
  permissions?: PermissionChecker
  /** Injected so a test can pin the token's expiry instead of racing the clock. */
  clock?: () => Date
}

/**
 * The preview half of rule R-B (unit migration, #566).
 *
 * It answers one question: if this item moved to that unit or collection, what would change, what
 * would be converted, and what stops it. It writes nothing, so it is safe to run as often as the
 * user likes, and the token it returns is what the apply compares against so a stale preview cannot
 * be applied by accident.
 *
 * The conversion factor only ever matters where a move is allowed at all: a base-unit change is
 * refused once the item has any transaction (rule R-C), and a move that keeps the base unit needs no
 * conversion. So the factor is reported, and `NO_CONVERSION_FACTOR` only appears when the target
 * cannot say how the two base units relate.
 */
export function createItemUnitMigrationService(deps: ItemUnitMigrationDeps) {
  const repo = deps.repository
  const units = deps.unitRepository
  const transactions = deps.transactions ?? new DummyItemTransactionCounter()
  const permissions = deps.permissions
  const clock = deps.clock ?? (() => new Date())

  const allowed = async (actorId: string, orgId: string): Promise<boolean> => {
    if (!permissions) return true
    const action: PermissionKey = "migrate_units:item"
    return permissions.check({ userId: actorId }, action, { orgId })
  }

  /** The units the target can convert through: base first, with base units per 1 of each unit. */
  const targetUnits = async (
    orgId: string,
    input: UnitMigrationPreviewInput
  ): Promise<{ baseUnitId: string; collectionId: string | null; factors: Map<string, string> } | null> => {
    if (input.unitMode === "single") {
      const [unit] = await units.findUnitsByIds([input.baseUnitId!])
      if (!unit || !unit.isActive) return null
      return { baseUnitId: unit.id, collectionId: null, factors: new Map([[unit.id, "1"]]) }
    }
    const collection = await units.findCollection(orgId, input.unitCollectionId!)
    if (!collection) return null
    const records = await units.listCollectionUnits(collection.id)
    const factors = new Map(records.map((r) => [r.unit.id, r.conversionFactor]))
    // A unit the target collection does not have yet, with a factor the request supplied.
    for (const f of input.factors ?? []) factors.set(f.unitId, f.conversionFactor)
    return { baseUnitId: collection.baseUnitId, collectionId: collection.id, factors }
  }

  return {
    async previewUnitMigration(
      actorId: string,
      orgId: string,
      itemId: string,
      input: UnitMigrationPreviewInput
    ): Promise<Result<UnitMigrationPreview, Code>> {
      if (!(await allowed(actorId, orgId))) return fail({ error: Err.ITEM_FORBIDDEN, msg: MSG.forbidden })

      const item = await repo.findById(orgId, itemId)
      if (!item) return fail({ error: Err.ITEM_NOT_FOUND, msg: MSG.itemNotFound })

      const parsed = UnitMigrationPreviewInputSchema.safeParse(input)
      if (!parsed.success) {
        return fail({ error: Err.ITEM_UNIT_INVALID, msg: MSG.unitInvalid })
      }
      const target = await targetUnits(orgId, parsed.data)
      if (!target) {
        return fail({
          error: parsed.data.unitMode === "single" ? Err.ITEM_UNIT_INVALID : Err.ITEM_UNIT_COLLECTION_INVALID,
          msg: parsed.data.unitMode === "single" ? MSG.unitInvalid : MSG.collectionInvalid,
        })
      }

      const from: UnitMigrationSide = {
        unitMode: item.unitMode,
        baseUnitId: item.baseUnitId,
        unitCollectionId: item.unitCollectionId,
      }
      const to: UnitMigrationSide = {
        unitMode: parsed.data.unitMode,
        baseUnitId: target.baseUnitId,
        unitCollectionId: target.collectionId,
      }

      const baseChanges = target.baseUnitId !== item.baseUnitId
      const blockers: UnitMigrationBlocker[] = []

      // Rule R-C: the base unit cannot move once the item has any transaction.
      if (baseChanges && (await transactions.hasAny(orgId, itemId))) {
        blockers.push({ code: "BASE_UNIT_LOCKED", count: 1 })
      }

      // How many new base units one old base unit is. "1" when the base unit stays.
      const factor = baseChanges ? (target.factors.get(item.baseUnitId) ?? null) : "1"
      if (factor === null) blockers.push({ code: "NO_CONVERSION_FACTOR", count: 1 })

      const footprint = await repo.countUnitMigrationFootprint(orgId, itemId)
      const counted = await transactions.count(orgId, itemId)

      const unitPrices = { kept: [] as string[], converted: [] as string[], cleared: [] as string[] }
      for (const row of item.unitPrices ?? []) {
        if (row.unit.id === target.baseUnitId) unitPrices.kept.push(row.unit.id)
        else if (target.factors.has(row.unit.id)) unitPrices.converted.push(row.unit.id)
        else unitPrices.cleared.push(row.unit.id)
      }

      const preview: Omit<UnitMigrationPreview, "previewToken" | "expiresAt"> = {
        from,
        to,
        factor: factor ?? "1",
        affected: {
          stockBalances: footprint.stockBalances,
          costLayers: footprint.costLayers,
          batches: counted.batches,
          transactionRows: counted.transactionRows,
        },
        unitPrices,
        blockers,
      }

      const expiresAt = new Date(clock().getTime() + ITEM_UNIT_MIGRATION_PREVIEW_TTL_MINUTES * 60_000)
      return ok({
        data: {
          ...preview,
          previewToken: migrationToken(itemId, preview, expiresAt),
          expiresAt: expiresAt.toISOString(),
        },
      })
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
  preview: Omit<UnitMigrationPreview, "previewToken" | "expiresAt">,
  expiresAt: Date
): string {
  const digest = createHash("sha256")
    .update(JSON.stringify({ itemId, preview }))
    .digest("hex")
  return `${expiresAt.toISOString()}.${digest}`
}

export type ItemUnitMigrationService = ReturnType<typeof createItemUnitMigrationService>

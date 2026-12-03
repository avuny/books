import { and, eq, inArray } from "drizzle-orm"
import { items, warehouses } from "@avuny/db"
import type { ReconciliationRun } from "@avuny/contracts"
import type { db as Db } from "../../db.js"

const CHUNK = 200

/** Read only: current display names of items and warehouses, scoped to the organization. */
export function createNameReader(db: typeof Db) {
  return async function names(orgId: string, itemIds: readonly string[], warehouseIds: readonly string[]) {
    const itemNames = new Map<string, string>()
    const warehouseNames = new Map<string, string>()
    for (let i = 0; i < itemIds.length; i += CHUNK) {
      const rows = await db
        .select({ id: items.id, name: items.name })
        .from(items)
        .where(and(eq(items.orgId, orgId), inArray(items.id, itemIds.slice(i, i + CHUNK))))
      for (const r of rows) itemNames.set(r.id, r.name)
    }
    for (let i = 0; i < warehouseIds.length; i += CHUNK) {
      const rows = await db
        .select({ id: warehouses.id, name: warehouses.name })
        .from(warehouses)
        .where(and(eq(warehouses.orgId, orgId), inArray(warehouses.id, warehouseIds.slice(i, i + CHUNK))))
      for (const r of rows) warehouseNames.set(r.id, r.name)
    }
    return { items: itemNames, warehouses: warehouseNames }
  }
}

export type NameReader = ReturnType<typeof createNameReader>

/** Adds display names to the lines of a run. Pure. Unknown ids get null, the id stays. */
export function withNames(
  run: ReconciliationRun,
  names: { items: ReadonlyMap<string, string>; warehouses: ReadonlyMap<string, string> }
): ReconciliationRun {
  return {
    ...run,
    lines: run.lines.map((l) => ({
      ...l,
      itemName: l.itemId ? (names.items.get(l.itemId) ?? null) : null,
      warehouseName: l.warehouseId ? (names.warehouses.get(l.warehouseId) ?? null) : null,
    })),
  }
}

/** Looks up the names for a run and returns it with names. A failed lookup returns the run unchanged. */
export async function enrichRun(
  read: NameReader | undefined,
  orgId: string,
  run: ReconciliationRun | null
): Promise<ReconciliationRun | null> {
  if (!run || !read) return run
  const itemIds = [...new Set(run.lines.map((l) => l.itemId).filter((x): x is string => !!x))]
  const warehouseIds = [...new Set(run.lines.map((l) => l.warehouseId).filter((x): x is string => !!x))]
  try {
    return withNames(run, await read(orgId, itemIds, warehouseIds))
  } catch {
    return run
  }
}

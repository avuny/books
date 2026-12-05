import { describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import {
  APP_MODULE_CATALOG,
  APP_WIDGET_CATALOG,
  appCatalogVersion,
} from "@avuny/contracts/app-catalog"
import {
  appCatalogSnapshotModules,
  appCatalogSnapshots,
  appCatalogSnapshotWidgets,
} from "@avuny/db"
import { db } from "../../db.js"
import { syncAppCatalogSnapshots } from "./app-catalog.seed.js"

/**
 * SPEC 5.3 over the real migrated schema (global setup migrates and seeds an
 * empty database per run, so the first sync here is always the first write).
 */
describe("syncAppCatalogSnapshots", () => {
  it("creates one current immutable generation with every code entry", async () => {
    const summary = await syncAppCatalogSnapshots(db)
    expect(summary.status).toBe("created")
    expect(summary.version).toBe(appCatalogVersion())
    expect(summary.modules).toBe(APP_MODULE_CATALOG.length)
    expect(summary.widgets).toBe(APP_WIDGET_CATALOG.length)
    expect(summary.carriedRetired).toBe(0)

    const snapshots = await db.select().from(appCatalogSnapshots)
    expect(snapshots).toHaveLength(1)
    expect(snapshots[0]!.isCurrent).toBe(true)

    const moduleRows = await db
      .select()
      .from(appCatalogSnapshotModules)
      .where(eq(appCatalogSnapshotModules.snapshotId, summary.snapshotId))
    expect(moduleRows).toHaveLength(APP_MODULE_CATALOG.length)
    expect(new Set(moduleRows.map((r) => r.key))).toEqual(
      new Set(APP_MODULE_CATALOG.map((e) => e.key))
    )
    expect(moduleRows.every((r) => r.status === "released")).toBe(true)

    const widgetRows = await db
      .select()
      .from(appCatalogSnapshotWidgets)
      .where(eq(appCatalogSnapshotWidgets.snapshotId, summary.snapshotId))
    expect(widgetRows).toHaveLength(APP_WIDGET_CATALOG.length)
  })

  it("is idempotent: an unchanged catalog writes nothing", async () => {
    const first = await syncAppCatalogSnapshots(db)
    const second = await syncAppCatalogSnapshots(db)
    expect(second.status).toBe("unchanged")
    expect(second.snapshotId).toBe(first.snapshotId)
    const snapshots = await db.select().from(appCatalogSnapshots)
    expect(snapshots).toHaveLength(1)
  })

  it("changed catalog: new generation, pointer moves, removed keys retire", async () => {
    const first = await syncAppCatalogSnapshots(db)

    const removedKey = APP_MODULE_CATALOG[0]!.key
    const changed = {
      ...APP_MODULE_CATALOG[1]!,
      description: { en: "Changed description", ar: "وصف معدّل" },
    }
    const nextModules = [
      changed,
      ...APP_MODULE_CATALOG.slice(2),
    ]
    const nextVersion = appCatalogVersion(nextModules, APP_WIDGET_CATALOG)

    const second = await syncAppCatalogSnapshots(db, {
      version: nextVersion,
      modules: nextModules,
    })
    expect(second.status).toBe("created")
    expect(second.snapshotId).not.toBe(first.snapshotId)
    expect(second.carriedRetired).toBe(1)

    const snapshots = await db.select().from(appCatalogSnapshots)
    expect(snapshots).toHaveLength(2)
    const byId = new Map(snapshots.map((s) => [s.id, s]))
    expect(byId.get(first.snapshotId)!.isCurrent).toBe(false)
    expect(byId.get(second.snapshotId)!.isCurrent).toBe(true)
    expect(byId.get(second.snapshotId)!.version).toBe(nextVersion)

    const rows = await db
      .select()
      .from(appCatalogSnapshotModules)
      .where(eq(appCatalogSnapshotModules.snapshotId, second.snapshotId))
    // Every code entry released, plus the removed key carried as retired.
    expect(rows).toHaveLength(nextModules.length + 1)
    const retired = rows.filter((r) => r.status === "retired")
    expect(retired.map((r) => r.key)).toEqual([removedKey])
    expect((retired[0]!.entry as { key: string }).key).toBe(removedKey)
    const changedRow = rows.find((r) => r.key === changed.key)!
    expect((changedRow.entry as { description: { en: string } }).description.en).toBe(
      "Changed description"
    )

    // History is immutable: the first generation still holds the old payload.
    const oldRows = await db
      .select()
      .from(appCatalogSnapshotModules)
      .where(eq(appCatalogSnapshotModules.snapshotId, first.snapshotId))
    expect(oldRows).toHaveLength(APP_MODULE_CATALOG.length)
    const oldChanged = oldRows.find((r) => r.key === changed.key)!
    expect(
      (oldChanged.entry as { description: { en: string } }).description.en
    ).toBe(APP_MODULE_CATALOG[1]!.description.en)
  })

  it("a hash seen before reinstates its generation instead of colliding", async () => {
    // The suite shares one migrated database, so assert on ids and deltas.
    const before = (await db.select().from(appCatalogSnapshots)).length
    const first = await syncAppCatalogSnapshots(db)

    const nextModules = APP_MODULE_CATALOG.slice(1)
    const nextVersion = appCatalogVersion(nextModules, APP_WIDGET_CATALOG)
    const second = await syncAppCatalogSnapshots(db, {
      version: nextVersion,
      modules: nextModules,
    })
    expect(second.status).toBe("created")

    // The catalog reverts to the first hash: reuse the immutable generation.
    const third = await syncAppCatalogSnapshots(db)
    expect(third.status).toBe("reinstated")
    expect(third.snapshotId).toBe(first.snapshotId)

    const snapshots = await db.select().from(appCatalogSnapshots)
    expect(snapshots).toHaveLength(before + 1)
    const byId = new Map(snapshots.map((s) => [s.id, s]))
    expect(byId.get(first.snapshotId)!.isCurrent).toBe(true)
    expect(byId.get(second.snapshotId)!.isCurrent).toBe(false)

    // Idempotent again on the same hash.
    const fourth = await syncAppCatalogSnapshots(db)
    expect(fourth.status).toBe("unchanged")
    expect(fourth.snapshotId).toBe(first.snapshotId)
    expect(await db.select().from(appCatalogSnapshots)).toHaveLength(before + 1)
  })
})

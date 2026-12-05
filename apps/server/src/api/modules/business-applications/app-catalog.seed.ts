import { eq } from "drizzle-orm"
import {
  APP_MODULE_CATALOG,
  APP_WIDGET_CATALOG,
  appCatalogVersion,
  type AppModuleCatalogEntry,
  type AppWidgetCatalogEntry,
} from "@avuny/contracts/app-catalog"
import {
  appCatalogSnapshotModules,
  appCatalogSnapshots,
  appCatalogSnapshotWidgets,
  type DB,
  type Tx,
} from "@avuny/db"

export interface AppCatalogSeedSummary {
  /**
   * `unchanged` when the code catalog hash matches the current snapshot.
   * `reinstated` when the hash matches an OLDER generation (a revert or a
   * re-landed catalog): the existing immutable row becomes current again
   * instead of colliding on the unique version.
   */
  status: "unchanged" | "created" | "reinstated"
  version: string
  snapshotId: string
  modules: number
  widgets: number
  /** Keys a previous snapshot shipped that code no longer defines. */
  carriedRetired: number
}

/**
 * Seed-owned catalog snapshot sync (Business Applications SPEC 5.3).
 * Idempotent: safe on every deploy.
 * - Unchanged deterministic version: no writes.
 * - Changed catalog: one NEW immutable snapshot generation (entries plus the
 *   previous generation's removed keys carried as `retired`, SPEC 5.3 rule 6)
 *   and the current pointer moves to it. Older generations are never edited.
 * - Never touches Business Applications, drafts, published versions, modes,
 *   sections, assignments or org assignments (SPEC 5.3 rule 5): those are
 *   admin-owned data and this function writes only the snapshot tables.
 */
export async function syncAppCatalogSnapshots(
  db: DB,
  {
    version = appCatalogVersion(),
    modules = APP_MODULE_CATALOG,
    widgets = APP_WIDGET_CATALOG,
  }: {
    version?: string
    modules?: readonly AppModuleCatalogEntry[]
    widgets?: readonly AppWidgetCatalogEntry[]
  } = {}
): Promise<AppCatalogSeedSummary> {
  return db.transaction(async (tx: Tx) => {
    const [current] = await tx
      .select()
      .from(appCatalogSnapshots)
      .where(eq(appCatalogSnapshots.isCurrent, true))
      .limit(1)

    if (current && current.version === version) {
      return {
        status: "unchanged",
        version,
        snapshotId: current.id,
        modules: current.moduleCount,
        widgets: current.widgetCount,
        carriedRetired: 0,
      }
    }

    // A hash the catalog has seen before (revert PR, re-landed feature) must
    // not collide on the unique version: reuse the immutable generation and
    // move the current pointer back to it.
    const [existing] = await tx
      .select()
      .from(appCatalogSnapshots)
      .where(eq(appCatalogSnapshots.version, version))
      .limit(1)
    if (existing) {
      if (current) {
        await tx
          .update(appCatalogSnapshots)
          .set({ isCurrent: false })
          .where(eq(appCatalogSnapshots.id, current.id))
      }
      await tx
        .update(appCatalogSnapshots)
        .set({ isCurrent: true })
        .where(eq(appCatalogSnapshots.id, existing.id))
      return {
        status: "reinstated",
        version,
        snapshotId: existing.id,
        modules: existing.moduleCount,
        widgets: existing.widgetCount,
        carriedRetired: 0,
      }
    }

    const codeModuleKeys = new Set(modules.map((m) => m.key))
    const codeWidgetKeys = new Set(widgets.map((w) => w.key))

    let retiredModules: { key: string; entry: unknown }[] = []
    let retiredWidgets: { key: string; entry: unknown }[] = []
    if (current) {
      const previousModules = await tx
        .select()
        .from(appCatalogSnapshotModules)
        .where(eq(appCatalogSnapshotModules.snapshotId, current.id))
      retiredModules = previousModules
        .filter((r) => r.status === "released" && !codeModuleKeys.has(r.key))
        .map((r) => ({ key: r.key, entry: r.entry }))
      const previousWidgets = await tx
        .select()
        .from(appCatalogSnapshotWidgets)
        .where(eq(appCatalogSnapshotWidgets.snapshotId, current.id))
      retiredWidgets = previousWidgets
        .filter((r) => r.status === "released" && !codeWidgetKeys.has(r.key))
        .map((r) => ({ key: r.key, entry: r.entry }))
    }

    if (current) {
      await tx
        .update(appCatalogSnapshots)
        .set({ isCurrent: false })
        .where(eq(appCatalogSnapshots.id, current.id))
    }

    const [snapshot] = await tx
      .insert(appCatalogSnapshots)
      .values({
        version,
        moduleCount: modules.length,
        widgetCount: widgets.length,
        isCurrent: true,
      })
      .returning()
    if (!snapshot) {
      throw new Error("app-catalog snapshot insert returned no row")
    }

    const moduleRows = [
      ...modules.map((entry) => ({
        snapshotId: snapshot.id,
        key: entry.key,
        status: "released",
        entry,
      })),
      ...retiredModules.map((r) => ({
        snapshotId: snapshot.id,
        key: r.key,
        status: "retired",
        entry: r.entry,
      })),
    ]
    if (moduleRows.length > 0) {
      await tx.insert(appCatalogSnapshotModules).values(moduleRows)
    }

    const widgetRows = [
      ...widgets.map((entry) => ({
        snapshotId: snapshot.id,
        key: entry.key,
        status: "released",
        entry,
      })),
      ...retiredWidgets.map((r) => ({
        snapshotId: snapshot.id,
        key: r.key,
        status: "retired",
        entry: r.entry,
      })),
    ]
    if (widgetRows.length > 0) {
      await tx.insert(appCatalogSnapshotWidgets).values(widgetRows)
    }

    return {
      status: "created",
      version,
      snapshotId: snapshot.id,
      modules: modules.length,
      widgets: widgets.length,
      carriedRetired: retiredModules.length + retiredWidgets.length,
    }
  })
}

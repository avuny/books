import { and, eq, notInArray } from "drizzle-orm"
import type {
  CatalogFeatureDefinition,
  CatalogLimitDefinition,
  CatalogModuleDefinition,
} from "@avuny/contracts/entitlement"
import {
  catalogFeatures,
  catalogLimits,
  catalogModules,
  type DB,
  type Tx,
} from "@avuny/db"

export interface CatalogInput {
  modules: readonly CatalogModuleDefinition[]
  features: readonly CatalogFeatureDefinition[]
  limits: readonly CatalogLimitDefinition[]
}

export interface CatalogSyncSummary {
  inserted: number
  updated: number
  deactivated: number
  reactivated: number
}

/**
 * Syncs the code catalog into the `catalog_*` tables (PAC7). The caller passes the catalog, so this
 * code names no product module.
 * - New key: inserted with its display defaults.
 * - Known key: only the structural columns (`enforced_by`, value shape, `is_active`) are updated.
 *   The admin-owned display columns (label, description, icon, sort, visibility, default on) are
 *   never overwritten.
 * - Key code no longer defines: kept with `is_active = false` (plans may still mention it).
 */
export async function syncCatalog(
  tx: DB | Tx,
  input: CatalogInput
): Promise<CatalogSyncSummary> {
  const summary: CatalogSyncSummary = {
    inserted: 0,
    updated: 0,
    deactivated: 0,
    reactivated: 0,
  }

  const existingModules = await tx.select().from(catalogModules)
  for (const m of input.modules) {
    const row = existingModules.find((r) => r.key === m.key)
    if (!row) {
      await tx.insert(catalogModules).values({
        key: m.key,
        moduleKey: m.moduleKey,
        label: m.label,
        enforcedBy: m.enforcedBy,
        defaultOn: m.defaultOn,
        showLocked: m.showLocked,
        sort: m.sort,
      })
      summary.inserted += 1
    } else if (!row.isActive || row.enforcedBy !== m.enforcedBy) {
      await tx
        .update(catalogModules)
        .set({ isActive: true, enforcedBy: m.enforcedBy })
        .where(eq(catalogModules.id, row.id))
      if (!row.isActive) summary.reactivated += 1
      else summary.updated += 1
    }
  }

  const existingFeatures = await tx.select().from(catalogFeatures)
  for (const f of input.features) {
    const row = existingFeatures.find((r) => r.key === f.key)
    const structural = {
      valueType: f.valueType,
      enumValues: [...(f.enumValues ?? [])],
      defaultValue: f.defaultValue,
      enforcedBy: f.enforcedBy,
      isActive: true,
    }
    if (!row) {
      await tx
        .insert(catalogFeatures)
        .values({ key: f.key, label: f.label, sort: f.sort, ...structural })
      summary.inserted += 1
    } else if (
      !row.isActive ||
      row.valueType !== structural.valueType ||
      row.enforcedBy !== structural.enforcedBy ||
      JSON.stringify(row.enumValues) !==
        JSON.stringify(structural.enumValues) ||
      JSON.stringify(row.defaultValue) !==
        JSON.stringify(structural.defaultValue)
    ) {
      await tx
        .update(catalogFeatures)
        .set(structural)
        .where(eq(catalogFeatures.id, row.id))
      if (!row.isActive) summary.reactivated += 1
      else summary.updated += 1
    }
  }

  const existingLimits = await tx.select().from(catalogLimits)
  for (const l of input.limits) {
    const row = existingLimits.find((r) => r.key === l.key)
    const structural = {
      unit: l.unit,
      scope: l.scope ?? null,
      defaultValue: l.defaultValue,
      enforcedBy: l.enforcedBy,
      isActive: true,
    }
    if (!row) {
      await tx
        .insert(catalogLimits)
        .values({ key: l.key, label: l.label, sort: l.sort, ...structural })
      summary.inserted += 1
    } else if (
      !row.isActive ||
      row.unit !== structural.unit ||
      row.scope !== structural.scope ||
      row.defaultValue !== structural.defaultValue ||
      row.enforcedBy !== structural.enforcedBy
    ) {
      await tx
        .update(catalogLimits)
        .set(structural)
        .where(eq(catalogLimits.id, row.id))
      if (!row.isActive) summary.reactivated += 1
      else summary.updated += 1
    }
  }

  // Keys code no longer defines stay, switched off. `""` keeps the list non-empty for SQL.
  const keep = (keys: readonly string[]) => (keys.length ? [...keys] : [""])
  const goneModules = await tx
    .update(catalogModules)
    .set({ isActive: false })
    .where(
      and(
        eq(catalogModules.isActive, true),
        notInArray(catalogModules.key, keep(input.modules.map((m) => m.key)))
      )
    )
    .returning({ id: catalogModules.id })
  const goneFeatures = await tx
    .update(catalogFeatures)
    .set({ isActive: false })
    .where(
      and(
        eq(catalogFeatures.isActive, true),
        notInArray(catalogFeatures.key, keep(input.features.map((f) => f.key)))
      )
    )
    .returning({ id: catalogFeatures.id })
  const goneLimits = await tx
    .update(catalogLimits)
    .set({ isActive: false })
    .where(
      and(
        eq(catalogLimits.isActive, true),
        notInArray(catalogLimits.key, keep(input.limits.map((l) => l.key)))
      )
    )
    .returning({ id: catalogLimits.id })
  summary.deactivated =
    goneModules.length + goneFeatures.length + goneLimits.length
  return summary
}

import { eq } from "drizzle-orm"
import {
  catalogFeatures,
  catalogLimits,
  catalogModules,
  planEntitlements,
  type DB,
  type Tx,
} from "@avuny/db"
import type { Entries, KeyInfoMap } from "./plan-diff.js"

type Exec = DB | Tx

/** What each catalog key means (kind, enum order, default), read from the catalog tables. */
export async function loadKeyInfo(tx: Exec): Promise<KeyInfoMap> {
  const [m, f, l] = await Promise.all([
    tx.select({ key: catalogModules.key }).from(catalogModules),
    tx.select().from(catalogFeatures),
    tx.select().from(catalogLimits),
  ])
  const map = new Map<string, import("./plan-diff.js").KeyInfo>()
  for (const r of m)
    map.set(r.key, { kind: "bool", enumValues: [], defaultValue: false })
  for (const r of f)
    map.set(r.key, {
      kind: r.valueType === "enum" ? "enum" : "bool",
      enumValues: r.enumValues,
      defaultValue: r.defaultValue,
    })
  for (const r of l)
    map.set(r.key, {
      kind: "limit",
      enumValues: [],
      defaultValue: r.defaultValue,
    })
  return map
}

/** The entries of one plan version as a lookup. */
export async function loadVersionEntries(
  tx: Exec,
  versionId: string
): Promise<Entries> {
  const rows = await tx
    .select({ key: planEntitlements.key, value: planEntitlements.value })
    .from(planEntitlements)
    .where(eq(planEntitlements.planVersionId, versionId))
  return Object.fromEntries(rows.map((r) => [r.key, r.value]))
}

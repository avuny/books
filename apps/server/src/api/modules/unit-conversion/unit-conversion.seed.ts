import { and, eq, inArray, isNull } from "drizzle-orm"
import { SYSTEM_UNIT_CONVERSIONS, type SystemUnitConversionDefinition } from "@avuny/contracts"
import { organizations, unitConversions, units, type DB, type Tx } from "@avuny/db"

/**
 * Seeds the standard conversion rules (SYSTEM_UNIT_CONVERSIONS) for ONE organization.
 * Insert-only (`on conflict do nothing`): a rule the organization edited or disabled is never
 * touched, and a rule it deleted comes back only on the next deploy sync. Returns how many
 * rules were inserted. Skips a rule when one of its system units is missing.
 */
export async function seedUnitConversionDefaults(
  db: DB | Tx,
  orgId: string,
  definitions: readonly SystemUnitConversionDefinition[] = SYSTEM_UNIT_CONVERSIONS
): Promise<number> {
  const symbols = [...new Set(definitions.flatMap((d) => [d.from, d.to]))]
  if (!symbols.length) return 0
  const systemUnits = await db
    .select({ id: units.id, symbol: units.symbol })
    .from(units)
    .where(and(isNull(units.orgId), inArray(units.symbol, symbols)))
  const bySymbol = new Map(systemUnits.map((u) => [u.symbol, u.id]))
  const values = definitions.flatMap((d) => {
    const fromUnitId = bySymbol.get(d.from)
    const toUnitId = bySymbol.get(d.to)
    return fromUnitId && toUnitId ? [{ orgId, fromUnitId, toUnitId, factor: d.factor }] : []
  })
  if (!values.length) return 0
  // Never add a rule whose reverse pair the organization already has (one row covers both ways).
  const existing = await db
    .select({ from: unitConversions.fromUnitId, to: unitConversions.toUnitId })
    .from(unitConversions)
    .where(eq(unitConversions.orgId, orgId))
  const taken = new Set(existing.flatMap((r) => [`${r.from}:${r.to}`, `${r.to}:${r.from}`]))
  const fresh = values.filter((v) => !taken.has(`${v.fromUnitId}:${v.toUnitId}`))
  if (!fresh.length) return 0
  const rows = await db
    .insert(unitConversions)
    .values(fresh)
    .onConflictDoNothing()
    .returning({ id: unitConversions.id })
  return rows.length
}

/** Deploy-time sync: every organization gets the standard rules it is missing. Idempotent. */
export async function syncUnitConversions(db: DB): Promise<{ organizations: number; inserted: number }> {
  const orgs = await db.select({ id: organizations.id }).from(organizations)
  let inserted = 0
  for (const org of orgs) inserted += await seedUnitConversionDefaults(db, org.id)
  return { organizations: orgs.length, inserted }
}

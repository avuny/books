import { and, eq, sql } from "drizzle-orm"
import { organizationUsageCounters, type DB, type Tx } from "@avuny/db"

/**
 * Usage counters for limits that count things over time or in total (D8): issued documents per
 * month and stored bytes. The limit value comes from the entitlement port, the counter lives here.
 * `consume` is one atomic statement, so two parallel requests cannot both pass the limit (R11).
 */

type Exec = DB | Tx

/** Period key for monthly counters, `YYYY-MM` in the organization's timezone. */
export function monthPeriod(now: Date, timeZone = "UTC"): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ""
  return `${get("year")}-${get("month")}`
}

export type ConsumeResult =
  { ok: true; used: number } | { ok: false; limit: number; used: number }

/**
 * Adds `amount` to the counter when the result stays within `limit` (`null` = unlimited).
 * Run it in the same transaction as the action it counts, so a rollback gives the usage back.
 */
export async function consumeUsage(
  tx: Exec,
  input: {
    orgId: string
    key: string
    amount: number
    limit: number | null
    period?: string
  }
): Promise<ConsumeResult> {
  const period = input.period ?? ""
  const { orgId, key, amount, limit } = input
  if (limit !== null && amount > limit) {
    return { ok: false, limit, used: await readUsage(tx, orgId, key, period) }
  }
  const rows = await tx
    .insert(organizationUsageCounters)
    .values({ orgId, key, period, used: amount })
    .onConflictDoUpdate({
      target: [
        organizationUsageCounters.orgId,
        organizationUsageCounters.key,
        organizationUsageCounters.period,
      ],
      set: {
        used: sql`${organizationUsageCounters.used} + ${amount}`,
        updatedAt: sql`now()`,
      },
      setWhere:
        limit === null
          ? undefined
          : sql`${organizationUsageCounters.used} + ${amount} <= ${limit}`,
    })
    .returning({ used: organizationUsageCounters.used })
  if (rows[0]) return { ok: true, used: Number(rows[0].used) }
  return {
    ok: false,
    limit: limit as number,
    used: await readUsage(tx, orgId, key, period),
  }
}

/** Gives usage back (a deleted file). Never goes below zero. */
export async function releaseUsage(
  tx: Exec,
  input: { orgId: string; key: string; amount: number; period?: string }
): Promise<void> {
  await tx
    .update(organizationUsageCounters)
    .set({
      used: sql`greatest(${organizationUsageCounters.used} - ${input.amount}, 0)`,
      updatedAt: sql`now()`,
    })
    .where(
      and(
        eq(organizationUsageCounters.orgId, input.orgId),
        eq(organizationUsageCounters.key, input.key),
        eq(organizationUsageCounters.period, input.period ?? "")
      )
    )
}

export async function readUsage(
  tx: Exec,
  orgId: string,
  key: string,
  period = ""
): Promise<number> {
  const [row] = await tx
    .select({ used: organizationUsageCounters.used })
    .from(organizationUsageCounters)
    .where(
      and(
        eq(organizationUsageCounters.orgId, orgId),
        eq(organizationUsageCounters.key, key),
        eq(organizationUsageCounters.period, period)
      )
    )
  return row ? Number(row.used) : 0
}

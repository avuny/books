import type { DB } from "@avuny/db"
import { monthPeriod, readUsage } from "@avuny/entitlements"

/**
 * Usage beside the resolved limits (A4-01, PA-R14). Only two kinds of counter exist: the member
 * count from `organization_users`, and the ledger counters that `consumeUsage` writes in
 * `@avuny/entitlements` (monthly documents, stored bytes). Anything else is a cap rather than a
 * running total, so it reports `used: null` instead of a zero that would read as "nothing used".
 */

export interface LimitUsage {
  used: number | null
  /** `YYYY-MM` for a monthly counter, null for a running total or no counter. */
  usedPeriod: string | null
}

/** The member counter is read from organization_users, not from the usage ledger. */
const USERS_LIMIT_KEY = "limit.users"

/** Ledger keys that count a running total rather than a monthly period. */
const TOTAL_COUNTER_KEYS = new Set(["limit.storage_bytes"])

export type LimitCounter = "members" | "total" | "monthly" | null

/** Which counter, if any, backs a limit key. Pure, so the mapping is easy to test on its own. */
export function counterFor(key: string): LimitCounter {
  if (key === USERS_LIMIT_KEY) return "members"
  if (TOTAL_COUNTER_KEYS.has(key)) return "total"
  if (key.endsWith("_per_month")) return "monthly"
  return null
}

export async function readLimitUsage(
  db: DB,
  input: {
    orgId: string
    /** The organization's timezone decides which month a monthly counter belongs to. */
    timezone: string
    keys: string[]
    /** Active organization users: the counter behind `limit.users`. */
    activeMembers: number
    now?: Date
  }
): Promise<Map<string, LimitUsage>> {
  const period = monthPeriod(input.now ?? new Date(), input.timezone)
  const out = new Map<string, LimitUsage>()
  for (const key of input.keys) {
    const counter = counterFor(key)
    if (counter === "members") {
      out.set(key, { used: input.activeMembers, usedPeriod: null })
    } else if (counter === "total") {
      out.set(key, {
        used: await readUsage(db, input.orgId, key),
        usedPeriod: null,
      })
    } else if (counter === "monthly") {
      out.set(key, {
        used: await readUsage(db, input.orgId, key, period),
        usedPeriod: period,
      })
    } else {
      out.set(key, { used: null, usedPeriod: null })
    }
  }
  return out
}

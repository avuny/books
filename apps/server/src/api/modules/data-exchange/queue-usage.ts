import { eq, sql } from "drizzle-orm"
import { dataExchangeQueueUsage } from "@avuny/db"
import type { db as Db } from "../../db.js"
import { FREE_PLAN, queueMessagesLeft } from "./free-plan-budget.js"
import type { QueueSender } from "./queue-worker.js"

/**
 * Per-day counter of queue messages sent by the import/export drivers (free-plan.md section 2).
 * The day is the UTC date, because Cloudflare resets the Queues daily operations at 00:00 UTC.
 * Counting is best effort: a failed count never blocks a send, it is logged and the message still goes.
 * Only messages this code sends are counted. Retries and redeliveries by Cloudflare are not, which is
 * what the 30% reserve in free-plan-budget.ts is for.
 */
export interface QueueUsage {
  /** Messages sent so far on the UTC day of `now`. */
  messagesToday(now: Date): Promise<number>
  /** Adds `n` sent messages to the UTC day of `now`. */
  add(n: number, now: Date): Promise<void>
}

export const utcDay = (now: Date): string => now.toISOString().slice(0, 10)

export function createQueueUsage(db: typeof Db): QueueUsage {
  return {
    async messagesToday(now) {
      const rows = await db
        .select({ messages: dataExchangeQueueUsage.messages })
        .from(dataExchangeQueueUsage)
        .where(eq(dataExchangeQueueUsage.day, utcDay(now)))
      return rows[0]?.messages ?? 0
    },
    async add(n, now) {
      if (n <= 0) return
      await db
        .insert(dataExchangeQueueUsage)
        .values({ day: utcDay(now), messages: n })
        .onConflictDoUpdate({
          target: dataExchangeQueueUsage.day,
          set: { messages: sql`${dataExchangeQueueUsage.messages} + ${n}`, updatedAt: sql`now()` },
        })
    },
  }
}

/**
 * Messages the queue may still carry today: the budget left after what was sent, at 3 operations per
 * message (write, read, delete), with the reserve kept for retries.
 */
export async function messagesLeftToday(usage: QueueUsage, now: Date): Promise<number> {
  return queueMessagesLeft((await usage.messagesToday(now)) * FREE_PLAN.queueOpsPerMessage)
}

/** A sender that counts each message it sent. A failing count is logged and ignored. */
export function countingSender(
  sender: QueueSender,
  usage: QueueUsage,
  log: (event: string, data: Record<string, unknown>) => void = () => {},
  clock: () => Date = () => new Date(),
): QueueSender {
  return {
    async send(body, options) {
      const result = await sender.send(body, options)
      try {
        await usage.add(1, clock())
      } catch (error) {
        log("data-exchange.queue.count-failed", { error: error instanceof Error ? error.message : "unknown" })
      }
      return result
    },
  }
}

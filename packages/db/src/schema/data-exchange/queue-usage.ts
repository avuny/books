import { sql } from "drizzle-orm"
import { check, date, integer, pgTable } from "drizzle-orm/pg-core"
import { timestamptz } from "../_helpers.js"

/**
 * Queue messages sent per UTC day by the import/export drivers (free-plan.md). One row per day, for the whole
 * platform (the Cloudflare daily limit is per account, not per organization). Rows are small and may be
 * deleted after a few days.
 */
export const dataExchangeQueueUsage = pgTable(
  "data_exchange_queue_usage",
  {
    day: date("day", { mode: "string" }).primaryKey(),
    messages: integer("messages").notNull().default(0),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (t) => [check("ck_data_exchange_queue_usage_messages", sql`${t.messages} >= 0`)],
)

import { index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core"
import { pk, timestamps, timestamptz } from "../_helpers.js"
import { platformAdmins } from "./admins.js"

/**
 * SEED_CHANGE_REQUESTS (A3-03, Q19b): a proposed change to the default grants of one built-in
 * tenant role. It is never applied from the database. It stores the operations, shows the diff
 * against the role definition in code and exports a patch for the registry. `status` is open,
 * exported or closed. `ops` is validated by the contracts package before it is written.
 */
export const seedChangeRequests = pgTable(
  "seed_change_requests",
  {
    id: pk(),
    roleName: text("role_name").notNull(),
    title: text("title").notNull(),
    reason: text("reason").notNull(),
    ops: jsonb("ops").notNull(),
    status: text("status").$type<"open" | "exported" | "closed">().notNull().default("open"),
    exportedAt: timestamptz("exported_at"),
    createdBy: uuid("created_by").references(() => platformAdmins.id, {
      onDelete: "set null",
    }),
    ...timestamps(),
  },
  (t) => [index("seed_change_requests_status_idx").on(t.status)]
)

export type SeedChangeRequest = typeof seedChangeRequests.$inferSelect

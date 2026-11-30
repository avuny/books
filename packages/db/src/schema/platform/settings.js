import { jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { timestamps } from "../_helpers.js";
import { platformAdmins } from "./admins.js";
/**
 * PLATFORM_SETTINGS: named, validated platform-wide settings stored as data, edited in the admin
 * app (owner rule: nothing hardcoded). Examples: `billing.lifecycle` (grace days, dunning offsets).
 * The code owns the schema and the fallback default of each key; the row only overrides it.
 */
export const platformSettings = pgTable("platform_settings", {
    key: text("key").primaryKey(),
    value: jsonb("value").notNull(),
    updatedBy: uuid("updated_by").references(() => platformAdmins.id, { onDelete: "set null" }),
    ...timestamps(),
});

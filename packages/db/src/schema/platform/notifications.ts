import { sql } from "drizzle-orm"
import { check, index, pgTable, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import { pk, timestamps, timestamptz } from "../_helpers.js"
import { organizations } from "../organization/organizations.js"
import { platformAdmins } from "./admins.js"

/**
 * NOTIFICATION_TEMPLATES (A6-03, PLATFORM-ADMIN-SPEC 7.3): admin-edited text per template key and
 * locale. The code owns which keys exist and which variables each allows, and a starter default;
 * a row here overrides the default. Variables outside the allowed list are rejected at save.
 */
export const notificationTemplates = pgTable(
  "notification_templates",
  {
    key: text("key").notNull(),
    locale: text("locale").notNull(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    updatedBy: uuid("updated_by").references(() => platformAdmins.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [
    primaryKey({ columns: [t.key, t.locale] }),
    check("notification_templates_locale_chk", sql`${t.locale} in ('en', 'ar')`),
  ]
)

/**
 * NOTIFICATION_LOG: one row per send attempt. `(org_id, template_key, period_key)` is unique, so a
 * reminder goes out once per period even when the job runs twice (PAC10). Org is null only for
 * admin test sends, which are never logged here.
 */
export const notificationLog = pgTable(
  "notification_log",
  {
    id: pk(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    templateKey: text("template_key").notNull(),
    periodKey: text("period_key").notNull(),
    locale: text("locale").notNull(),
    recipient: text("recipient").notNull(),
    status: text("status").$type<"pending" | "sent" | "failed">().notNull().default("pending"),
    error: text("error"),
    sentAt: timestamptz("sent_at"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("notification_log_once_uidx").on(t.orgId, t.templateKey, t.periodKey),
    index("notification_log_created_idx").on(t.createdAt),
    check("notification_log_status_chk", sql`${t.status} in ('pending', 'sent', 'failed')`),
  ]
)

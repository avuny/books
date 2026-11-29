import { sql } from "drizzle-orm"
import { boolean, check, index, integer, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core"
import { pk, timestamps, timestamptz } from "../_helpers.js"
import { platformAdmins } from "./admins.js"

/**
 * SCHEDULED_JOBS (A6-01, PLATFORM-ADMIN-SPEC 7.1): one row per code-defined job handler. Handlers
 * live in code; the row holds what admins may change (enabled, schedule, params). `nextRunAt` is
 * the dispatcher's claim: a tick moves it forward in one atomic update, so overlapping ticks never
 * run the same job twice.
 */
export const scheduledJobs = pgTable(
  "scheduled_jobs",
  {
    key: text("key").primaryKey(),
    enabled: boolean("enabled").notNull().default(true),
    schedule: text("schedule").notNull(),
    params: jsonb("params").$type<Record<string, unknown>>().notNull().default({}),
    lastRunAt: timestamptz("last_run_at"),
    nextRunAt: timestamptz("next_run_at"),
    updatedBy: uuid("updated_by").references(() => platformAdmins.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [index("scheduled_jobs_due_idx").on(t.enabled, t.nextRunAt)]
)

/** SCHEDULED_JOB_RUNS: history, one row per run. */
export const scheduledJobRuns = pgTable(
  "scheduled_job_runs",
  {
    id: pk(),
    jobKey: text("job_key").notNull(),
    startedAt: timestamptz("started_at").notNull(),
    finishedAt: timestamptz("finished_at"),
    status: text("status").$type<"running" | "succeeded" | "failed">().notNull().default("running"),
    processedCount: integer("processed_count").notNull().default(0),
    error: text("error"),
    triggeredBy: text("triggered_by").$type<"cron" | "admin">().notNull(),
    adminId: uuid("admin_id").references(() => platformAdmins.id, { onDelete: "set null" }),
  },
  (t) => [
    index("scheduled_job_runs_key_started_idx").on(t.jobKey, t.startedAt),
    check("scheduled_job_runs_status_chk", sql`${t.status} in ('running', 'succeeded', 'failed')`),
    check("scheduled_job_runs_trigger_chk", sql`${t.triggeredBy} in ('cron', 'admin')`),
  ]
)

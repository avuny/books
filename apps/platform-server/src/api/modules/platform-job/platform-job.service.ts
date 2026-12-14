import { desc, eq } from "@avuny/db"
import {
  scheduledJobRuns,
  scheduledJobs,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PlatformJobErrorCode as Code,
  type PlatformJob,
  type PlatformJobList,
  type PlatformJobRun,
  type PlatformJobRunList,
  type UpdatePlatformJob,
} from "@avuny/contracts/platform-admin"
import { fail, ok, type Result } from "@avuny/utils"
import { nextCronRun, validateCron } from "../../../lib/cron.js"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"
import {
  runJobNow,
  syncJobs,
  type JobRegistry,
} from "./platform-job.dispatcher.js"

type R<T> = Result<T>
type Row = typeof scheduledJobs.$inferSelect

const lastStatusOf = async (db: DB, key: string) => {
  const [r] = await db
    .select({ status: scheduledJobRuns.status })
    .from(scheduledJobRuns)
    .where(eq(scheduledJobRuns.jobKey, key))
    .orderBy(desc(scheduledJobRuns.startedAt))
    .limit(1)
  return r?.status ?? null
}

const toDto = async (
  db: DB,
  registry: JobRegistry,
  r: Row
): Promise<PlatformJob> => {
  const def = registry.get(r.key)!
  return {
    key: r.key,
    description: def.description,
    enabled: r.enabled,
    schedule: r.schedule,
    defaultSchedule: def.defaultSchedule,
    params: r.params,
    lastRunAt: r.lastRunAt?.toISOString() ?? null,
    nextRunAt: r.nextRunAt?.toISOString() ?? null,
    lastStatus: await lastStatusOf(db, r.key),
  }
}

export async function listPlatformJobs(
  db: DB,
  registry: JobRegistry
): Promise<R<PlatformJobList>> {
  await syncJobs(db, registry)
  const rows = await db.select().from(scheduledJobs).orderBy(scheduledJobs.key)
  const items: PlatformJob[] = []
  for (const r of rows)
    if (registry.has(r.key)) items.push(await toDto(db, registry, r))
  return ok({ data: { items } })
}

export async function updatePlatformJob(
  db: DB,
  registry: JobRegistry,
  admin: PlatformAdmin,
  key: string,
  input: UpdatePlatformJob,
  ctx: RequestContext
): Promise<R<PlatformJob>> {
  const def = registry.get(key)
  if (!def) return fail({ error: Code.JOB_NOT_FOUND, msg: Code.JOB_NOT_FOUND })
  if (input.schedule !== undefined && !validateCron(input.schedule))
    return fail({ error: Code.JOB_BAD_SCHEDULE, msg: Code.JOB_BAD_SCHEDULE })
  let params: Record<string, unknown> | undefined
  if (input.params !== undefined) {
    const parsed = def.paramsSchema.safeParse(input.params)
    if (!parsed.success)
      return fail({ error: Code.JOB_BAD_PARAMS, msg: Code.JOB_BAD_PARAMS })
    params = parsed.data
  }
  await syncJobs(db, registry)
  const row = await db.transaction(async (tx) => {
    const [before] = await tx
      .select()
      .from(scheduledJobs)
      .where(eq(scheduledJobs.key, key))
      .for("update")
    const schedule = input.schedule ?? before!.schedule
    const [after] = await tx
      .update(scheduledJobs)
      .set({
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
        schedule,
        ...(params ? { params } : {}),
        ...(input.schedule !== undefined
          ? { nextRunAt: nextCronRun(schedule, new Date()) }
          : {}),
        updatedBy: admin.id,
        updatedAt: new Date(),
      })
      .where(eq(scheduledJobs.key, key))
      .returning()
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.JOB_UPDATED,
      resource: "job",
      resourceId: key,
      before: {
        enabled: before!.enabled,
        schedule: before!.schedule,
        params: before!.params,
      },
      after: {
        enabled: after!.enabled,
        schedule: after!.schedule,
        params: after!.params,
      },
      ipAddress: ctx.ipAddress,
    })
    return after!
  })
  return ok({ data: await toDto(db, registry, row) })
}

const runDto = (r: typeof scheduledJobRuns.$inferSelect): PlatformJobRun => ({
  id: r.id,
  jobKey: r.jobKey,
  startedAt: r.startedAt.toISOString(),
  finishedAt: r.finishedAt?.toISOString() ?? null,
  status: r.status,
  processedCount: r.processedCount,
  error: r.error,
  triggeredBy: r.triggeredBy,
})

export async function runPlatformJobNow(
  db: DB,
  registry: JobRegistry,
  admin: PlatformAdmin,
  key: string,
  ctx: RequestContext
): Promise<R<PlatformJobRun>> {
  if (!registry.has(key))
    return fail({ error: Code.JOB_NOT_FOUND, msg: Code.JOB_NOT_FOUND })
  await runJobNow(db, registry, key, admin.id)
  await writePlatformAudit(db, {
    adminId: admin.id,
    action: PLATFORM_AUDIT_ACTIONS.JOB_RUN_NOW,
    resource: "job",
    resourceId: key,
    ipAddress: ctx.ipAddress,
  })
  const [run] = await db
    .select()
    .from(scheduledJobRuns)
    .where(eq(scheduledJobRuns.jobKey, key))
    .orderBy(desc(scheduledJobRuns.startedAt))
    .limit(1)
  return ok({ data: runDto(run!) })
}

export async function listPlatformJobRuns(
  db: DB,
  registry: JobRegistry,
  key: string
): Promise<R<PlatformJobRunList>> {
  if (!registry.has(key))
    return fail({ error: Code.JOB_NOT_FOUND, msg: Code.JOB_NOT_FOUND })
  const rows = await db
    .select()
    .from(scheduledJobRuns)
    .where(eq(scheduledJobRuns.jobKey, key))
    .orderBy(desc(scheduledJobRuns.startedAt))
    .limit(50)
  return ok({ data: { items: rows.map(runDto) } })
}

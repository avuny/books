import { z } from "@avuny/zod"

/** Scheduled jobs screen (A6-04, PLATFORM-ADMIN-SPEC 7). Handlers are code; admins edit data only. */

export const PlatformJobErrorCode = {
  JOB_NOT_FOUND: "JOB_NOT_FOUND",
  JOB_BAD_SCHEDULE: "JOB_BAD_SCHEDULE",
  JOB_BAD_PARAMS: "JOB_BAD_PARAMS",
} as const
export type PlatformJobErrorCode =
  (typeof PlatformJobErrorCode)[keyof typeof PlatformJobErrorCode]

export const PlatformJobSchema = z.object({
  key: z.string(),
  description: z.string(),
  enabled: z.boolean(),
  schedule: z.string(),
  defaultSchedule: z.string(),
  params: z.record(z.string(), z.unknown()),
  lastRunAt: z.string().nullable(),
  nextRunAt: z.string().nullable(),
  lastStatus: z.enum(["running", "succeeded", "failed"]).nullable(),
})
export type PlatformJob = z.infer<typeof PlatformJobSchema>

export const PlatformJobListSchema = z.object({
  items: z.array(PlatformJobSchema),
})
export type PlatformJobList = z.infer<typeof PlatformJobListSchema>

export const PlatformJobParamsSchema = z.object({ jobKey: z.string().min(1).max(80) })

export const UpdatePlatformJobSchema = z.object({
  enabled: z.boolean().optional(),
  schedule: z.string().trim().min(1).max(100).optional(),
  params: z.record(z.string(), z.unknown()).optional(),
})
export type UpdatePlatformJob = z.infer<typeof UpdatePlatformJobSchema>

export const PlatformJobRunSchema = z.object({
  id: z.string().uuid(),
  jobKey: z.string(),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  status: z.enum(["running", "succeeded", "failed"]),
  processedCount: z.number().int(),
  error: z.string().nullable(),
  triggeredBy: z.enum(["cron", "admin"]),
})
export type PlatformJobRun = z.infer<typeof PlatformJobRunSchema>

export const PlatformJobRunListSchema = z.object({
  items: z.array(PlatformJobRunSchema),
})
export type PlatformJobRunList = z.infer<typeof PlatformJobRunListSchema>

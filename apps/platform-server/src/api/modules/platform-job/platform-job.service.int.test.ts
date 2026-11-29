import { afterAll, describe, expect, it } from "vitest"
import { eq } from "@avuny/db"
import { scheduledJobs } from "@avuny/db"
import { z } from "@avuny/zod"
import { db } from "../../db.js"
import { createJobRegistry } from "./platform-job.dispatcher.js"
import {
  listPlatformJobRuns,
  listPlatformJobs,
  updatePlatformJob,
} from "./platform-job.service.js"

/** A6-04 service rules that need no signed-in admin: validation and not-found paths. */
const KEY = `test.svc_${Date.now()}`
const registry = createJobRegistry([
  {
    key: KEY,
    description: "svc",
    defaultSchedule: "*/10 * * * *",
    paramsSchema: z.object({ days: z.number().int().min(1) }).strict(),
    defaultParams: { days: 3 },
    run: async () => 0,
  },
])
const admin = null as never
const ctx = { ipAddress: null } as never

afterAll(async () => {
  await db.delete(scheduledJobs).where(eq(scheduledJobs.key, KEY))
})

describe("platform job service", () => {
  it("lists registered jobs with defaults", async () => {
    const r = await listPlatformJobs(db, registry)
    const item = r.success && r.data.items.find((i) => i.key === KEY)
    expect(item).toMatchObject({
      enabled: true,
      schedule: "*/10 * * * *",
      params: { days: 3 },
      lastStatus: null,
    })
  })

  it("rejects an unknown job, a bad schedule and bad parameters", async () => {
    const u = (key: string, input: object) =>
      updatePlatformJob(db, registry, admin, key, input, ctx)
    expect(await u("nope", { enabled: false })).toMatchObject({
      success: false,
      error: "JOB_NOT_FOUND",
    })
    expect(await u(KEY, { schedule: "* * * * *" })).toMatchObject({
      success: false,
      error: "JOB_BAD_SCHEDULE",
    })
    expect(await u(KEY, { params: { days: 0 } })).toMatchObject({
      success: false,
      error: "JOB_BAD_PARAMS",
    })
    expect(await listPlatformJobRuns(db, registry, "nope")).toMatchObject({
      success: false,
      error: "JOB_NOT_FOUND",
    })
  })
})

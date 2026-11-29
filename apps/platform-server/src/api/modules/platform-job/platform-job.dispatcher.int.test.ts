import { afterAll, describe, expect, it } from "vitest"
import { eq, inArray } from "@avuny/db"
import { scheduledJobRuns, scheduledJobs } from "@avuny/db"
import { z } from "@avuny/zod"
import { db } from "../../db.js"
import {
  createJobRegistry,
  runDueJobs,
  runJobNow,
} from "./platform-job.dispatcher.js"

/** PAC9: dispatcher runs due jobs once, records runs, validates params, run-now works. */
const tag = `t${Date.now()}`
const OK = `test.ok_${tag}`
const BAD = `test.fail_${tag}`
const PARAMS = `test.params_${tag}`
let okCalls = 0

const registry = createJobRegistry([
  {
    key: OK,
    description: "ok",
    defaultSchedule: "*/5 * * * *",
    paramsSchema: z.object({}).strict(),
    defaultParams: {},
    run: async () => {
      okCalls++
      return 3
    },
  },
  {
    key: BAD,
    description: "fails",
    defaultSchedule: "*/5 * * * *",
    paramsSchema: z.object({}).strict(),
    defaultParams: {},
    run: async () => {
      throw new Error("boom")
    },
  },
  {
    key: PARAMS,
    description: "needs a number",
    defaultSchedule: "*/5 * * * *",
    paramsSchema: z.object({ days: z.number().int().min(1) }),
    defaultParams: { days: 7 },
    run: async () => 1,
  },
])
const keys = [OK, BAD, PARAMS]

afterAll(async () => {
  await db
    .delete(scheduledJobRuns)
    .where(inArray(scheduledJobRuns.jobKey, keys))
  await db.delete(scheduledJobs).where(inArray(scheduledJobs.key, keys))
})

const mine = <T extends { key: string }>(outs: T[]) =>
  outs.filter((o) => keys.includes(o.key))

describe("job dispatcher", () => {
  it("creates rows, runs due jobs once and records history", async () => {
    const t0 = new Date("2026-11-29T10:00:00Z")
    const first = mine(await runDueJobs(db, registry, t0))
    expect(first).toEqual([])
    const t1 = new Date("2026-11-29T10:05:00Z")
    const second = mine(await runDueJobs(db, registry, t1))
    expect(second.map((o) => `${o.key}:${o.status}`).sort()).toEqual(
      [`${BAD}:failed`, `${OK}:succeeded`, `${PARAMS}:succeeded`].sort()
    )
    expect(okCalls).toBe(1)
    const again = mine(await runDueJobs(db, registry, t1))
    expect(again).toEqual([])
    expect(okCalls).toBe(1)
    const runs = await db
      .select()
      .from(scheduledJobRuns)
      .where(eq(scheduledJobRuns.jobKey, BAD))
    expect(runs).toHaveLength(1)
    expect(runs[0]).toMatchObject({
      status: "failed",
      error: "boom",
      triggeredBy: "cron",
    })
    const [row] = await db
      .select()
      .from(scheduledJobs)
      .where(eq(scheduledJobs.key, OK))
    expect(row!.nextRunAt).toEqual(new Date("2026-11-29T10:10:00Z"))
  })

  it("skips disabled jobs and fails bad parameters without running", async () => {
    await db
      .update(scheduledJobs)
      .set({ enabled: false })
      .where(eq(scheduledJobs.key, OK))
    await db
      .update(scheduledJobs)
      .set({ params: { days: 0 } })
      .where(eq(scheduledJobs.key, PARAMS))
    const t = new Date("2026-11-29T10:10:00Z")
    const outs = mine(await runDueJobs(db, registry, t))
    expect(outs.find((o) => o.key === OK)).toBeUndefined()
    expect(outs.find((o) => o.key === PARAMS)).toMatchObject({
      status: "failed",
      error: "Invalid parameters",
    })
  })

  it("run now works for an enabled or disabled job and rejects unknown keys", async () => {
    const before = okCalls
    const r = await runJobNow(db, registry, OK, null)
    expect(r).toMatchObject({ status: "succeeded", processed: 3 })
    expect(okCalls).toBe(before + 1)
    expect(await runJobNow(db, registry, "nope", null)).toEqual({
      key: "nope",
      status: "unknown_job",
    })
  })
})

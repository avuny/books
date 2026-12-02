import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { dataExchangeQueueUsage } from "@avuny/db"
import { createTestApp, type TestApp } from "../../test-support/index.js"
import { createQueueUsage, messagesLeftToday, type QueueUsage } from "./queue-usage.js"

describe("data-exchange queue usage counter (integration)", () => {
  let t: TestApp
  let usage: QueueUsage
  let db: Awaited<typeof import("../../db.js")>["db"]

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    usage = createQueueUsage(db)
  })

  it("starts at 0, adds up per UTC day and keeps days apart", async () => {
    const day1 = new Date("2001-03-04T10:00:00Z")
    const day2 = new Date("2001-03-05T00:00:01Z")
    await db.delete(dataExchangeQueueUsage).where(eq(dataExchangeQueueUsage.day, "2001-03-04"))
    await db.delete(dataExchangeQueueUsage).where(eq(dataExchangeQueueUsage.day, "2001-03-05"))
    expect(await usage.messagesToday(day1)).toBe(0)
    await usage.add(5, day1)
    await usage.add(7, new Date("2001-03-04T23:59:59Z"))
    await usage.add(0, day1)
    expect(await usage.messagesToday(day1)).toBe(12)
    expect(await usage.messagesToday(day2)).toBe(0)
    expect(await messagesLeftToday(usage, day1)).toBe(2333 - 12)
  })

  it("does not lose counts when two adds run at the same time", async () => {
    const day = new Date("2001-03-06T10:00:00Z")
    await db.delete(dataExchangeQueueUsage).where(eq(dataExchangeQueueUsage.day, "2001-03-06"))
    await Promise.all(Array.from({ length: 10 }, () => usage.add(1, day)))
    expect(await usage.messagesToday(day)).toBe(10)
  })
})

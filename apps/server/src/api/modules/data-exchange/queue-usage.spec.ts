import { describe, expect, it, vi } from "vitest"
import { countingSender, messagesLeftToday, utcDay, type QueueUsage } from "./queue-usage.js"

const fakeUsage = (start = 0) => {
  const days = new Map<string, number>()
  const u: QueueUsage = {
    messagesToday: async (now) => days.get(utcDay(now)) ?? start,
    add: async (n, now) => void days.set(utcDay(now), (days.get(utcDay(now)) ?? start) + n),
  }
  return { u, days }
}

describe("utcDay", () => {
  it("uses the UTC date, not the local one", () => {
    expect(utcDay(new Date("2026-12-01T23:59:59Z"))).toBe("2026-12-01")
    expect(utcDay(new Date("2026-12-02T00:00:00Z"))).toBe("2026-12-02")
  })
})

describe("messagesLeftToday", () => {
  it("is the whole usable budget on an empty day and shrinks by 3 operations per message", async () => {
    const now = new Date("2026-12-01T10:00:00Z")
    expect(await messagesLeftToday(fakeUsage(0).u, now)).toBe(2333)
    expect(await messagesLeftToday(fakeUsage(100).u, now)).toBe(2233)
  })
  it("reaches 0 and stays 0 when the day is used up", async () => {
    const now = new Date("2026-12-01T10:00:00Z")
    expect(await messagesLeftToday(fakeUsage(2333).u, now)).toBe(0)
    expect(await messagesLeftToday(fakeUsage(9999).u, now)).toBe(0)
  })
  it("starts again on the next UTC day", async () => {
    const t = fakeUsage(0)
    await t.u.add(2333, new Date("2026-12-01T23:00:00Z"))
    expect(await messagesLeftToday(t.u, new Date("2026-12-01T23:30:00Z"))).toBe(0)
    expect(await messagesLeftToday(t.u, new Date("2026-12-02T00:05:00Z"))).toBe(2333)
  })
})

describe("countingSender", () => {
  it("counts each sent message once", async () => {
    const t = fakeUsage()
    const inner = { send: vi.fn(async () => "ok") }
    const clock = () => new Date("2026-12-01T10:00:00Z")
    const s = countingSender(inner, t.u, undefined, clock)
    await s.send({ a: 1 })
    await s.send({ a: 2 }, { delaySeconds: 5 })
    expect(inner.send).toHaveBeenCalledTimes(2)
    expect(inner.send).toHaveBeenLastCalledWith({ a: 2 }, { delaySeconds: 5 })
    expect(t.days.get("2026-12-01")).toBe(2)
  })
  it("does not count a send that failed, and passes the error on", async () => {
    const t = fakeUsage()
    const s = countingSender({ send: vi.fn(async () => { throw new Error("queue down") }) }, t.u)
    await expect(s.send({})).rejects.toThrow("queue down")
    expect(t.days.size).toBe(0)
  })
  it("sends anyway when the count fails, and logs it", async () => {
    const log = vi.fn()
    const inner = { send: vi.fn(async () => {}) }
    const u: QueueUsage = { messagesToday: async () => 0, add: async () => { throw new Error("db down") } }
    await countingSender(inner, u, log).send({})
    expect(inner.send).toHaveBeenCalledTimes(1)
    expect(log).toHaveBeenCalledWith("data-exchange.queue.count-failed", { error: "db down" })
  })
})

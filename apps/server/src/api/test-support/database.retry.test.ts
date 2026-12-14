import { describe, expect, it } from "vitest"
import { retryOnDeadlock } from "./database.js"

const deadlock = () => Object.assign(new Error("deadlock detected"), { code: "40P01" })

describe("retryOnDeadlock", () => {
  it("runs again after a deadlock and returns the result", async () => {
    let calls = 0
    const result = await retryOnDeadlock(async () => {
      calls += 1
      if (calls < 3) throw deadlock()
      return "ok"
    }, 5, 1)
    expect(result).toBe("ok")
    expect(calls).toBe(3)
  })

  it("gives up after the last attempt and throws the deadlock", async () => {
    let calls = 0
    await expect(
      retryOnDeadlock(async () => {
        calls += 1
        throw deadlock()
      }, 3, 1)
    ).rejects.toThrow("deadlock detected")
    expect(calls).toBe(3)
  })

  it("does not retry other errors", async () => {
    let calls = 0
    await expect(
      retryOnDeadlock(async () => {
        calls += 1
        throw Object.assign(new Error("syntax"), { code: "42601" })
      }, 5, 1)
    ).rejects.toThrow("syntax")
    expect(calls).toBe(1)
  })
})

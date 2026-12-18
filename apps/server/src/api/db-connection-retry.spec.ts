import { describe, expect, it } from "vitest"

import {
  createDbClient,
  DB_FETCH_TIMEOUT_MS_DEFAULT,
  fetchTimeoutMs,
  withBoundedFetch,
} from "@avuny/db"

/**
 * #1734, timeout half only.
 *
 * The retry half was removed before merge: a SQLSTATE alone does not prove the statement never ran,
 * and a retry that can duplicate a write is worse than a slow sign-in. What is left is the bound the
 * 17:56 event actually needs - no round trip may wait forever - and these tests hold it to that.
 */

describe("the bounded fetch", () => {
  it("gives every call a deadline, so a hung connect cannot burn the whole request", async () => {
    // A base fetch that never answers on its own and only settles when the signal aborts.
    const hung: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason))
      })
    const bounded = withBoundedFetch(20, hung)

    const started = Date.now()
    await expect(bounded("https://db.example/sql")).rejects.toThrow()
    expect(Date.now() - started).toBeLessThan(2_000)
  })

  it("still honours the caller's own abort when one is passed", async () => {
    const seen: (AbortSignal | null | undefined)[] = []
    const base: typeof fetch = (_input, init) => {
      seen.push(init?.signal)
      return Promise.resolve(new Response("{}"))
    }
    const controller = new AbortController()

    await withBoundedFetch(10_000, base)("https://db.example/sql", { signal: controller.signal })

    // The signal handed to the transport must carry the caller's cancellation, not replace it.
    const signal = seen[0]
    expect(signal).toBeDefined()
    expect(signal?.aborted).toBe(false)
    controller.abort()
    expect(signal?.aborted).toBe(true)
  })

  it("keeps the deadline when a caller signal is present, rather than dropping it", async () => {
    const seen: (AbortSignal | null | undefined)[] = []
    const base: typeof fetch = (_input, init) => {
      seen.push(init?.signal)
      return Promise.resolve(new Response("{}"))
    }
    const controller = new AbortController()

    await withBoundedFetch(20, base)("https://db.example/sql", { signal: controller.signal })

    // Neither side aborted yet, and the composed signal must still time out on its own.
    const signal = seen[0]
    expect(signal?.aborted).toBe(false)
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(signal?.aborted).toBe(true)
    expect(controller.signal.aborted).toBe(false)
  })
})

describe("the timeout value", () => {
  it("defaults to a bound well above a slow but working query", () => {
    expect(DB_FETCH_TIMEOUT_MS_DEFAULT).toBe(10_000)
    expect(fetchTimeoutMs()).toBe(DB_FETCH_TIMEOUT_MS_DEFAULT)
  })
})

describe("the client that gets built", () => {
  it("still builds a client with its transaction runner", () => {
    const db = createDbClient("postgres://user:pass@db.example.invalid/app")

    expect(typeof db.transaction).toBe("function")
  })
})

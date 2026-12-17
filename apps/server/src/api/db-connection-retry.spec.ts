import { describe, expect, it, vi } from "vitest"

import {
  createDbClient,
  fetchTimeoutMs,
  DB_FETCH_TIMEOUT_MS_DEFAULT,
} from "@avuny/db"

import {
  isConnectionLevelBeforeExecution,
  withBoundedFetch,
  withOneConnectionRetry,
} from "@avuny/db"

/**
 * #1734. A dropped connection at connect is not a failed request: one retry is safe there, because
 * the statement never ran. Every other failure must be thrown untouched, because a retry after the
 * server did the work can duplicate a write.
 */

const connectionError = (code: string) => Object.assign(new Error(`db: ${code}`), { code })

describe("one retry for a connection-level failure", () => {
  it("succeeds on the retry when the connection was refused before the statement ran", async () => {
    const run = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(connectionError("08P01"))
      .mockResolvedValueOnce("ok")
    const attempt = withOneConnectionRetry(run)

    await expect(attempt()).resolves.toBe("ok")
    expect(run).toHaveBeenCalledTimes(2)
  })

  it("does not retry a query error", async () => {
    const run = vi.fn<() => Promise<string>>().mockRejectedValue(connectionError("23505"))
    const attempt = withOneConnectionRetry(run)

    await expect(attempt()).rejects.toThrow("23505")
    expect(run).toHaveBeenCalledTimes(1)
  })

  it("does not retry 08006, because the statement may already have run", async () => {
    const run = vi.fn<() => Promise<string>>().mockRejectedValue(connectionError("08006"))
    const attempt = withOneConnectionRetry(run)

    await expect(attempt()).rejects.toThrow("08006")
    expect(run).toHaveBeenCalledTimes(1)
  })

  it("does not retry a bare fetch rejection, which cannot be told apart from a lost response", async () => {
    const run = vi.fn<() => Promise<string>>().mockRejectedValue(new TypeError("fetch failed"))
    const attempt = withOneConnectionRetry(run)

    await expect(attempt()).rejects.toThrow("fetch failed")
    expect(run).toHaveBeenCalledTimes(1)
  })

  it("retries exactly once and then throws the second failure", async () => {
    const run = vi
      .fn<() => Promise<string>>()
      .mockRejectedValue(connectionError("08P01"))
    const attempt = withOneConnectionRetry(run)

    await expect(attempt()).rejects.toThrow("08P01")
    expect(run).toHaveBeenCalledTimes(2)
  })

  it("passes the arguments through on both attempts", async () => {
    const run = vi
      .fn<(sql: string, params: unknown[]) => Promise<string>>()
      .mockRejectedValueOnce(connectionError("57P01"))
      .mockResolvedValueOnce("ok")
    const attempt = withOneConnectionRetry(run)

    await expect(attempt("select 1", [1])).resolves.toBe("ok")
    expect(run).toHaveBeenNthCalledWith(1, "select 1", [1])
    expect(run).toHaveBeenNthCalledWith(2, "select 1", [1])
  })
})

describe("the connection-level test", () => {
  it("accepts the pre-execution codes and nothing else", () => {
    for (const code of ["08P01", "57P01", "08000", "08003"]) {
      expect(isConnectionLevelBeforeExecution(connectionError(code))).toBe(true)
    }
    for (const code of ["08006", "23505", "42501", ""]) {
      expect(isConnectionLevelBeforeExecution(connectionError(code))).toBe(false)
    }
    expect(isConnectionLevelBeforeExecution(new Error("no code"))).toBe(false)
    expect(isConnectionLevelBeforeExecution(null)).toBe(false)
  })
})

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

  it("keeps a signal the caller already passed", async () => {
    const seen: (AbortSignal | null | undefined)[] = []
    const base: typeof fetch = (_input, init) => {
      seen.push(init?.signal)
      return Promise.resolve(new Response("{}"))
    }
    const controller = new AbortController()

    await withBoundedFetch(20, base)("https://db.example/sql", { signal: controller.signal })

    expect(seen[0]).toBe(controller.signal)
  })
})

describe("the timeout value", () => {
  it("defaults to a bound well above a slow but working query", () => {
    expect(DB_FETCH_TIMEOUT_MS_DEFAULT).toBe(10_000)
    expect(fetchTimeoutMs()).toBe(DB_FETCH_TIMEOUT_MS_DEFAULT)
  })
})

describe("the client that gets built", () => {
  it("still builds a client with its transaction runner after the wrap", () => {
    // The retry wraps the neon client's call path and carries its members across. If that wrap broke
    // the shape, this is where it shows: drizzle needs the client callable and `transaction` present.
    const db = createDbClient("postgres://user:pass@db.example.invalid/app")

    expect(typeof db.transaction).toBe("function")
  })
})
